import { isTenantEnabledForJob } from './tenant-gate.js';
import { Types } from 'mongoose';
import {
  AI_REPLY_JOB_NAME,
  MEDIA_INGEST_JOB,
  aiReplyQueue,
  mediaIngestQueue,
} from '../config/queues.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../utils/AppError.js';
import { findByIdScoped, findScoped } from '../repositories/base.repository.js';
import { Cliente } from '../features/cliente/cliente.model.js';
import { resolveWebhookTenant } from '../features/webhook/webhook.service.js';
import { upsertByMetaUser } from '../features/cliente/cliente.service.js';
import { saveMessage, updateDeliveryStatus } from '../features/message/message.service.js';
import { notifyInboundMessage, replyFromIa } from '../features/conversation/conversation.service.js';
import { aperturaDeError, esVentanaCerrada } from '../features/send-window/send-window.service.js';
import { descartarIaPorVentana } from './ai-ventana.js';
import { Message } from '../features/message/message.model.js';
import { ejecutarFlujo } from '../features/flow/flow.runtime.service.js';
import { getActiveFlow, resolverFlujoPara } from '../features/flow/flow.service.js';
import type { IMessageSource } from '../features/conversation/conversation.mapper.js';
import {
  extraerMedia,
  extraerTexto,
  parseDeliveryStatuses,
} from '../integrations/meta/meta-whatsapp.normalizer.js';
import type { IWhatsAppMessage, IWhatsAppWebhookPayload } from '../features/webhook/webhook.types.js';
import { esTipoConTexto, mapTipoMensajeMeta } from '../features/message/message.types.js';
import { clasificarTexto } from '../features/media/media.service.js';
import { mediaIngestJobId } from './media-ingest.processor.js';
import { registrarRespuestaCampana } from '../features/campaign/campaign.metrics.service.js';
import { MENSAJE_SOLO_TEXTO } from './ai-reply.messages.js';
import {
  OPT_OUT_CONFIRMATION,
  isOptOutRequest,
  registerOptOut,
} from '../features/cliente/marketing-opt-out.js';

/**
 * Lo que `responderAutomaticamente` necesita de un mensaje entrante, sin atarse a Meta (HU-IA-08).
 * El webhook lo arma desde `IWhatsAppMessage`; el chat de prueba lo arma desde lo que escribe el
 * admin. Así los dos pasan por exactamente la misma decisión flujo-vs-Sofi.
 */
export interface IEntradaAutomatica {
  /** `msg.type` de Meta (`text`, `image`…): decide si Sofi lee el mensaje o acusa recibo. */
  tipo: string;
  texto?: string;
  /** Clave de idempotencia del flujo (`metaMessageId`). */
  mensajeId: string;
}

export interface InboundJobData {
  tenantId: string;
  payload: IWhatsAppWebhookPayload;
}

/**
 * Identidad de la ventana de agrupación (HU-IA-02). Todos los mensajes de un mismo cliente que caen
 * en el mismo tramo de `AI_REPLY_WINDOW_MS` comparten `jobId`, y `Queue.add` con un `jobId` que ya
 * existe es un no-op: solo el primer mensaje de la ráfaga crea el job. Cuando ese job corre, lee el
 * hilo desde Mongo y ve la ráfaga entera, así que responde una vez a todo.
 *
 * Ventanas fijas y no deslizantes a propósito: reprogramar en cada mensaje exigiría
 * `getJob` + `remove` + `add` —tres viajes a Redis por mensaje— y competiría con el worker si el job
 * ya pasó a `active`. Lo que una ráfaga a caballo entre dos ventanas produce (dos jobs) lo resuelve
 * la guarda de `processAiReplyJob`, que no responde si lo último del hilo ya es del bot.
 *
 * El `tenantId` va por delante: dos clientes con el mismo `_id` en empresas distintas —imposible
 * hoy, pero gratis de blindar— nunca deben compartir ventana.
 *
 * **Sin `:` en el identificador.** BullMQ los rechaza en un `jobId` personalizado
 * (`Custom Id cannot contain :`, `job.js:1047-1050`). Tolera el caso de exactamente tres tramos por
 * compatibilidad con repeatable jobs antiguos, pero su propio código marca esa rama para
 * eliminarla, así que aquí no hay ninguno — no se trata de dejar tres, se trata de no dejar
 * ninguno. Con dos puntos, `aiReplyQueue.add` lanzaba y el auto-reply no se encolaba jamás: eso fue
 * HT-AI-02, y la suite entera pasaba porque el mock de la cola acepta cualquier id.
 *
 * El prefijo `ai-reply` es redundante con el nombre de la cola, pero garantiza que el id nunca sea
 * un entero puro, que es la otra regla de `validateOptions`.
 */
export function ventanaJobId(tenantId: string, clienteId: string, ahora: number): string {
  const ventana = Math.floor(ahora / env.AI_REPLY_WINDOW_MS);
  return `ai-reply-${tenantId}-${clienteId}-${ventana}`;
}

/**
 * Acusa recibo de un mensaje que Sofi todavía no sabe leer (audio, imagen, documento). El silencio
 * es peor que el acuse: el cliente no sabe si su mensaje llegó siquiera.
 *
 * Se manda **una sola vez** por racha: si lo último del hilo ya es este acuse, no se repite, para
 * que mandar tres notas de voz no devuelva tres veces la misma frase.
 */
async function acusarNoTexto(tenantId: string, clienteId: string): Promise<void> {
  // Se mira el último mensaje CON TEXTO, no el último a secas: el audio o la imagen que acaba de
  // llegar ya está guardado y sería siempre el último, así que preguntar por él no distinguiría
  // nada. Si lo último que se dijo con palabras fue este mismo acuse, el cliente ya lo leyó.
  // Y si escribió algo entre medias, su texto gana y el acuse vuelve a tener sentido.
  const [ultimoConTexto] = await findScoped(Message, tenantId, {
    clienteId: new Types.ObjectId(clienteId),
    texto: { $exists: true, $nin: [null, ''] },
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(1)
    .lean();

  if (ultimoConTexto?.texto === MENSAJE_SOLO_TEXTO) return;

  try {
    await replyFromIa(tenantId, clienteId, MENSAJE_SOLO_TEXTO);
  } catch (err: unknown) {
    // Fuera de la ventana horaria de `ia` (HU-CONF-01): el acuse se descarta y la conversación
    // sube a un asesor, como cualquier otro mensaje de Sofi.
    if (esVentanaCerrada(err)) {
      await descartarIaPorVentana(tenantId, clienteId, aperturaDeError(err));
      return;
    }
    // Fuera de la ventana de 24 h o cuota agotada. No puede tumbar la ingesta del mensaje, que ya
    // está guardado y notificado: el acuse es un extra, no el trabajo principal de este worker.
    if (err instanceof AppError) {
      logger.warn('Acuse de no-texto no enviado', { tenantId, clienteId, motivo: err.message });
      return;
    }
    throw err;
  }
}

/**
 * Confirms an opt-out. It never fails the ingestion: the opt-out is already stored, and a closed
 * window or an exhausted quota only costs the confirmation.
 */
async function confirmOptOut(tenantId: string, clienteId: string): Promise<void> {
  try {
    if (!(await isTenantEnabledForJob('inbound-message', tenantId))) return;
    await replyFromIa(tenantId, clienteId, OPT_OUT_CONFIRMATION);
  } catch (err: unknown) {
    logger.warn('Opt-out confirmation not sent', { tenantId, clienteId, error: String(err) });
  }
}

/**
 * Cuándo escribió el contacto según Meta (`timestamp` en segundos), no cuándo lo procesamos: con la
 * cola atrasada, la diferencia podría sacar de la ventana de atribución una respuesta legítima.
 */
function momentoDelMensaje(msg: IWhatsAppMessage): Date {
  const segundos = Number(msg.timestamp);
  return Number.isFinite(segundos) && segundos > 0 ? new Date(segundos * 1000) : new Date();
}

/**
 * Ingesta de un webhook entrante de WhatsApp: persiste los mensajes, refresca la bandeja en vivo y
 * decide si Sofi debe responder. Función pura respecto de BullMQ —el `Worker` se construye en
 * `worker.ts`— para que la decisión de auto-responder se pueda testear sin Redis.
 */
export async function processInboundJob(data: InboundJobData): Promise<void> {
  const { payload } = data;

  for (const entry of payload.entry) {
    for (const change of entry.changes) {
      // HT-WA-04: el payload puede traer cambios de otros campos (estado de plantillas). Esos van por
      // su propia cola y no tienen `metadata`: aquí solo se ingieren mensajes.
      if (change.field !== 'messages') continue;
      const value = change.value;
      const phoneNumberId = value.metadata.phone_number_id;

      const integration = await resolveWebhookTenant(phoneNumberId);
      if (!integration) {
        logger.warn('phone_number_id sin tenant asociado', { phoneNumberId });
        continue;
      }

      const tenantId = integration.tenantId.toString();
      const tenantOid = new Types.ObjectId(tenantId);
      // ADR 0025 §5: lazy, once per change. A blocked tenant still stores and notifies inbound
      // messages; only the auto-reply branch (flow, ai-reply, non-text ack) is cut.
      let autoReplyAllowed: boolean | undefined;

      for (const msg of value.messages ?? []) {
        const contact = value.contacts?.find((c) => c.wa_id === msg.from);
        const nombre = contact?.profile.name;

        const cliente = await upsertByMetaUser(tenantId, msg.from, msg.from, 'whatsapp', nombre);
        const clienteId = cliente._id as Types.ObjectId;

        // A clear opt-out is stored BEFORE the message: a retry skips messages already saved, so doing
        // it later could lose the request after a transient failure. Repeating it is harmless.
        const optOutRequested = isOptOutRequest(msg.text?.body ?? msg.button?.text);
        if (optOutRequested) await registerOptOut(tenantId, clienteId.toString());

        const media = extraerMedia(msg);
        const texto = extraerTexto(msg);
        // Un mensaje de texto con una URL dentro se clasifica como `enlace` al PERSISTIR, no al
        // leer: así el hilo no tiene que re-analizar el histórico en cada consulta. El `texto` se
        // conserva íntegro — `enlace` acompaña al texto, no lo sustituye.
        const clasificado = media ? null : clasificarTexto(texto);

        const { message: saved, creado } = await saveMessage(tenantId, {
          tenantId: tenantOid,
          clienteId,
          canal: 'whatsapp',
          direccion: 'inbound',
          sender: 'user',
          tipo: clasificado?.tipo ?? mapTipoMensajeMeta(msg.type),
          ...(texto ? { texto } : {}),
          ...(clasificado?.previewEnlace ? { previewEnlace: clasificado.previewEnlace } : {}),
          ...(media
            ? {
                media: {
                  estado: 'pendiente' as const,
                  mimeType: media.mime_type,
                  metaMediaId: media.id,
                  intentos: 0,
                  ...(media.filename ? { nombreArchivo: media.filename } : {}),
                  ...(media.sha256 ? { sha256: media.sha256 } : {}),
                  // HU-OMNI-07: Meta marca con `voice: true` el audio grabado en WhatsApp (nota de
                  // voz) frente a un archivo de audio reenviado. Solo existe en `audio`.
                  ...(msg.type === 'audio' ? { esNotaDeVoz: media.voice === true } : {}),
                },
              }
            : {}),
          metaMessageId: msg.id,
          status: 'sent',
        });

        // Meta reenvía webhooks que no recibieron 200 a tiempo (HU-MARK-05). Si este mensaje ya
        // estaba guardado, todo lo de abajo ya ocurrió la primera vez: volver a hacerlo sumaría
        // otro no leído, duplicaría el aviso en la bandeja y podría responderle dos veces.
        if (!creado) continue;

        // Bandeja en vivo: sube el contador de no leídos y emite message:new al tenant.
        await notifyInboundMessage(tenantId, clienteId.toString(), saved as unknown as IMessageSource);

        // HU-MARK-04: ¿responde a una campaña? Va después de persistir y notificar, y aislado: una
        // métrica nunca puede costar la ingesta, ni reintentar el job entero por un fallo ajeno.
        try {
          await registrarRespuestaCampana(tenantId, clienteId.toString(), momentoDelMensaje(msg));
        } catch (err: unknown) {
          logger.error('No se pudo atribuir la respuesta a una campaña', {
            tenantId,
            clienteId: clienteId.toString(),
            error: String(err),
          });
        }

        // La descarga va en su propia cola: el mensaje ya está guardado y en la bandeja, y bajar
        // 16 MB dentro de ESTE job convertiría una ingesta de 200 ms en una de varios segundos,
        // con el asesor esperando a ver entrar el mensaje.
        if (media && env.MEDIA_INGEST_ENABLED === 'on') {
          await encolarIngestaDeMedia(tenantId, String(saved._id), clienteId.toString());
        }

        // The confirmation replaces the flow or AI reply, even with Sofi off for this contact.
        if (optOutRequested) {
          await confirmOptOut(tenantId, clienteId.toString());
          continue;
        }

        if (cliente.iaHabilitada) {
          try {
            // The enablement read lives inside this try: if it fails we fail closed (no
            // auto-reply) instead of retrying the whole ingestion.
            autoReplyAllowed ??= await isTenantEnabledForJob('inbound-message', tenantId);
            if (autoReplyAllowed) {
              await responderAutomaticamente(tenantId, clienteId.toString(), {
                tipo: msg.type,
                mensajeId: msg.id,
                ...(msg.text?.body ? { texto: msg.text.body } : {}),
              });
            }
          } catch (err: unknown) {
            // Que el bot no arranque no deshace lo que ya pasó: el mensaje está guardado y en la
            // bandeja. Tumbar el job entero no recupera nada, y con `attempts` > 1 reintentaría
            // TODA la ingesta (persistencia incluida) por un fallo que no está ahí.
            // Nivel `error` a propósito: al no quedar el job en `failed`, este log es el único
            // rastro que queda. Fue la cola de fallidos la que permitió diagnosticar HT-AI-02.
            logger.error('La respuesta automática falló en un mensaje entrante', {
              tenantId,
              clienteId: clienteId.toString(),
              error: String(err),
            });
          }
        }
      }

      const statuses = parseDeliveryStatuses(value);
      for (const { metaMessageId, status } of statuses) {
        await updateDeliveryStatus(tenantId, metaMessageId, status);
      }
    }
  }
}

/**
 * Decide QUIÉN contesta un mensaje entrante cuando la IA está habilitada para el cliente.
 *
 * Hay dos motores de respuesta automática y solo puede hablar uno, o el cliente recibe dos
 * respuestas al mismo mensaje:
 *  - **Motor de flujos** (HU-FLOW-01/02/03) si el tenant tiene un flujo `activo`. Es un guión
 *    explícito que la empresa diseñó, así que manda sobre la conversación libre.
 *  - **Sofi** (HU-IA-01/02) en caso contrario: RAG sobre la KB, con la ventana de agrupación.
 *
 * El discriminante es `getActiveFlow` y no si `ejecutarFlujo` hizo algo: este último también
 * corta en seco por idempotencia (`metaMessageId` repetido) o porque un asesor tomó la
 * conversación, y en esos casos tampoco debe entrar Sofi de rebote. La única excepción es
 * `trigger_no_cumplido` (HU-FLOW-04): el flow existe pero su disparador no se cumple para este
 * mensaje, así que contesta Sofi como si no hubiera flow.
 */
export async function responderAutomaticamente(
  tenantId: string,
  clienteId: string,
  entrada: IEntradaAutomatica,
): Promise<void> {
  // El flujo que corre lo decide el cliente: uno real usa el activo del tenant; la conversación de
  // prueba (HU-IA-08) puede apuntar a otro. `resolverFlujoPara` es la única que lo sabe.
  const cliente = await findByIdScoped(Cliente, tenantId, clienteId).lean();
  const flujo = cliente ? await resolverFlujoPara(tenantId, cliente) : await getActiveFlow(tenantId);

  if (flujo) {
    const resultado = await ejecutarFlujo(tenantId, clienteId, entrada.texto ?? '', entrada.mensajeId);
    if (resultado !== 'trigger_no_cumplido') return;
  }

  await atenderConSofi(tenantId, clienteId, entrada.tipo, entrada.texto);
}

/**
 * Qué hace Sofi con un mensaje entrante: encolar una respuesta si es texto, acusar recibo si no.
 * Nunca ignorarlo en silencio (HU-IA-02).
 */
async function atenderConSofi(
  tenantId: string,
  clienteId: string,
  tipo: string,
  texto: string | undefined,
): Promise<void> {
  // `esTipoConTexto` y no `!== 'texto'`: desde HU-OMNI-06 un enlace es su propio tipo y sigue
  // siendo un mensaje legible. Preguntar por la igualdad estricta mandaría el acuse de "solo
  // entiendo texto" a cualquiera que comparta un link, que es justo lo contrario de lo que este
  // guard pretende.
  if (!esTipoConTexto(mapTipoMensajeMeta(tipo)) || !texto) {
    await acusarNoTexto(tenantId, clienteId);
    return;
  }

  const ahora = Date.now();
  // En cola aparte: generar y enviar es lento y puede fallar, y no debe arrastrar consigo la
  // ingesta del mensaje, que ya está hecha.
  await aiReplyQueue.add(
    AI_REPLY_JOB_NAME,
    { tenantId, clienteId, recibidoEn: ahora },
    {
      // El `jobId` de ventana agrupa la ráfaga; el `delay` da tiempo a que termine antes de
      // responder. Ver `ventanaJobId`.
      jobId: ventanaJobId(tenantId, clienteId, ahora),
      delay: env.AI_REPLY_WINDOW_MS,
      // Sin reintentos: cada intento vuelve a pagar embedding + generación, y los fallos
      // esperables (fuera de ventana, cuota) no se arreglan repitiendo.
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: 100,
    },
  );
}

/**
 * Encola la descarga del archivo de un mensaje ya persistido.
 *
 * `attempts: 5` con backoff exponencial: los fallos recuperables aquí son 429 y 5xx de Graph, que
 * se resuelven solos con tiempo. Los definitivos (media caducada, tamaño excedido) los corta el
 * propio processor sin gastar intentos.
 *
 * Que encolar falle no puede tumbar la ingesta: el mensaje ya está guardado y notificado, y la
 * media se queda en `pendiente` —recuperable a mano— en vez de perderse el mensaje entero.
 */
async function encolarIngestaDeMedia(
  tenantId: string,
  messageId: string,
  clienteId: string,
): Promise<void> {
  try {
    await mediaIngestQueue.add(
      MEDIA_INGEST_JOB,
      { tenantId, messageId, clienteId },
      {
        jobId: mediaIngestJobId(tenantId, messageId),
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: true,
        removeOnFail: 100,
      },
    );
  } catch (err: unknown) {
    logger.error('No se pudo encolar la descarga de media', {
      tenantId,
      messageId,
      error: String(err),
    });
  }
}
