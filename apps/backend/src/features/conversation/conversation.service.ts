import { Types, type FilterQuery } from 'mongoose';
import {
  aggregateScoped,
  countScoped,
  findByIdScoped,
  findOneAndUpdateScoped,
  findOneScoped,
  findScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { env } from '../../config/env.js';
import { Cliente } from '../cliente/cliente.model.js';
import { filtroClientesReales } from '../cliente/cliente.filters.js';
import { emitirEfectoPrueba, emitirMensajePrueba, ownerDePrueba } from '../sandbox/sandbox.effects.js';
import type { IClienteDocument, IResumenResponse } from '../cliente/cliente.types.js';
import { Message } from '../message/message.model.js';
import { getAIService } from '../../services/ai/ai-service.singleton.js';
import type { ChatTurn } from '../../integrations/llm/llm-provider.types.js';
import type { IMessageDocument } from '../message/message.types.js';
import { sendMessage } from '../message/message.service.js';
import {
  enviarMediaSaliente,
  enviarNotaDeVoz,
  obtenerConfigAudio,
  type IArchivoSaliente,
} from '../media/media.service.js';
import type { IConfigAudioResponse } from '../media/media.types.js';
import { assertAssignableAdmin, findUsersByIds } from '../users/user.service.js';
import type { IUserResponse } from '../users/user.types.js';
import { assertTagsDelTenant, findSemaforoTags, findTagsByIds } from '../tag/tag.service.js';
import { toSemaforoIAResponse } from '../ai/ai-semaforo.types.js';
import { toResumenResponse } from '../cliente/cliente.service.js';
import { DESTINO_POR_DEFECTO, type DestinoAsignacion } from '@sofiapp/shared';
import { destinoDesdeLegado, resolverDestinoAsignacion } from '../users/user.destino.js';
import type {
  EstrategiaDestino,
  HandoffMotivo,
  IHandoffCondicionAplicada,
} from '../ai/ai-handoff.types.js';
import { logger } from '../../utils/logger.js';
import type { ITagResponse } from '../tag/tag.types.js';
import { findLeadIdsByClientes } from '../lead/lead.service.js';
import { listAuditEvents, recordAuditEvent } from '../audit/audit.service.js';
import { createNotification } from '../notification/notification.service.js';
import { enqueuePush } from '../../services/push/push.enqueue.js';
import { publishRealtime } from '../../realtime/realtime.publisher.js';
import { withIdempotency, type IdempotencyScope } from '../../services/idempotency/idempotency.service.js';
import { getNombresCampanas } from '../campaign/campaign.service.js';
import { searchClauses } from '../../utils/search-filter.util.js';
import {
  toAssignmentResponse,
  toConversationResponse,
  toMessageResponse,
  type IConversationSource,
  type IMessageSource,
} from './conversation.mapper.js';
import type {
  EstadoComercial,
  FiltroBandeja,
  IAssignmentResponse,
  IConversationOverviewResponse,
  IConversationResponse,
  IMessageResponse,
  IPaginated,
} from './conversation.types.js';
import type {
  AssignmentsQuery,
  ListConversationsQuery,
  ThreadQuery,
} from './conversation.validation.js';

/**
 * Etiqueta de un mensaje sin texto propio, para la preview de la bandeja y para el transcript que
 * alimenta el resumen por IA.
 *
 * Acepta también las claves del enum anterior a HU-OMNI-06: la preview se calcula sobre el último
 * mensaje del hilo, que puede ser anterior a la migración, y ahí un `[mensaje]` genérico sería un
 * retroceso visible en la lista de conversaciones.
 */
function nonTextPreview(tipo: string): string {
  const labels: Record<string, string> = {
    imagen: '📷 Imagen',
    video: '🎬 Video',
    audio: '🎤 Audio',
    documento: '📄 Documento',
    sticker: '🩹 Sticker',
    plantilla: '📋 Plantilla',
    // legacy (pre-HU-OMNI-06)
    image: '📷 Imagen',
    document: '📄 Documento',
    template: '📋 Plantilla',
  };
  return labels[tipo] ?? '[mensaje]';
}

function buildFiltro(
  filtro: FiltroBandeja,
  asesorId: string,
  asignadoA?: string,
  estado?: EstadoComercial,
  etiqueta?: string,
  q?: string,
): FilterQuery<IClienteDocument> {
  const f: FilterQuery<IClienteDocument> = {};
  if (filtro === 'mios') f.asesorId = new Types.ObjectId(asesorId);
  else if (filtro === 'sin_asignar') f.asesorId = null;
  else if (filtro === 'sofi') f.iaHabilitada = true;

  // `asignadoA` es más específico que `filtro`: si viene, gana sobre lo anterior.
  if (asignadoA === 'sin_asignar') f.asesorId = null;
  else if (asignadoA) f.asesorId = new Types.ObjectId(asignadoA);

  if (estado) f.estadoComercial = estado;

  // Un ObjectId suelto contra un campo array significa "contiene" en Mongo: no hace falta `$in`.
  // Cubierto por el índice { tenantId, tagIds }.
  if (etiqueta) f.tagIds = new Types.ObjectId(etiqueta);

  // MOB-14: búsqueda por nombre o teléfono del contacto (el selector de «Nuevo lead»). Escapada y
  // dentro del filtro scoped, como en el listado de leads.
  const busqueda = searchClauses<IClienteDocument>(q);
  if (busqueda) f.$or = busqueda;

  // Los clientes sembrados por el seed de desarrollo (seed-inbox-demo.ts) usan metaUserId con
  // prefijo 'demo-'. Nunca deben aparecer en la bandeja real: exclusión incondicional.
  // HU-IA-08: tampoco la conversación de prueba de un admin (ya la ve en su chat, no en la bandeja).
  Object.assign(f, filtroClientesReales());

  return f;
}

/** Resuelve las etiquetas de UNA conversación (usado por las mutaciones de un solo `Cliente`). */
async function resolveTags(
  tenantId: string,
  source: IConversationSource,
): Promise<Map<string, ITagResponse>> {
  const ids = (source.tagIds ?? []).map((id) => String(id));
  return findTagsByIds(tenantId, ids);
}

/** Resuelve el responsable de UNA conversación (usado por las mutaciones de un solo `Cliente`). */
async function resolveAsignado(tenantId: string, asesorId: unknown): Promise<IUserResponse | null> {
  if (!asesorId) return null;
  const id = String(asesorId);
  return (await findUsersByIds(tenantId, [id])).get(id) ?? null;
}

/**
 * Resuelve el `leadId` de UNA conversación (HU-CRM-01). Va en todas las mutaciones, no solo en el
 * listado: sin esto, togglear Sofi o aplicar una etiqueta devolvería `leadId: null` y la cabecera
 * volvería a ofrecer "Convertir en lead" en una conversación ya convertida.
 */
async function resolveLeadMap(tenantId: string, clienteId: string): Promise<Map<string, string>> {
  return findLeadIdsByClientes(tenantId, [clienteId]);
}

/**
 * Reproyecta la conversación y la publica por tiempo real (HU-IA-05).
 *
 * Existe para los escritores que viven fuera de este service —hoy la semaforización automática—,
 * que necesitan emitir el mismo `conversation:updated` que emiten las mutaciones de aquí. Sin él,
 * cada uno tendría que reconstruir `resolveAsignado`/`resolveTags`/`resolveLeadMap` por su cuenta y
 * la bandeja acabaría recibiendo DTOs con forma distinta según quién escribiera.
 *
 * No lanza si la conversación desapareció entre la escritura y esta llamada: no hay nada que
 * publicar y tampoco nada que arreglar.
 */
export async function publishConversationUpdated(
  tenantId: string,
  clienteId: string,
): Promise<void> {
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  if (!cliente) return;
  // HU-IA-08: el hilo de prueba no existe para la bandeja del tenant.
  if (cliente.esPrueba) return;

  const source = cliente as unknown as IConversationSource;
  const conversation = toConversationResponse(
    source,
    null,
    new Date(),
    await resolveAsignado(tenantId, source.asesorId),
    await resolveTags(tenantId, source),
    await resolveLeadMap(tenantId, clienteId),
  );

  await publishRealtime({
    type: 'conversation:updated',
    tenantId,
    conversationId: clienteId,
    conversation,
  });
}

export async function listConversations(
  tenantId: string,
  asesorId: string,
  query: ListConversationsQuery,
): Promise<IPaginated<IConversationResponse>> {
  const { page, limit, filtro, asignadoA, estado, etiqueta, q } = query;
  const filtroMongo = buildFiltro(filtro, asesorId, asignadoA, estado, etiqueta, q);

  const clientes = await findScoped(Cliente, tenantId, filtroMongo)
    .sort({ ultimoMensajeAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
  const total = await countScoped(Cliente, tenantId, filtroMongo);

  const ids = clientes.map((c) => c._id as Types.ObjectId);

  // Preview = último mensaje por conversación. Desde HU-IA-07 pasa por `aggregateScoped`, que
  // antepone el `$match` del tenant y castea el id: era la única agregación cruda que quedaba en el
  // proyecto, y existía solo porque el helper no estaba escrito.
  const previews = ids.length
    ? await aggregateScoped<{ _id: Types.ObjectId; texto: string | null; tipo: string }>(
        Message,
        tenantId,
        [
          { $match: { clienteId: { $in: ids } } },
          { $sort: { createdAt: -1 } },
          { $group: { _id: '$clienteId', texto: { $first: '$texto' }, tipo: { $first: '$tipo' } } },
        ],
      ).exec()
    : [];

  const previewMap = new Map<string, string | null>();
  for (const p of previews) previewMap.set(String(p._id), p.texto ?? nonTextPreview(p.tipo));

  // Resuelve todos los responsables de la página en UNA sola consulta (sin N+1 ni `populate`,
  // que saltaría el repositorio scoped).
  const assigneeIds = clientes
    .map((c) => (c as unknown as IConversationSource).asesorId)
    .filter((id): id is Types.ObjectId | string => !!id)
    .map((id) => String(id));
  const assigneeMap = await findUsersByIds(tenantId, assigneeIds);

  // Igual que los responsables: TODAS las etiquetas de la página en una sola consulta.
  const tagIds = clientes.flatMap((c) =>
    ((c as unknown as IConversationSource).tagIds ?? []).map((id) => String(id)),
  );
  const tagMap = await findTagsByIds(tenantId, tagIds);

  // Y lo mismo con los leads: UNA consulta resuelve qué conversaciones de la página ya se
  // convirtieron, apoyada en el índice { tenantId, clienteId } (HU-CRM-01).
  const leadMap = await findLeadIdsByClientes(
    tenantId,
    ids.map((id) => String(id)),
  );

  const now = new Date();
  const data = clientes.map((c) => {
    const source = c as unknown as IConversationSource;
    const asignado = source.asesorId ? (assigneeMap.get(String(source.asesorId)) ?? null) : null;
    return toConversationResponse(
      source,
      previewMap.get(String(c._id)) ?? null,
      now,
      asignado,
      tagMap,
      leadMap,
    );
  });

  return { data, page, limit, total };
}

/**
 * Messages strictly before the anchor in `(createdAt, _id)` order (MOB-06 D2). The anchor is looked up
 * inside the same conversation and tenant: an id from another conversation or tenant is a 404, so the
 * cursor can never reveal anything outside the caller's conversation.
 */
async function beforeCursorFilter(
  tenantId: string,
  clienteId: string,
  before: string,
): Promise<FilterQuery<IMessageDocument>> {
  const clienteObjectId = new Types.ObjectId(clienteId);
  const anchor = await findOneScoped(Message, tenantId, {
    _id: new Types.ObjectId(before),
    clienteId: clienteObjectId,
  })
    .select('_id createdAt')
    .lean<{ _id: Types.ObjectId; createdAt: Date }>();
  if (!anchor) throw new AppError('Mensaje no encontrado.', 404);
  return {
    clienteId: clienteObjectId,
    $or: [
      { createdAt: { $lt: anchor.createdAt } },
      { createdAt: anchor.createdAt, _id: { $lt: anchor._id } },
    ],
  };
}

export async function getThread(
  tenantId: string,
  clienteId: string,
  query: ThreadQuery,
): Promise<IPaginated<IMessageResponse>> {
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  const { page, limit, before } = query;
  const conversationFilter: FilterQuery<IMessageDocument> = { clienteId: new Types.ObjectId(clienteId) };
  const total = await countScoped(Message, tenantId, conversationFilter);

  // Newest first, then reversed to paint old → new. `_id` breaks `createdAt` ties so every message
  // lands in exactly one page (MOB-06 D2).
  const docs = before
    ? await findScoped(Message, tenantId, await beforeCursorFilter(tenantId, clienteId, before))
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .lean()
    : await findScoped(Message, tenantId, conversationFilter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();

  // Una sola consulta para todos los nombres de campaña de la página (HU-MARK-05).
  const campanas = await getNombresCampanas(
    tenantId,
    docs.flatMap((m) => (m.campaignId ? [m.campaignId] : [])),
  );

  const data = docs
    .reverse()
    .map((m) => toMessageResponse(m as unknown as IMessageSource, String(tenantId), campanas));

  return { data, page: before ? 1 : page, limit, total };
}

/**
 * Envía un mensaje saliente y deja la bandeja consistente: refresca `ultimoMensajeAt` (que la
 * reordena) y publica `message:new` para los demás asesores. Lo comparten la respuesta manual del
 * asesor y la automática de Sofi; lo único que cambia entre ambas es el `sender`.
 */
async function enviarYNotificar(
  tenantId: string,
  clienteId: string,
  texto: string,
  sender: 'agent' | 'bot',
): Promise<IMessageResponse> {
  // sendMessage (HT-WA-01) valida pertenencia al tenant, la ventana de 24 h (AppError 422), la
  // cuota mensual de mensajes y la ventana horaria de envío (423, HU-CONF-01): el asesor responde
  // con categoría `asesor`; Sofi, con `ia`.
  const categoria = sender === 'agent' ? 'asesor' : 'ia';
  const msg = await sendMessage(tenantId, { clienteId, texto, sender }, categoria);
  return notificarSaliente(tenantId, clienteId, msg as unknown as IMessageSource);
}

/**
 * Deja la bandeja consistente tras un envío: refresca `ultimoMensajeAt` —que la reordena— y publica
 * `message:new` para los demás asesores.
 *
 * Separada del envío porque el texto y la media producen el `Message` por caminos distintos
 * (`sendMessage` y `enviarMediaSaliente`) pero necesitan exactamente la misma reacción después;
 * duplicarla dejaría a la bandeja actualizándose solo para uno de los dos.
 *
 * Exportada desde HU-MARK-05: el worker de campañas también la llama tras cada envío, para que el
 * mensaje de campaña aparezca en la bandeja sin recargar.
 */
export async function notificarSaliente(
  tenantId: string,
  clienteId: string,
  msg: IMessageSource,
): Promise<IMessageResponse> {
  const campanas = msg.campaignId
    ? await getNombresCampanas(tenantId, [msg.campaignId])
    : new Map<string, string>();
  const message = toMessageResponse(msg, String(tenantId), campanas);

  const cliente = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    { ultimoMensajeAt: new Date() },
    { new: true },
  ).lean();

  // HU-IA-08: el hilo de prueba se ve solo en el chat de su dueño, nunca en la bandeja del tenant.
  const ownerPrueba = ownerDePrueba(cliente);
  if (ownerPrueba) {
    await emitirMensajePrueba(tenantId, ownerPrueba, message);
    return message;
  }

  if (cliente) {
    const source = cliente as unknown as IConversationSource;
    const asignado = await resolveAsignado(tenantId, source.asesorId);
    const tagMap = await resolveTags(tenantId, source);
    await publishRealtime({
      type: 'message:new',
      tenantId,
      conversationId: clienteId,
      message,
      // `?? nonTextPreview`: una imagen sin pie de foto tiene `texto: null`, y pasarlo tal cual
      // dejaría la conversación EN BLANCO en la lista lateral hasta el siguiente refetch, que
      // sí la calcula bien. El evento en vivo debe decir lo mismo que `listConversations`.
      conversation: toConversationResponse(
        source,
        message.texto ?? nonTextPreview(message.tipo),
        new Date(),
        asignado,
        tagMap,
      ),
    });
  }

  return message;
}

/**
 * Envío de un archivo por el asesor desde el composer (HU-OMNI-06).
 *
 * La ventana de 24 h la sigue decidiendo `sendOutbound`, dentro de `enviarMediaSaliente`: aquí no
 * se reimplementa la regla, solo se notifica el resultado igual que en un mensaje de texto.
 */
export async function replyMediaMessage(
  tenantId: string,
  clienteId: string,
  archivo: IArchivoSaliente,
  caption: string | undefined,
  idempotency: IdempotencyScope | null = null,
): Promise<IMessageResponse> {
  return withIdempotency(
    idempotency,
    async () => {
      const msg = await enviarMediaSaliente(tenantId, clienteId, archivo, caption);
      return notificarSaliente(tenantId, clienteId, msg as unknown as IMessageSource);
    },
    (messageId) => getSentMessage(tenantId, messageId),
  );
}

/**
 * Envío de una nota de voz grabada por el asesor (HU-OMNI-07). Mismo contrato que
 * `replyMediaMessage`: la ventana la decide `sendOutbound` y la bandeja se entera por
 * `notificarSaliente`.
 */
export async function replyAudioMessage(
  tenantId: string,
  clienteId: string,
  grabacion: IArchivoSaliente,
  duracionPista: number | undefined,
  idempotency: IdempotencyScope | null = null,
): Promise<IMessageResponse> {
  return withIdempotency(
    idempotency,
    async () => {
      const msg = await enviarNotaDeVoz(tenantId, clienteId, grabacion, duracionPista);
      return notificarSaliente(tenantId, clienteId, msg as unknown as IMessageSource);
    },
    (messageId) => getSentMessage(tenantId, messageId),
  );
}

/**
 * Conversations assigned to `userId` with unread messages (MOB-08): the badge of the mobile app icon.
 * Same exclusions as the inbox list (demo and sandbox clients never count).
 */
export async function countAssignedUnread(tenantId: string, userId: string): Promise<number> {
  return countScoped(Cliente, tenantId, {
    asesorId: new Types.ObjectId(userId),
    noLeidos: { $gt: 0 },
    ...filtroClientesReales(),
  });
}

/** Límite de grabación del tenant, para que el navegador corte a tiempo (HU-OMNI-07). */
export async function getConfigAudio(tenantId: string): Promise<IConfigAudioResponse> {
  return obtenerConfigAudio(tenantId);
}

/** Respuesta manual de un asesor desde la bandeja. */
export async function replyMessage(
  tenantId: string,
  clienteId: string,
  texto: string,
  idempotency: IdempotencyScope | null = null,
): Promise<IMessageResponse> {
  return withIdempotency(
    idempotency,
    () => enviarYNotificar(tenantId, clienteId, texto, 'agent'),
    (messageId) => getSentMessage(tenantId, messageId),
  );
}

/**
 * A message already sent, as the send returned it. Used to answer a repeated `Idempotency-Key`
 * (MOB-07) without sending again. Scoped: a key never reads another tenant's message.
 */
export async function getSentMessage(tenantId: string, messageId: string): Promise<IMessageResponse> {
  const msg = Types.ObjectId.isValid(messageId)
    ? await findOneScoped(Message, tenantId, { _id: new Types.ObjectId(messageId) }).lean()
    : null;
  if (!msg) throw new AppError('El mensaje ya no existe.', 404);
  const source = msg as unknown as IMessageSource;
  const campanas = source.campaignId
    ? await getNombresCampanas(tenantId, [source.campaignId])
    : new Map<string, string>();
  return toMessageResponse(source, String(tenantId), campanas);
}

/**
 * Respuesta automática de Sofi (HU-IA-01). Idéntica a `replyMessage` salvo el `sender`: pasa por
 * aquí, y no por `sendMessage` directo, para que la respuesta de la IA también aparezca en vivo en
 * la bandeja y reordene la conversación.
 */
export async function replyFromIa(
  tenantId: string,
  clienteId: string,
  texto: string,
): Promise<IMessageResponse> {
  return enviarYNotificar(tenantId, clienteId, texto, 'bot');
}

/**
 * Genera (o regenera) el resumen por IA de la conversación de forma síncrona y lo persiste en
 * `Cliente.resumenIA` (HU-OMNI-03). El transcript se arma desde todos los mensajes del cliente:
 * `sender 'user'` → `role 'user'`; `bot | agent` → `role 'model'`. La invalidación por mensajes
 * nuevos es derivada (`ultimoMensajeAt > mensajesHasta`), no requiere escritura extra.
 */
export async function generateConversationSummary(
  tenantId: string,
  clienteId: string,
): Promise<IResumenResponse> {
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  const docs = await findScoped(Message, tenantId, {
    clienteId: new Types.ObjectId(clienteId),
  })
    .sort({ createdAt: 1 })
    .lean();

  const historial: ChatTurn[] = docs.map((m) => ({
    role: m.sender === 'user' ? 'user' : 'model',
    content: m.texto ?? nonTextPreview(m.tipo),
  }));

  if (historial.length === 0) throw new AppError('No hay mensajes para resumir.', 422);

  const { data: texto } = await getAIService().summarize({
    tenantId: new Types.ObjectId(tenantId),
    historial,
  });

  const now = new Date();
  const mensajesHasta = (cliente as { ultimoMensajeAt?: Date }).ultimoMensajeAt ?? now;
  await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    { resumenIA: { texto, generadoAt: now, mensajesHasta, modelo: env.GEMINI_MODEL } },
    { new: true },
  );

  return { texto, generadoAt: now.toISOString(), desactualizado: false };
}

export async function markRead(tenantId: string, clienteId: string): Promise<IConversationResponse> {
  const cliente = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    { noLeidos: 0 },
    { new: true },
  ).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  const source = cliente as unknown as IConversationSource;
  const asignado = await resolveAsignado(tenantId, source.asesorId);
  const tagMap = await resolveTags(tenantId, source);
  const leadMap = await resolveLeadMap(tenantId, clienteId);
  const conversation = toConversationResponse(source, null, new Date(), asignado, tagMap, leadMap);
  if (!cliente.esPrueba) {
    await publishRealtime({ type: 'conversation:updated', tenantId, conversationId: clienteId, conversation });
  }
  return conversation;
}

/**
 * Lectura única de la vista de conversación (HU-IA-04): cabecera, etiquetas, resumen y los permisos
 * del usuario que pregunta.
 *
 * **No devuelve el hilo.** Los mensajes paginan por `getThread` y se refrescan solos con
 * `message:new`; traerlos también aquí obligaría a reconciliar dos copias en cada entrante y a
 * paginar dos veces la misma colección.
 *
 * `puedeVerSensibles` llega resuelto desde el controller y no se calcula aquí: el service no
 * conoce `req`. Con `false` el resumen sale `null`, y `permisos.verResumen` es lo que le permite a
 * la UI distinguir "no hay resumen" de "no puedes verlo".
 */
export async function getConversationOverview(
  tenantId: string,
  clienteId: string,
  puedeVerSensibles: boolean,
): Promise<IConversationOverviewResponse> {
  // Misma guarda que `markRead` y `setIaHabilitada`: un cliente de otro tenant sencillamente no se
  // encuentra, y de ahí sale el aislamiento sin una comprobación aparte.
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  const source = cliente as unknown as IConversationSource;
  const conversation = toConversationResponse(
    source,
    null,
    new Date(),
    await resolveAsignado(tenantId, source.asesorId),
    await resolveTags(tenantId, source),
    await resolveLeadMap(tenantId, clienteId),
  );

  // La sugerencia de semáforo (HU-IA-05) viaja en el overview y NO en un endpoint propio: la tira
  // que la muestra ya consume esta lectura, y abrir un `GET` aparte para tres campos costaría un
  // segundo viaje por cada conversación abierta.
  const tagsPorSlug = await findSemaforoTags(tenantId);

  return {
    conversation,
    resumen: toResumenResponse(cliente, puedeVerSensibles),
    // Sin gate por rol, a diferencia del resumen (ADR-0006, enmienda de HU-IA-04): no es prosa
    // libre sobre el transcript sino una frase acotada que la plantilla obliga a escribir sin datos
    // de contacto. Si esa restricción se relajara, este campo tendría que entrar en el gate.
    semaforoIA: toSemaforoIAResponse(cliente.semaforoIA, cliente.tagIds ?? [], tagsPorSlug),
    permisos: {
      verResumen: puedeVerSensibles,
      generarResumen: puedeVerSensibles,
      verSensibles: puedeVerSensibles,
    },
  };
}

export async function setIaHabilitada(
  tenantId: string,
  clienteId: string,
  habilitada: boolean,
): Promise<IConversationResponse> {
  const cliente = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    // Reactivar a Sofi cierra el handoff (HU-IA-03): si el asesor le devuelve el hilo al bot, la
    // bandeja no puede seguir diciendo que está transferida. Apagarla a mano NO marca handoff — eso
    // es una decisión del asesor, no una transferencia automática.
    habilitada
      ? {
          $set: { iaHabilitada: true },
          $unset: { handoffAt: '', handoffMotivo: '', handoffCondicion: '' },
        }
      : { $set: { iaHabilitada: false } },
    { new: true },
  ).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  const source = cliente as unknown as IConversationSource;
  const asignado = await resolveAsignado(tenantId, source.asesorId);
  const tagMap = await resolveTags(tenantId, source);
  const leadMap = await resolveLeadMap(tenantId, clienteId);
  const conversation = toConversationResponse(source, null, new Date(), asignado, tagMap, leadMap);
  // HU-IA-08: apagar a Sofi en el hilo de prueba no es un evento de bandeja.
  if (!cliente.esPrueba) {
    await publishRealtime({ type: 'conversation:updated', tenantId, conversationId: clienteId, conversation });
  }
  return conversation;
}

/**
 * Reemplaza el conjunto de etiquetas de una conversación (HU-OMNI-04). Aplicar y quitar varias es
 * una sola operación; `[]` la deja sin etiquetas.
 *
 * `assertTagsDelTenant` va ANTES de escribir: los `tagIds` llegan del body, así que es el único
 * punto por el que una etiqueta de otro tenant podría colarse. Si alguna no pertenece, la
 * operación falla entera y no se escribe nada.
 */
export async function setConversationTags(
  tenantId: string,
  clienteId: string,
  tagIds: string[],
): Promise<IConversationResponse> {
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  const unicos = [...new Set(tagIds)];
  await assertTagsDelTenant(tenantId, unicos);

  const updated = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    { tagIds: unicos.map((id) => new Types.ObjectId(id)) },
    { new: true },
  ).lean();
  if (!updated) throw new AppError('Conversación no encontrada.', 404);

  const source = updated as unknown as IConversationSource;
  const asignado = await resolveAsignado(tenantId, source.asesorId);
  const tagMap = await findTagsByIds(tenantId, unicos);
  const leadMap = await resolveLeadMap(tenantId, clienteId);
  const conversation = toConversationResponse(source, null, new Date(), asignado, tagMap, leadMap);

  // HU-IA-08: las etiquetas del hilo de prueba se cuentan en el chat, no en la bandeja del tenant.
  if (updated.esPrueba) {
    await emitirEfectoPrueba(tenantId, clienteId, {
      tipo: 'etiquetas',
      nombres: [...tagMap.values()].map((t) => t.nombre),
    });
    return conversation;
  }

  await publishRealtime({
    type: 'conversation:updated',
    tenantId,
    conversationId: clienteId,
    conversation,
  });
  return conversation;
}

/** Tope de etiquetas por contacto: el mismo que valida `PATCH /conversations/:id/tags`. */
const MAX_ETIQUETAS_CONTACTO = 20;

/**
 * **Añade** etiquetas a un contacto sin quitar las que ya tiene (HU-PDF-02: cerrar o posponer un
 * pendiente). Calcula la unión y delega en `setConversationTags`, así la validación de que las
 * etiquetas son del tenant y el evento `conversation:updated` de la bandeja son exactamente los de
 * siempre. Sin etiquetas nuevas no escribe nada.
 */
export async function addTagsToCliente(
  tenantId: string,
  clienteId: string,
  tagIds: string[],
): Promise<void> {
  if (tagIds.length === 0) return;
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId)
    .select({ tagIds: 1 })
    .lean<{ tagIds?: Types.ObjectId[] }>();
  if (!cliente) throw new AppError('Contacto no encontrado.', 404);

  const actuales = (cliente.tagIds ?? []).map(String);
  const union = [...new Set([...actuales, ...tagIds])];
  if (union.length === actuales.length) {
    // Todas ya estaban: igual se comprueba que existen en el tenant, para no aceptar ids ajenos.
    await assertTagsDelTenant(tenantId, [...new Set(tagIds)]);
    return;
  }
  if (union.length > MAX_ETIQUETAS_CONTACTO) {
    throw new AppError(
      `El contacto no puede tener más de ${MAX_ETIQUETAS_CONTACTO} etiquetas.`,
      422,
    );
  }
  await setConversationTags(tenantId, clienteId, union);
}

/**
 * Asigna, reasigna, auto-asigna o desasigna (`asignadoA: null`) el responsable de una
 * conversación. Cualquier `admin` del tenant puede reasignar una conversación ya asignada a
 * otro `admin` (con cualquier rol de empresa): no hay comprobación de propiedad (HU-OMNI-02).
 */
export async function assignConversation(
  tenantId: string,
  actorId: string,
  clienteId: string,
  asignadoA: string | null,
): Promise<IConversationResponse> {
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  // Única guarda: el destinatario debe ser un admin activo del propio tenant.
  const asignado = asignadoA ? await assertAssignableAdmin(tenantId, asignadoA) : null;

  const source = cliente as unknown as IConversationSource;
  const antes = source.asesorId ? String(source.asesorId) : null;

  if (antes === asignadoA) {
    // Idempotente: mismo valor, sin auditoría ni evento de tiempo real.
    return toConversationResponse(
      source,
      null,
      new Date(),
      asignado,
      await resolveTags(tenantId, source),
      await resolveLeadMap(tenantId, clienteId),
    );
  }

  const updated = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    { asesorId: asignadoA ? new Types.ObjectId(asignadoA) : null },
    { new: true },
  ).lean();
  if (!updated) throw new AppError('Conversación no encontrada.', 404);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'conversation.assign',
    entidad: 'cliente',
    entidadId: clienteId,
    antes: { asignadoA: antes },
    despues: { asignadoA },
  });

  const updatedSource = updated as unknown as IConversationSource;
  const conversation = toConversationResponse(
    updatedSource,
    null,
    new Date(),
    asignado,
    await resolveTags(tenantId, updatedSource),
    await resolveLeadMap(tenantId, clienteId),
  );

  const actorInfo = (await findUsersByIds(tenantId, [actorId])).get(actorId) ?? null;

  // HU-IA-08: una asignación sobre el hilo de prueba no avisa al asesor real ni mueve la bandeja del
  // tenant. Queda en el chat de prueba, y la notificación va al admin que prueba, marcada.
  const ownerPrueba = ownerDePrueba(updated);
  if (ownerPrueba) {
    await emitirEfectoPrueba(tenantId, clienteId, {
      tipo: 'asignado',
      asesor: asignadoA ? { id: asignadoA, nombre: asignado?.nombre ?? 'Asesor' } : null,
    });
    if (asignadoA) {
      await createNotification(tenantId, {
        userId: ownerPrueba,
        tipo: 'assignment',
        conversacionId: clienteId,
        clienteResumen: conversation.nombre ?? conversation.telefono,
        actorId,
        actorNombre: actorInfo?.nombre ?? 'Un administrador',
        mensaje: `(prueba) Se habría asignado la conversación a ${asignado?.nombre ?? 'un asesor'}`,
      });
    }
    return conversation;
  }

  // La notificación se persiste ANTES de publicar: al recibir el evento el front refresca la campana,
  // y si el registro aún no existe esa lectura llega vacía.
  if (asignadoA) {
    await createNotification(tenantId, {
      userId: asignadoA,
      tipo: 'assignment',
      conversacionId: clienteId,
      clienteResumen: conversation.nombre ?? conversation.telefono,
      actorId,
      actorNombre: actorInfo?.nombre ?? 'Un administrador',
      mensaje: `${actorInfo?.nombre ?? 'Un administrador'} te reasignó una conversación`,
    });
  }

  await publishRealtime({
    type: 'conversation:assigned',
    tenantId,
    conversationId: clienteId,
    conversation,
    targetUserId: asignadoA,
    actor: { id: actorId, nombre: actorInfo?.nombre ?? null },
  });
  // MOB-02: same recipient as the notification bell, after the realtime event.
  if (asignadoA) enqueuePush(tenantId, asignadoA, { type: 'conversation.assigned', conversationId: clienteId });

  return conversation;
}

export async function listAssignments(
  tenantId: string,
  clienteId: string,
  query: AssignmentsQuery,
): Promise<IPaginated<IAssignmentResponse>> {
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  if (!cliente) throw new AppError('Conversación no encontrada.', 404);

  const { page, limit } = query;
  // Las dos acciones que cambian el responsable: la reasignación manual y el handoff automático
  // (HU-IA-03), que también asigna. El filtro lo añade HU-IA-05: sin él, esta lista se llenaría de
  // filas vacías —una por clasificación— porque todos los eventos comparten `entidad: 'cliente'`.
  const { data, total } = await listAuditEvents(tenantId, 'cliente', clienteId, page, limit, [
    'conversation.assign',
    'conversation.handoff',
  ]);

  const userIds = new Set<string>();
  for (const evt of data) {
    // Un actor nulo es el sistema (handoff automático, HU-IA-03): no hay `User` que resolver, y
    // meterlo en el set haría que `findUsersByIds` recibiera un id inválido.
    if (evt.actorId) userIds.add(evt.actorId);
    const de = evt.antes['asignadoA'];
    const a = evt.despues['asignadoA'];
    if (typeof de === 'string') userIds.add(de);
    if (typeof a === 'string') userIds.add(a);
  }
  const userMap = await findUsersByIds(tenantId, [...userIds]);

  return {
    data: data.map((evt) => toAssignmentResponse(evt, userMap)),
    page,
    limit,
    total,
  };
}

/**
 * Sube la conversación a la bandeja como pendiente de una persona (HU-IA-02). Se usa cuando la IA
 * no pudo responder: sin esto el fallo se queda en un log que nadie lee, el cliente espera una
 * respuesta que no llega y ningún asesor se entera de que tiene que intervenir.
 *
 * NO apaga `iaHabilitada`: un 429 pasajero de Gemini no debe desactivar el asistente para siempre.
 */
export async function marcarParaAsesor(tenantId: string, clienteId: string): Promise<void> {
  const cliente = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    { $inc: { noLeidos: 1 } },
    { new: true },
  ).lean();
  // Mismo criterio que `notifyInboundMessage`: si la conversación ya no está, no hay nada que
  // notificar y tampoco es un error que deba escalar.
  if (!cliente) return;

  // HU-IA-08: en la prueba no hay bandeja que refrescar; la UI ya sabe que Sofi quedó apagada.
  if (cliente.esPrueba) {
    await emitirEfectoPrueba(tenantId, clienteId, { tipo: 'handoff', motivo: 'error', asesor: null });
    return;
  }

  const source = cliente as unknown as IConversationSource;
  const asignado = await resolveAsignado(tenantId, source.asesorId);
  const tagMap = await resolveTags(tenantId, source);
  const leadMap = await resolveLeadMap(tenantId, clienteId);
  await publishRealtime({
    type: 'conversation:updated',
    tenantId,
    conversationId: clienteId,
    conversation: toConversationResponse(source, null, new Date(), asignado, tagMap, leadMap),
  });
}

/**
 * Transfiere la conversación a una persona y calla a Sofi en ese hilo (HU-IA-03).
 *
 * Va en UNA escritura, y no encadenando `assignConversation` + `setIaHabilitada` +
 * `marcarParaAsesor`, por dos motivos concretos. Esa cadena publicaría **tres** eventos de tiempo
 * real, y el intermedio dejaría la bandeja mostrando una conversación ya asignada con Sofi todavía
 * encendida — un estado que nunca existió de verdad. Y `assignConversation` exige un `actorId` de
 * un usuario real: lo resuelve con `findUsersByIds` y lo audita, y en un handoff automático no hay
 * ninguna persona a la que atribuírselo.
 *
 * `asesorId` solo se fija si la conversación estaba SIN asignar: si ya la lleva alguien, el handoff
 * no se la quita. Apaga la IA y avisa, que es lo que hacía falta.
 */
export async function handoffConversation(
  tenantId: string,
  clienteId: string,
  motivo: HandoffMotivo,
  /**
   * A quién va (AUTH-06): un `DestinoAsignacion` (usuario o grupo de rol/equipo, con reserva), o —
   * formato previo — el id del asesor fijo / `null`, que junto a `estrategiaDestino` se traduce con
   * `destinoDesdeLegado`.
   */
  destinoOAsesor: DestinoAsignacion | string | null,
  /**
   * Formato previo (HU-IA-07); solo se mira si el argumento anterior no es un destino. Omitirlo se
   * deriva de si hay asesor fijo, la misma regla que usa `toDTO` para los documentos guardados antes.
   */
  estrategiaDestino?: EstrategiaDestino,
  /** Qué condición propia del admin lo disparó, cuando el motivo es `custom` (HU-IA-07). */
  condicion: IHandoffCondicionAplicada | null = null,
): Promise<void> {
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  // Mismo criterio que `marcarParaAsesor`: una conversación borrada a mitad del job no es un error
  // que deba tumbar el worker.
  if (!cliente) return;

  const source = cliente as unknown as IConversationSource;

  // Idempotencia: con Sofi ya apagada, este hilo o bien ya se transfirió o bien lo tomó un asesor a
  // mano. En ninguno de los dos casos hay que reasignar, auditar ni volver a avisar a nadie.
  if (source.iaHabilitada === false) return;

  const yaTeniaAsesor = !!source.asesorId;
  const destinoConfigurado =
    destinoOAsesor !== null && typeof destinoOAsesor === 'object'
      ? destinoOAsesor
      : destinoDesdeLegado(estrategiaDestino, destinoOAsesor);
  const destino = yaTeniaAsesor
    ? String(source.asesorId)
    : await resolverDestino(tenantId, destinoConfigurado);

  const updated = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    {
      $set: {
        iaHabilitada: false,
        handoffAt: new Date(),
        handoffMotivo: motivo,
        handoffCondicion: condicion,
        ...(yaTeniaAsesor || !destino ? {} : { asesorId: new Types.ObjectId(destino) }),
      },
      // La conversación tiene que aparecer como pendiente aunque el asesor la tuviera leída: a
      // partir de ahora hay alguien esperando respuesta humana.
      $inc: { noLeidos: 1 },
    },
    { new: true },
  ).lean();
  if (!updated) return;

  await recordAuditEvent(tenantId, {
    // El sistema, no una persona. Ver `IAuditEvent.actorId`.
    actorId: null,
    accion: 'conversation.handoff',
    entidad: 'cliente',
    entidadId: clienteId,
    antes: { iaHabilitada: true, asignadoA: yaTeniaAsesor ? String(source.asesorId) : null },
    despues: { iaHabilitada: false, asignadoA: destino, motivo, condicion: condicion?.nombre ?? null },
  });

  const updatedSource = updated as unknown as IConversationSource;
  const conversation = toConversationResponse(
    updatedSource,
    null,
    new Date(),
    await resolveAsignado(tenantId, updatedSource.asesorId),
    await resolveTags(tenantId, updatedSource),
    await resolveLeadMap(tenantId, clienteId),
  );

  // HU-IA-08: la transferencia del hilo de prueba se cuenta en el chat y avisa al admin que prueba,
  // nunca al asesor destino ni a la bandeja del tenant.
  const ownerPrueba = ownerDePrueba(updated);
  if (ownerPrueba) {
    const asesorDestino = await resolveAsignado(tenantId, updatedSource.asesorId);
    await emitirEfectoPrueba(tenantId, clienteId, {
      tipo: 'handoff',
      motivo,
      asesor: asesorDestino
        ? { id: String(updatedSource.asesorId), nombre: asesorDestino.nombre }
        : null,
    });
    await createNotification(tenantId, {
      userId: ownerPrueba,
      tipo: 'handoff',
      conversacionId: clienteId,
      clienteResumen: conversation.nombre ?? conversation.telefono,
      actorId: null,
      actorNombre: 'Sofi',
      mensaje: `(prueba) Sofi habría transferido la conversación${
        asesorDestino ? ` a ${asesorDestino.nombre}` : ''
      }`,
    });
    return;
  }

  // Un solo evento. `conversation:assigned` solo si hay un destinatario NUEVO al que avisar: si la
  // conversación ya la llevaba alguien, o si no hay a quién asignársela, nadie estrena
  // responsabilidad y el evento correcto es el de actualización.
  if (!yaTeniaAsesor && destino) {
    // Persistir antes de publicar: el front refresca la campana al recibir el evento.
    await createNotification(tenantId, {
      userId: destino,
      tipo: 'handoff',
      conversacionId: clienteId,
      clienteResumen: conversation.nombre ?? conversation.telefono,
      actorId: null,
      actorNombre: 'Sofi',
      mensaje: 'Sofi te transfirió una conversación',
    });
    await publishRealtime({
      type: 'conversation:assigned',
      tenantId,
      conversationId: clienteId,
      conversation,
      targetUserId: destino,
      actor: { id: null, nombre: 'Sofi' },
    });
    enqueuePush(tenantId, destino, { type: 'conversation.handoff', conversationId: clienteId });
  } else {
    await publishRealtime({ type: 'conversation:updated', tenantId, conversationId: clienteId, conversation });
  }
}

/**
 * A quién se le pasa la conversación (AUTH-06): lo decide el resolvedor único. Si falla (p. ej. la
 * agregación de carga), se reintenta con el destino por defecto en vez de propagar: un handoff que no
 * asigna deja a un cliente esperando; uno que asigna al primero es solo un reparto subóptimo.
 */
async function resolverDestino(tenantId: string, destino: DestinoAsignacion): Promise<string | null> {
  try {
    return await resolverDestinoAsignacion(tenantId, destino);
  } catch (err: unknown) {
    logger.warn('Handoff: falló el reparto configurado; se usa el destino por defecto', {
      tenantId,
      error: String(err),
    });
    return resolverDestinoAsignacion(tenantId, DESTINO_POR_DEFECTO);
  }
}

/**
 * Llamada desde el worker al recibir un entrante: incrementa el contador de no leídos y
 * publica `message:new` para que la bandeja se actualice en vivo. `upsertByMetaUser` ya
 * refrescó `ultimoMensajeAt` y la ventana de 24 h.
 */
export async function notifyInboundMessage(
  tenantId: string,
  clienteId: string,
  savedMsg: IMessageSource,
): Promise<void> {
  const cliente = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: new Types.ObjectId(clienteId) },
    { $inc: { noLeidos: 1 } },
    { new: true },
  ).lean();
  if (!cliente) return;

  // HU-IA-08: el entrante de la conversación de prueba solo lo ve su dueño.
  const ownerPrueba = ownerDePrueba(cliente);
  if (ownerPrueba) {
    await emitirMensajePrueba(tenantId, ownerPrueba, toMessageResponse(savedMsg, String(tenantId)));
    return;
  }

  const source = cliente as unknown as IConversationSource;
  const asignado = await resolveAsignado(tenantId, source.asesorId);
  const tagMap = await resolveTags(tenantId, source);
  const message = toMessageResponse(savedMsg, String(tenantId));
  await publishRealtime({
    type: 'message:new',
    tenantId,
    conversationId: clienteId,
    message,
    // `?? nonTextPreview`: una imagen sin pie de foto tiene `texto: null`, y pasarlo tal cual
    // dejaría la conversación EN BLANCO en la lista lateral hasta el siguiente refetch, que
    // sí la calcula bien. El evento en vivo debe decir lo mismo que `listConversations`.
    conversation: toConversationResponse(
      source,
      message.texto ?? nonTextPreview(message.tipo),
      new Date(),
      asignado,
      tagMap,
    ),
  });

  // MOB-02: push only to the assigned advisor and only when Sofi is not answering; an unassigned
  // conversation notifies whoever receives it later (assignment or handoff).
  if (source.asesorId && (source.iaHabilitada ?? true) === false) {
    enqueuePush(tenantId, String(source.asesorId), { type: 'message.new', conversationId: clienteId });
  }
}
