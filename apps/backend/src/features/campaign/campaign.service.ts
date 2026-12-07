import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import {
  aggregateScoped,
  countScoped,
  createScoped,
  findByIdScoped,
  findOneAndUpdateScoped,
  findScoped,
  updateManyScoped,
} from '../../repositories/base.repository.js';
import {
  CAMPAIGN_BATCH_JOB,
  CAMPAIGN_SCHEDULED_START_JOB,
  campaignQueue,
} from '../../config/queues.js';
import { construirCampaignMediaKey, getMediaStorage } from '../../integrations/storage/index.js';
import { logger } from '../../utils/logger.js';
import { firmarUrlMedia, recursoImagenCampana } from '../media/media.token.js';
import { assertWithinQuota, incrementUsage } from '../usage/usage.service.js';
import {
  assertContenidoCompatible,
  prepararImagenPorDefecto,
} from '../whatsapp-template/whatsapp-template.service.js';
import { asegurarMetaMediaId, extensionImagen } from '../media/media-meta-cache.js';
import {
  aImagenAlmacenada,
  consumirSubida,
  exigirImagen,
  registrarSubida,
  toUploadResponse,
  validarImagenCabecera,
} from '../media/media-upload.service.js';
import type { IUploadResponse } from '../media/media.types.js';
import { WhatsAppTemplate } from '../whatsapp-template/whatsapp-template.model.js';
import { getChannelCapacity } from '../channel/channel.service.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { consultarVentana } from '../send-window/send-window.service.js';
import { Cliente } from '../cliente/cliente.model.js';
import { Message } from '../message/message.model.js';
import { Campaign } from './campaign.model.js';
import { CampaignRecipient } from './campaign-recipient.model.js';
import { assertPuedeLanzar, calcularPresupuesto } from './campaign.pacing.js';
import { assertParametrosDinamicos } from './campaign.parametros.js';
import {
  construirFiltroSegmento,
  facetasSegmento,
  listarAudiencia,
  previewSegmento,
} from './campaign.segment.service.js';
import { marcarEntregado, registrarLectura } from './campaign.metrics.service.js';
import {
  construirFiltroMensajesRecientes,
  previewMensajesRecientes,
  resolverRangoDelTenant,
} from './campaign.audience-reciente.service.js';
import { findOrCreateTagPorNombre, findTagById, findTagsByIds } from '../tag/tag.service.js';
import type { ITagResponse } from '../tag/tag.types.js';
import type { FilterQuery } from 'mongoose';
import type { ICliente, IClienteDocument } from '../cliente/cliente.types.js';
import type { LeanWhatsAppTemplate } from '../whatsapp-template/whatsapp-template.types.js';
import type { MessageStatus } from '../message/message.types.js';
import type {
  CampaignStartJobData,
  AudienciaInputDTO,
  CreateCampaignDTO,
  EstadoDestinatario,
  IAudienciaCampana,
  IAudiencePreviewResponse,
  SendCampaignDTO,
  EtiquetaEnvioDTO,
  IImagenCampana,
  IImagenCampanaResponse,
  IImagenSubida,
  MimeImagenCampana,
  RescheduleCampaignDTO,
  ScheduleCampaignDTO,
  ICampaignDetalleResponse,
  ICampaignRecipientResponse,
  ICampaignResponse,
  IPaged,
  IPresupuestoResponse,
  ISegmentPreviewResponse,
  ISegmentFacetasResponse,
  IAudienciaResponse,
  ISegmentoFiltros,
  LeanCampaign,
  LeanCampaignRecipient,
} from './campaign.types.js';
import { ESTADOS_DESTINATARIO, MIMES_IMAGEN_CAMPANA } from './campaign.types.js';

type TenantId = string | Types.ObjectId;

const MS_24H = 86_400_000;
/** Tamaño de cada `insertMany` al materializar el segmento. */
const LOTE_MATERIALIZACION = 500;

// ─── Mapeadores ─────────────────────────────────────────────────────────────────

/**
 * URL firmada de la imagen de cabecera (HU-MARK-03). Relativa a la base del API, igual que
 * `urlArchivo` de los mensajes: el front le antepone `VITE_API_BASE_URL`.
 */
function toImagenResponse(c: LeanCampaign): IImagenCampanaResponse | null {
  // `?.` porque las campañas de MARK-01 anteriores al campo no lo traen en el documento crudo.
  const imagen = c.contenido?.imagen;
  if (!imagen) return null;
  const campaignId = c._id.toString();
  const token = firmarUrlMedia(c.tenantId.toString(), recursoImagenCampana(campaignId));
  return {
    url: `/media/campaigns/${campaignId}/imagen?t=${token}`,
    mimeType: imagen.mimeType,
    tamanoBytes: imagen.tamanoBytes,
  };
}

/** Audiencia tal como se guarda, con el default de las campañas anteriores a HU-MARK-07. */
function audienciaDe(c: LeanCampaign): IAudienciaCampana {
  return c.audiencia ?? { tipo: 'segmento', rango: null, desde: null, hasta: null, zonaHoraria: null };
}

function toCampaignResponse(c: LeanCampaign, etiqueta: ITagResponse | null = null): ICampaignResponse {
  const audiencia = audienciaDe(c);
  return {
    id: c._id.toString(),
    nombre: c.nombre,
    estado: c.estado,
    filtros: c.filtros,
    templateId: c.templateId.toString(),
    parametros: c.parametros,
    parametrosDinamicos: (c.parametrosDinamicos ?? []).map(({ indice, campo }) => ({ indice, campo })),
    imagen: toImagenResponse(c),
    totales: c.totales,
    presupuesto: c.presupuesto,
    programadaPara: c.programadaPara ? c.programadaPara.toISOString() : null,
    iniciadaAt: c.iniciadaAt ? c.iniciadaAt.toISOString() : null,
    finalizadaAt: c.finalizadaAt ? c.finalizadaAt.toISOString() : null,
    retenidaHasta: c.retenidaHasta ? c.retenidaHasta.toISOString() : null,
    motivo: c.motivo,
    audiencia: {
      tipo: audiencia.tipo,
      rango: audiencia.rango ?? null,
      desde: audiencia.desde ? audiencia.desde.toISOString() : null,
      hasta: audiencia.hasta ? audiencia.hasta.toISOString() : null,
      zonaHoraria: audiencia.zonaHoraria ?? null,
    },
    etiqueta: etiqueta ? { id: etiqueta.id, nombre: etiqueta.nombre, color: etiqueta.color } : null,
    createdAt: (c.createdAt ?? new Date()).toISOString(),
  };
}

/**
 * Respuesta con la etiqueta hidratada (HU-MARK-07). Una etiqueta borrada después del envío es una
 * referencia colgada: se responde `null` en vez de romper el detalle.
 */
async function responder(tenantId: TenantId, c: LeanCampaign): Promise<ICampaignResponse> {
  const etiqueta = c.tagId ? await findTagById(tenantId, c.tagId.toString()) : null;
  return toCampaignResponse(c, etiqueta);
}

function toRecipientResponse(r: LeanCampaignRecipient): ICampaignRecipientResponse {
  return {
    id: r._id.toString(),
    clienteId: r.clienteId.toString(),
    telefono: r.telefono,
    estado: r.estado,
    error: r.error,
    enviadoAt: r.enviadoAt ? r.enviadoAt.toISOString() : null,
  };
}

/** `findByIdScoped` + 404. Otro tenant recibe 404, **nunca 403**: no confirma que el id exista. */
async function getCampaignOrFail(tenantId: TenantId, campaignId: string): Promise<LeanCampaign> {
  const campana = await findByIdScoped(Campaign, tenantId, campaignId).lean<LeanCampaign | null>();
  if (!campana) throw new AppError('Campaña no encontrada.', 404);
  return campana;
}

// ─── Presupuesto ────────────────────────────────────────────────────────────────

/**
 * Destinatarios **únicos** alcanzados con plantilla en las últimas 24 h.
 *
 * Únicos y no mensajes: el tier de Meta cuenta *conversaciones iniciadas por la empresa*, así que
 * dos plantillas al mismo contacto el mismo día consumen una. De ahí el `$group` por `clienteId`.
 *
 * Cuenta TODO el outbound de tipo plantilla del tenant, no solo el de campañas: los recordatorios
 * de HU-FLOW-02 y los envíos manuales salen del mismo número y gastan el mismo cupo.
 */
export async function contarConsumo24h(tenantId: TenantId): Promise<number> {
  const desde = new Date(Date.now() - MS_24H);

  const filas = await aggregateScoped<{ _id: null; total: number }>(Message, tenantId, [
    // `$in` con los dos valores mientras dure la fase `expand` de HU-OMNI-06: la ventana rodante
    // mira 24 h hacia atrás, así que aunque el enum ya se escriba en español, aquí siguen entrando
    // documentos escritos con `'template'` hasta un día después del despliegue —y más, si el script
    // de migración se retrasa—. Contar solo uno de los dos devolvería un consumo menor del real, el
    // presupuesto saldría inflado y la campaña se pasaría del tier del número: Meta no responde con
    // un error, rechaza mensajes y degrada la calidad de la WABA. Se reduce a un único valor en la
    // fase `contract`, no antes.
    {
      $match: {
        direccion: 'outbound',
        tipo: { $in: ['plantilla', 'template'] },
        createdAt: { $gte: desde },
      },
    },
    { $group: { _id: '$clienteId' } },
    { $group: { _id: null, total: { $sum: 1 } } },
  ]);

  return filas[0]?.total ?? 0;
}

/** Presupuesto vigente: capacidad del número menos lo ya gastado en la ventana rodante. */
export async function resolverPresupuesto(tenantId: TenantId): Promise<IPresupuestoResponse> {
  const [capacidad, consumido24h] = await Promise.all([
    getChannelCapacity(tenantId),
    contarConsumo24h(tenantId),
  ]);

  return calcularPresupuesto({
    tier: capacidad.messagingTier,
    calidad: capacidad.qualityRating,
    consumido24h,
    margen: env.CAMPAIGN_SAFETY_MARGIN,
    intervaloMinimoMs: env.CAMPAIGN_MIN_INTERVAL_MS,
  });
}

// ─── Vista previa del segmento ──────────────────────────────────────────────────

export async function previewSegment(
  tenantId: TenantId,
  filtros: ISegmentoFiltros,
): Promise<ISegmentPreviewResponse> {
  const [segmento, presupuesto] = await Promise.all([
    previewSegmento(tenantId, filtros),
    resolverPresupuesto(tenantId),
  ]);

  return { ...segmento, presupuesto };
}

/**
 * Vista previa de la audiencia "mensajes recientes" (HU-MARK-07): conteo, muestra, resumen,
 * presupuesto y el rango ya resuelto en la zona del tenant, para que el wizard muestre exactamente
 * qué periodo se va a usar sin recalcular fechas en el navegador.
 */
export async function previewAudience(
  tenantId: TenantId,
  audiencia: Extract<AudienciaInputDTO, { tipo: 'mensajes_recientes' }>,
): Promise<IAudiencePreviewResponse> {
  const rango = await resolverRangoDelTenant(tenantId, audiencia);
  const [audienciaPreview, presupuesto] = await Promise.all([
    previewMensajesRecientes(tenantId, rango),
    resolverPresupuesto(tenantId),
  ]);
  return {
    ...audienciaPreview,
    presupuesto,
    rango: {
      desde: rango.desde.toISOString(),
      hasta: rango.hasta.toISOString(),
      zonaHoraria: rango.zonaHoraria,
    },
  };
}

/** Contactos alcanzables por etapa y por etiqueta, para el constructor de audiencias. */
export function getSegmentFacetas(tenantId: TenantId): Promise<ISegmentFacetasResponse> {
  return facetasSegmento(tenantId);
}

/** La audiencia de unos filtros, paginada y con búsqueda. */
export function listSegmentAudience(
  tenantId: TenantId,
  filtros: ISegmentoFiltros,
  opciones: { busqueda?: string; page: number; limit: number },
): Promise<IAudienciaResponse> {
  return listarAudiencia(tenantId, filtros, opciones);
}

// ─── Alta y lanzamiento ─────────────────────────────────────────────────────────

/**
 * `jobId` estable por campaña y lote.
 *
 * **Sin `:` y sin ser un entero puro**: BullMQ rechaza ambas formas en un `jobId` personalizado, y
 * es exactamente el fallo que dejó el auto-reply sin encolar en HT-AI-02 (ver
 * `workers/inbound-message.processor.ts`). Que sea estable es además la idempotencia del lote:
 * encolar dos veces el mismo es un no-op.
 */
export function campaignJobId(campaignId: string, lote: number): string {
  return `campaign-${campaignId}-${lote}`;
}

export async function encolarLote(
  tenantId: string,
  campaignId: string,
  lote: number,
  delay = 0,
): Promise<void> {
  await campaignQueue.add(
    CAMPAIGN_BATCH_JOB,
    { tenantId, campaignId, lote },
    {
      jobId: campaignJobId(campaignId, lote),
      delay,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    },
  );
}

/**
 * HU-CONF-01, criterio 11. Programar una campaña para una hora en la que la ventana de envío de
 * `campana` está cerrada es casi siempre un descuido (las 3 a. m. por un AM/PM mal puesto): se
 * rechaza con 422 y la siguiente apertura, para que la UI ofrezca usarla. Con la política
 * inactiva o la categoría libre, `consultarVentana` siempre permite.
 */
async function assertProgramacionEnFranja(tenantId: TenantId, programadaPara: Date): Promise<void> {
  const ventana = await consultarVentana(tenantId, 'campana', programadaPara);
  if (ventana.permitido) return;
  throw new AppError('La hora elegida está fuera del horario de envío de campañas.', 422, {
    siguienteApertura: ventana.siguienteApertura?.toISOString() ?? null,
  });
}

export async function createCampaign(
  tenantId: TenantId,
  actorId: string,
  dto: CreateCampaignDTO,
): Promise<ICampaignResponse> {
  if (dto.programadaPara) await assertProgramacionEnFranja(tenantId, new Date(dto.programadaPara));
  // Se valida la plantilla ANTES de crear nada: una campaña en borrador apuntando a una plantilla
  // rechazada es una trampa que solo explota al lanzar, cuando ya se invirtió tiempo en el wizard.
  await assertContenidoCompatible(
    tenantId,
    dto.templateId,
    dto.parametros,
    !!dto.imagenHeaderUploadId,
  );

  // HT-WA-04: la imagen de reemplazo se consume una sola vez y pasa a ser de ESTA campaña. Cambiarla
  // luego no toca la plantilla ni las demás campañas que la usan (criterio 11).
  const reemplazo = dto.imagenHeaderUploadId
    ? await consumirSubida(tenantId, dto.imagenHeaderUploadId, 'cabecera-reemplazo')
    : null;
  const parametrosDinamicos = dto.parametrosDinamicos ?? [];
  assertParametrosDinamicos(dto.parametros, parametrosDinamicos);

  // HU-MARK-07: el rango se resuelve UNA vez y se congela. El envío materializa con estos instantes,
  // así lo que se revisó es lo que sale, aunque se envíe días después (criterio 6).
  const audiencia = await resolverAudiencia(tenantId, dto.audiencia);
  const esReciente = audiencia.tipo === 'mensajes_recientes';
  const destinatariosPrevistos = esReciente
    ? (await previewMensajesRecientes(tenantId, rangoCongelado(audiencia))).total
    : 0;

  // El id va antes que el documento: una etiqueta nueva nace apuntando a su campaña. Se resuelve
  // antes de crear para que un `tagId` ajeno sea un 404 sin dejar una campaña a medias.
  const campaignId = new Types.ObjectId();
  const tagId = dto.etiqueta
    ? await resolverEtiquetaEnvio(tenantId, campaignId.toString(), dto.etiqueta)
    : null;
  const programadaPara = dto.programadaPara ? new Date(dto.programadaPara) : null;

  const creada = await createScoped(Campaign, tenantId, {
    _id: campaignId,
    nombre: dto.nombre,
    // Una audiencia por fechas no segmenta: los filtros se guardan vacíos para que nadie los mezcle.
    filtros: esReciente ? {} : dto.filtros,
    audiencia,
    totales: { destinatarios: destinatariosPrevistos },
    templateId: new Types.ObjectId(dto.templateId),
    parametros: dto.parametros,
    contenido: { imagen: reemplazo ? aImagenAlmacenada(reemplazo) : null },
    parametrosDinamicos,
    tagId,
    estado: programadaPara ? 'programada' : 'borrador',
    programadaPara,
    creadaPor: new Types.ObjectId(actorId),
  });

  const campana = creada.toObject() as LeanCampaign;

  // Arranque exacto a la hora elegida; el barrido de 60 s queda de red de seguridad.
  if (programadaPara) await encolarArranque(tenantId.toString(), campaignId.toString(), programadaPara);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.create',
    entidad: 'campaign',
    entidadId: campana._id.toString(),
    antes: {},
    despues: {
      nombre: campana.nombre,
      estado: campana.estado,
      programadaPara: programadaPara ? programadaPara.toISOString() : null,
      tagId: tagId ? tagId.toString() : null,
    },
  });

  if (dto.lanzar) return launchCampaign(tenantId, actorId, campana._id.toString());

  return responder(tenantId, campana);
}

/** Del DTO al subdocumento guardado. Sin audiencia, la de siempre: segmento por filtros. */
async function resolverAudiencia(
  tenantId: TenantId,
  dto: AudienciaInputDTO | undefined,
): Promise<IAudienciaCampana> {
  if (!dto || dto.tipo === 'segmento') {
    return { tipo: 'segmento', rango: null, desde: null, hasta: null, zonaHoraria: null };
  }
  const rango = await resolverRangoDelTenant(tenantId, dto);
  return {
    tipo: 'mensajes_recientes',
    rango: dto.rango,
    desde: rango.desde,
    hasta: rango.hasta,
    zonaHoraria: rango.zonaHoraria,
  };
}

/** Los instantes congelados de una audiencia por fechas. Sin ellos la campaña está corrupta. */
function rangoCongelado(a: IAudienciaCampana): { desde: Date; hasta: Date } {
  if (!a.desde || !a.hasta) {
    throw new AppError('La campaña no tiene el rango de fechas resuelto.', 409);
  }
  return { desde: new Date(a.desde), hasta: new Date(a.hasta) };
}

/**
 * Filtro de `Cliente` con el que se materializa, según el tipo de audiencia (HU-MARK-07). Los dos
 * caminos llevan las exclusiones incondicionales: opt-out y bloqueados.
 */
async function construirFiltroAudiencia(
  tenantId: TenantId,
  c: LeanCampaign,
): Promise<FilterQuery<IClienteDocument>> {
  const audiencia = audienciaDe(c);
  if (audiencia.tipo === 'mensajes_recientes') {
    return construirFiltroMensajesRecientes(tenantId, rangoCongelado(audiencia));
  }
  return construirFiltroSegmento(tenantId, c.filtros);
}

/**
 * Materializa el segmento como destinatarios. Devuelve cuántos quedaron.
 *
 * Va por lotes con un cursor y no con un `find()` completo en memoria: un tenant con 100 000
 * contactos no cabe en un array. `ordered: false` para que un duplicado (índice único
 * `{tenantId, campaignId, clienteId}`) se ignore en vez de tumbar el lote entero.
 */
async function materializarDestinatarios(
  tenantId: TenantId,
  campaignId: Types.ObjectId,
  filtro: FilterQuery<IClienteDocument>,
): Promise<number> {
  const cursor = findScoped(Cliente, tenantId, filtro)
    .select('telefono')
    .lean<Pick<ICliente, 'telefono'> & { _id: Types.ObjectId }>()
    .cursor();

  let pendientes: Record<string, unknown>[] = [];
  let total = 0;
  // Un mensaje por teléfono: dos fichas con el mismo número (p. ej. un contacto duplicado al
  // importar) recibirían la campaña dos veces. Es la misma regla con la que la vista previa cuenta
  // los «válidos», así que lo que se promete en el wizard es lo que sale.
  const telefonosVistos = new Set<string>();

  const volcar = async (): Promise<void> => {
    if (pendientes.length === 0) return;
    await CampaignRecipient.insertMany(pendientes, { ordered: false });
    pendientes = [];
  };

  for await (const contacto of cursor) {
    if (telefonosVistos.has(contacto.telefono)) continue;
    telefonosVistos.add(contacto.telefono);
    pendientes.push({
      // `insertMany` no pasa por `createScoped`, así que el tenant se inyecta aquí de forma
      // explícita — y siempre el del argumento, nunca uno que venga del contacto.
      tenantId: new Types.ObjectId(tenantId.toString()),
      campaignId,
      clienteId: contacto._id,
      telefono: contacto.telefono,
      estado: 'pendiente',
    });
    total += 1;
    if (pendientes.length >= LOTE_MATERIALIZACION) await volcar();
  }
  await volcar();

  return total;
}

export async function launchCampaign(
  tenantId: TenantId,
  actorId: string,
  campaignId: string,
): Promise<ICampaignResponse> {
  const campana = await getCampaignOrFail(tenantId, campaignId);

  // Idempotencia (criterio 12): relanzar algo ya en marcha devuelve lo que hay, sin duplicar
  // destinatarios ni volver a consumir cuota.
  if (campana.estado === 'en_curso' || campana.estado === 'completada') {
    return responder(tenantId, campana);
  }
  if (campana.estado === 'cancelada') {
    throw new AppError('Una campaña cancelada no se puede relanzar.', 409);
  }

  await assertWithinQuota(tenantId, 'campanasMes');

  // Revalida la plantilla en el momento del envío: pudo pasar a PAUSED entre el alta y el
  // lanzamiento. Con imagen (HU-MARK-03) comprueba además que la plantilla sigue siendo de `IMAGE`.
  await assertContenidoCompatible(
    tenantId,
    campana.templateId.toString(),
    campana.parametros,
    !!campana.contenido?.imagen,
  );

  const presupuesto = await resolverPresupuesto(tenantId);
  assertPuedeLanzar(presupuesto);

  // La imagen se sube a Meta ANTES de materializar a nadie (HU-MARK-03, criterio 6): si Meta no la
  // acepta, la campaña falla sin haber creado destinatarios que luego habría que dar por omitidos.
  await prepararImagenCabecera(tenantId, campana);

  const destinatarios = await materializarDestinatarios(
    tenantId,
    campana._id,
    await construirFiltroAudiencia(tenantId, campana),
  );

  if (destinatarios === 0) {
    throw new AppError('El segmento no incluye a ningún contacto.', 422);
  }

  const actualizada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id },
    {
      $set: {
        estado: 'en_curso',
        iniciadaAt: new Date(),
        programadaPara: null,
        'totales.destinatarios': destinatarios,
        presupuesto: {
          tier: presupuesto.tier,
          calidad: presupuesto.calidad,
          limiteDiario: presupuesto.limiteDiario,
          intervaloMs: presupuesto.intervaloMs,
        },
      },
    },
    { new: true },
  ).lean<LeanCampaign>();

  if (!actualizada) throw new AppError('Campaña no encontrada.', 404);

  await incrementUsage(tenantId, 'campanasMes');
  await encolarLote(tenantId.toString(), campana._id.toString(), 0);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.launch',
    entidad: 'campaign',
    entidadId: campana._id.toString(),
    antes: { estado: campana.estado },
    despues: { estado: 'en_curso', destinatarios },
  });

  return responder(tenantId, actualizada);
}

// ─── Envío con etiqueta (HU-MARK-07) ────────────────────────────────────────────

/**
 * Lanza la campaña y fija la etiqueta que recibirá cada destinatario enviado con éxito.
 *
 * Todo lo que es "lanzar" —cuota, plantilla `APPROVED`, presupuesto del número, idempotencia— es
 * `launchCampaign` tal cual: aquí solo se resuelve la etiqueta antes. Si el lanzamiento falla, una
 * etiqueta recién creada se conserva vacía; reintentar con el mismo nombre la reutiliza.
 */
/**
 * La etiqueta elegida al enviar o programar (HU-MARK-07): una existente por `tagId`, o una por
 * nombre que se crea con `origen: 'campana'` (o se reutiliza si ya hay una que se llama igual).
 */
async function resolverEtiquetaEnvio(
  tenantId: TenantId,
  campaignId: string,
  etiqueta: EtiquetaEnvioDTO,
): Promise<Types.ObjectId> {
  if ('tagId' in etiqueta) {
    // De otro tenant o inexistente: 404 sin escribir nada (criterio 13).
    const tag = await findTagById(tenantId, etiqueta.tagId);
    if (!tag) throw new AppError('Etiqueta no encontrada.', 404);
    return new Types.ObjectId(tag.id);
  }
  const tag = await findOrCreateTagPorNombre(tenantId, etiqueta.nombre, 'campana', campaignId);
  return new Types.ObjectId(tag.id);
}

export async function sendCampaign(
  tenantId: TenantId,
  actorId: string,
  campaignId: string,
  dto: SendCampaignDTO,
): Promise<ICampaignResponse> {
  const campana = await getCampaignOrFail(tenantId, campaignId);

  // Ya en marcha: lo mismo que `launchCampaign`, sin tocar la etiqueta que se eligió entonces.
  if (campana.estado === 'en_curso' || campana.estado === 'completada') {
    return responder(tenantId, campana);
  }

  const tagId = dto.etiqueta
    ? await resolverEtiquetaEnvio(tenantId, campana._id.toString(), dto.etiqueta)
    : (campana.tagId ?? null);

  if (tagId && String(tagId) !== String(campana.tagId ?? '')) {
    await findOneAndUpdateScoped(Campaign, tenantId, { _id: campana._id }, { $set: { tagId } });
  }

  const enviada = await launchCampaign(tenantId, actorId, campaignId);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.send',
    entidad: 'campaign',
    entidadId: campana._id.toString(),
    antes: { estado: campana.estado },
    despues: { estado: enviada.estado, tagId: tagId ? tagId.toString() : null },
  });

  return enviada;
}

// ─── Programación con imagen (HU-MARK-03) ───────────────────────────────────────

/** `jobId` del arranque exacto. Incluye la hora: reprogramar crea un job nuevo, no choca con el viejo. */
export function campaignStartJobId(campaignId: string, programadaParaMs: number): string {
  return `campaign-start-${campaignId}-${programadaParaMs}`;
}

/** Encola el arranque exacto a `programadaPara`. El barrido de 60 s sigue de red de seguridad. */
export async function encolarArranque(
  tenantId: string,
  campaignId: string,
  programadaPara: Date,
): Promise<void> {
  const programadaParaMs = programadaPara.getTime();
  const data: CampaignStartJobData = { tenantId, campaignId, programadaParaMs };
  await campaignQueue.add(CAMPAIGN_SCHEDULED_START_JOB, data, {
    jobId: campaignStartJobId(campaignId, programadaParaMs),
    delay: Math.max(programadaParaMs - Date.now(), 0),
    removeOnComplete: 1000,
    removeOnFail: 5000,
  });
}

function esMimeImagenCampana(mime: string): mime is MimeImagenCampana {
  return (MIMES_IMAGEN_CAMPANA as readonly string[]).includes(mime);
}

/** Tipo de la imagen. El tamaño ya lo cortó multer con 413 (`subirImagenCampana`). */
function assertImagenValida(imagen: IImagenSubida): MimeImagenCampana {
  const mime = imagen.mimeType.toLowerCase();
  if (!esMimeImagenCampana(mime)) {
    throw new AppError('La imagen debe ser JPG o PNG.', 400, { mimeType: imagen.mimeType });
  }
  return mime;
}

/** Guarda la imagen en nuestro almacenamiento, bajo el prefijo del tenant (criterio 10). */
async function guardarImagen(
  tenantId: TenantId,
  campaignId: string,
  imagen: IImagenSubida,
  mimeType: MimeImagenCampana,
): Promise<IImagenCampana> {
  const guardado = await getMediaStorage().guardar({
    key: construirCampaignMediaKey(tenantId.toString(), campaignId, mimeType),
    contenido: imagen.buffer,
    mimeType,
    nombreArchivo: imagen.nombreArchivo,
  });
  return {
    mediaKey: guardado.key,
    mimeType,
    tamanoBytes: guardado.tamanoBytes,
    metaMediaId: null,
    subidaMetaAt: null,
  };
}

/** Borrado best-effort: un objeto huérfano es preferible a tapar el error real con otro. */
function eliminarImagenSilenciosa(mediaKey: string): void {
  void Promise.resolve()
    .then(() => getMediaStorage().eliminar(mediaKey))
    .catch((err: unknown) => {
      logger.warn('No se pudo eliminar la imagen de campaña', { mediaKey, error: String(err) });
    });
}

/**
 * Deja lista la imagen de cabecera para enviar y devuelve su `metaMediaId`, o `undefined` si la
 * campaña se envía sin imagen.
 *
 * Regla de resolución (HT-WA-04): imagen de reemplazo de la campaña si existe; si no, la imagen por
 * defecto de la plantilla. El id se cachea en el documento dueño de la imagen —la campaña o la
 * plantilla—, así que la subida a Meta ocurre una vez y los lotes la reutilizan.
 */
export async function prepararImagenCabecera(
  tenantId: TenantId,
  campana: LeanCampaign,
): Promise<{ metaMediaId: string } | undefined> {
  const imagen = campana.contenido?.imagen;
  if (!imagen) {
    const porDefecto = await prepararImagenPorDefecto(tenantId, campana.templateId.toString());
    return porDefecto ? { metaMediaId: porDefecto.metaMediaId } : undefined;
  }

  const metaMediaId = await asegurarMetaMediaId(tenantId, imagen, {
    nombreArchivo: `campana-${campana._id.toString()}.${extensionImagen(imagen.mimeType)}`,
    mensajeError: 'No se pudo subir la imagen de la campaña a WhatsApp.',
    persistir: async (id, at) => {
      await findOneAndUpdateScoped(
        Campaign,
        tenantId,
        { _id: campana._id },
        { $set: { 'contenido.imagen.metaMediaId': id, 'contenido.imagen.subidaMetaAt': at } },
      );
    },
  });
  return { metaMediaId };
}

/**
 * Primer paso de la imagen de reemplazo (HT-WA-04, criterio 10): valida (JPG/PNG ≤ 5 MB), la guarda
 * bajo el prefijo del tenant y devuelve el `uploadId`. No pasa por Meta: la imagen de un envío no
 * se revisa, solo la muestra de la plantilla.
 */
export async function subirImagenReemplazo(
  tenantId: TenantId,
  archivo: IImagenSubida | undefined,
): Promise<IUploadResponse> {
  const imagen = exigirImagen(archivo);
  const mimeType = validarImagenCabecera(imagen);
  return toUploadResponse(await registrarSubida(tenantId, imagen, mimeType, 'cabecera-reemplazo'));
}

/**
 * Programa una campaña con fecha/hora, contenido e imagen (HU-MARK-03, criterios 1, 2, 4).
 *
 * **No consume `campanasMes`**: la cuota se cobra al arrancar, que es cuando la campaña gasta.
 * Programar diez campañas para el mes que viene no debe bloquear este.
 */
export async function scheduleCampaign(
  tenantId: TenantId,
  actorId: string,
  dto: ScheduleCampaignDTO,
  imagen: IImagenSubida | undefined,
): Promise<ICampaignResponse> {
  const mimeType = imagen ? assertImagenValida(imagen) : null;

  // Contenido ↔ plantilla ANTES de guardar nada: ni objeto en el bucket ni documento en Mongo.
  await assertContenidoCompatible(tenantId, dto.templateId, dto.parametros, !!imagen);
  const parametrosDinamicos = dto.parametrosDinamicos ?? [];
  assertParametrosDinamicos(dto.parametros, parametrosDinamicos);
  await assertProgramacionEnFranja(tenantId, new Date(dto.programadaPara));

  // El id se genera aquí porque la clave de la imagen lo necesita antes de crear el documento.
  const campaignId = new Types.ObjectId();
  const imagenGuardada =
    imagen && mimeType
      ? await guardarImagen(tenantId, campaignId.toString(), imagen, mimeType)
      : null;

  const programadaPara = new Date(dto.programadaPara);

  let campana: LeanCampaign;
  try {
    const creada = await createScoped(Campaign, tenantId, {
      _id: campaignId,
      nombre: dto.nombre,
      filtros: dto.filtros,
      templateId: new Types.ObjectId(dto.templateId),
      parametros: dto.parametros,
      parametrosDinamicos,
      contenido: { imagen: imagenGuardada },
      estado: 'programada',
      programadaPara,
      creadaPor: new Types.ObjectId(actorId),
    });
    campana = creada.toObject() as LeanCampaign;
  } catch (err) {
    if (imagenGuardada) eliminarImagenSilenciosa(imagenGuardada.mediaKey);
    throw err;
  }

  await encolarArranque(tenantId.toString(), campaignId.toString(), programadaPara);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.schedule',
    entidad: 'campaign',
    entidadId: campaignId.toString(),
    antes: {},
    despues: {
      nombre: campana.nombre,
      estado: 'programada',
      programadaPara: programadaPara.toISOString(),
      conImagen: !!imagenGuardada,
    },
  });

  return responder(tenantId, campana);
}

/**
 * Cambia la hora o el contenido de una campaña que aún espera (HU-MARK-03, criterio 5).
 *
 * El job de la hora anterior no se busca ni se borra: al dispararse verá que `programadaPara` ya no
 * coincide y saldrá sin hacer nada (`processScheduledStart`). Es más simple y no depende de que el
 * job siga alcanzable en Redis.
 */
export async function rescheduleCampaign(
  tenantId: TenantId,
  actorId: string,
  campaignId: string,
  dto: RescheduleCampaignDTO,
  imagen: IImagenSubida | undefined,
): Promise<ICampaignResponse> {
  const campana = await getCampaignOrFail(tenantId, campaignId);
  if (campana.estado !== 'programada') {
    throw new AppError('Solo se puede reprogramar una campaña programada.', 409, {
      estado: campana.estado,
    });
  }
  if (imagen && dto.quitarImagen) {
    throw new AppError('Elige una cosa: cambiar la imagen o quitarla.', 400);
  }

  const mimeType = imagen ? assertImagenValida(imagen) : null;
  const imagenActual = campana.contenido?.imagen ?? null;
  const llevaraImagen = imagen ? true : dto.quitarImagen ? false : !!imagenActual;

  const templateId = dto.templateId ?? campana.templateId.toString();
  const parametros = dto.parametros ?? campana.parametros;
  await assertContenidoCompatible(tenantId, templateId, parametros, llevaraImagen);
  assertParametrosDinamicos(
    parametros,
    dto.parametrosDinamicos ?? campana.parametrosDinamicos ?? [],
  );

  if (dto.programadaPara) await assertProgramacionEnFranja(tenantId, new Date(dto.programadaPara));

  const nuevaImagen =
    imagen && mimeType ? await guardarImagen(tenantId, campaignId, imagen, mimeType) : null;

  const set: Record<string, unknown> = {};
  if (dto.nombre !== undefined) set['nombre'] = dto.nombre;
  if (dto.filtros !== undefined) set['filtros'] = dto.filtros;
  if (dto.templateId !== undefined) set['templateId'] = new Types.ObjectId(dto.templateId);
  if (dto.parametros !== undefined) set['parametros'] = dto.parametros;
  if (dto.parametrosDinamicos !== undefined) set['parametrosDinamicos'] = dto.parametrosDinamicos;
  if (nuevaImagen) set['contenido.imagen'] = nuevaImagen;
  else if (dto.quitarImagen) set['contenido.imagen'] = null;
  const nuevaHora = dto.programadaPara ? new Date(dto.programadaPara) : null;
  if (nuevaHora) set['programadaPara'] = nuevaHora;

  // Update condicional: si entre la lectura y aquí la campaña arrancó, no se toca.
  const actualizada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id, estado: 'programada' },
    { $set: set },
    { new: true },
  ).lean<LeanCampaign | null>();

  if (!actualizada) {
    if (nuevaImagen) eliminarImagenSilenciosa(nuevaImagen.mediaKey);
    throw new AppError('La campaña ya arrancó y no se puede reprogramar.', 409);
  }

  // La imagen anterior se borra DESPUÉS de persistir la nueva: si algo falla antes, la campaña
  // sigue apuntando a un objeto que existe.
  if (imagenActual && (nuevaImagen || dto.quitarImagen)) {
    eliminarImagenSilenciosa(imagenActual.mediaKey);
  }

  if (nuevaHora && actualizada.programadaPara) {
    await encolarArranque(tenantId.toString(), campaignId, actualizada.programadaPara);
  }

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.reschedule',
    entidad: 'campaign',
    entidadId: campaignId,
    antes: { programadaPara: campana.programadaPara?.toISOString() ?? null },
    despues: {
      programadaPara: actualizada.programadaPara?.toISOString() ?? null,
      cambios: Object.keys(set),
    },
  });

  return responder(tenantId, actualizada);
}

/**
 * Imagen de una campaña **dentro del tenant**, para servirla por la ruta firmada. Otro tenant o una
 * campaña sin imagen dan el mismo 404: la diferencia sería un oráculo de ids.
 */
export async function resolverImagenCampana(
  tenantId: TenantId,
  campaignId: string,
): Promise<IImagenCampana> {
  const campana = await findByIdScoped(Campaign, tenantId, campaignId).lean<LeanCampaign | null>();
  const imagen = campana?.contenido?.imagen;
  if (!imagen) throw new AppError('Imagen no encontrada.', 404);
  return imagen;
}

// ─── Transiciones ───────────────────────────────────────────────────────────────

export async function pauseCampaign(
  tenantId: TenantId,
  actorId: string,
  campaignId: string,
): Promise<ICampaignResponse> {
  const campana = await getCampaignOrFail(tenantId, campaignId);
  if (campana.estado === 'pausada') return responder(tenantId, campana);
  if (campana.estado !== 'en_curso') {
    throw new AppError('Solo se puede pausar una campaña en curso.', 409, { estado: campana.estado });
  }

  const actualizada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id },
    { $set: { estado: 'pausada' } },
    { new: true },
  ).lean<LeanCampaign>();
  if (!actualizada) throw new AppError('Campaña no encontrada.', 404);

  // No se cancelan los jobs encolados: el propio procesador comprueba el estado al arrancar y sale
  // sin enviar. Es más simple y no depende de poder alcanzar un job ya en vuelo.
  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.pause',
    entidad: 'campaign',
    entidadId: campana._id.toString(),
    antes: { estado: campana.estado },
    despues: { estado: 'pausada' },
  });

  return responder(tenantId, actualizada);
}

export async function resumeCampaign(
  tenantId: TenantId,
  actorId: string,
  campaignId: string,
): Promise<ICampaignResponse> {
  const campana = await getCampaignOrFail(tenantId, campaignId);
  if (campana.estado === 'en_curso') return responder(tenantId, campana);
  if (campana.estado !== 'pausada') {
    throw new AppError('Solo se puede reanudar una campaña pausada.', 409, { estado: campana.estado });
  }

  const presupuesto = await resolverPresupuesto(tenantId);
  assertPuedeLanzar(presupuesto);

  const actualizada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id },
    { $set: { estado: 'en_curso', motivo: null } },
    { new: true },
  ).lean<LeanCampaign>();
  if (!actualizada) throw new AppError('Campaña no encontrada.', 404);

  // Lote nuevo, para que el `jobId` no choque con el del lote en el que se pausó.
  const lote = Math.floor(Date.now() / 1000);
  await encolarLote(tenantId.toString(), campana._id.toString(), lote);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.resume',
    entidad: 'campaign',
    entidadId: campana._id.toString(),
    antes: { estado: 'pausada' },
    despues: { estado: 'en_curso' },
  });

  return responder(tenantId, actualizada);
}

export async function cancelCampaign(
  tenantId: TenantId,
  actorId: string,
  campaignId: string,
): Promise<ICampaignResponse> {
  const campana = await getCampaignOrFail(tenantId, campaignId);
  if (campana.estado === 'cancelada') return responder(tenantId, campana);
  if (campana.estado === 'completada') {
    throw new AppError('La campaña ya terminó.', 409, { estado: campana.estado });
  }

  // Los pendientes quedan `omitido`, no `fallido`: a esa gente no se le llegó a escribir, y un
  // `fallido` sugeriría un problema del número que no existe.
  const { modifiedCount } = await updateManyScoped(
    CampaignRecipient,
    tenantId,
    { campaignId: campana._id, estado: 'pendiente' },
    { $set: { estado: 'omitido' } },
  );

  const actualizada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id },
    {
      $set: {
        estado: 'cancelada',
        finalizadaAt: new Date(),
        motivo: 'Cancelada manualmente.',
        'totales.omitidos': modifiedCount,
      },
    },
    { new: true },
  ).lean<LeanCampaign>();
  if (!actualizada) throw new AppError('Campaña no encontrada.', 404);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'campaign.cancel',
    entidad: 'campaign',
    entidadId: campana._id.toString(),
    antes: { estado: campana.estado },
    despues: { estado: 'cancelada', omitidos: modifiedCount },
  });

  return responder(tenantId, actualizada);
}

// ─── Lecturas ───────────────────────────────────────────────────────────────────

export async function listCampaigns(
  tenantId: TenantId,
  query: { page: number; limit: number; estado?: string },
): Promise<IPaged<ICampaignResponse>> {
  const filtro: Record<string, unknown> = {};
  if (query.estado) filtro['estado'] = query.estado;

  const [campanas, total] = await Promise.all([
    findScoped(Campaign, tenantId, filtro)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean<LeanCampaign[]>(),
    countScoped(Campaign, tenantId, filtro),
  ]);

  // Etiquetas en lote: una consulta por página, nunca N+1.
  const etiquetas = await findTagsByIds(
    tenantId,
    campanas.flatMap((c) => (c.tagId ? [c.tagId.toString()] : [])),
  );

  return {
    data: campanas.map((c) =>
      toCampaignResponse(c, c.tagId ? (etiquetas.get(c.tagId.toString()) ?? null) : null),
    ),
    page: query.page,
    limit: query.limit,
    total,
  };
}

/** Desglose vivo por estado. Los cinco estados salen SIEMPRE, con 0 si no hay ninguno. */
async function desgloseDestinatarios(
  tenantId: TenantId,
  campaignId: Types.ObjectId,
): Promise<Record<EstadoDestinatario, number>> {
  const filas = await aggregateScoped<{ _id: EstadoDestinatario; total: number }>(
    CampaignRecipient,
    tenantId,
    [{ $match: { campaignId } }, { $group: { _id: '$estado', total: { $sum: 1 } } }],
  );

  const base = Object.fromEntries(ESTADOS_DESTINATARIO.map((e) => [e, 0])) as Record<
    EstadoDestinatario,
    number
  >;
  for (const fila of filas) base[fila._id] = fila.total;
  return base;
}

export async function getCampaign(
  tenantId: TenantId,
  campaignId: string,
): Promise<ICampaignDetalleResponse> {
  const campana = await getCampaignOrFail(tenantId, campaignId);

  const [plantilla, desglose] = await Promise.all([
    findByIdScoped(WhatsAppTemplate, tenantId, campana.templateId.toString())
      .lean<LeanWhatsAppTemplate | null>(),
    desgloseDestinatarios(tenantId, campana._id),
  ]);

  return {
    ...(await responder(tenantId, campana)),
    // `null` si la plantilla se borró del catálogo: la campaña histórica sigue siendo legible.
    plantilla: plantilla
      ? {
          id: plantilla._id.toString(),
          name: plantilla.name,
          language: plantilla.language,
          cuerpo: plantilla.components.find((c) => c.type === 'BODY')?.text ?? null,
        }
      : null,
    desglose,
  };
}

export async function listRecipients(
  tenantId: TenantId,
  campaignId: string,
  query: { page: number; limit: number; estado?: string },
): Promise<IPaged<ICampaignRecipientResponse>> {
  // Resuelve primero la campaña: así un id de otro tenant da 404 y no una página vacía.
  const campana = await getCampaignOrFail(tenantId, campaignId);

  const filtro: Record<string, unknown> = { campaignId: campana._id };
  if (query.estado) filtro['estado'] = query.estado;

  const [destinatarios, total] = await Promise.all([
    findScoped(CampaignRecipient, tenantId, filtro)
      .sort({ enviadoAt: -1, _id: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean<LeanCampaignRecipient[]>(),
    countScoped(CampaignRecipient, tenantId, filtro),
  ]);

  return {
    data: destinatarios.map(toRecipientResponse),
    page: query.page,
    limit: query.limit,
    total,
  };
}

// ─── Puente con la bandeja (HU-MARK-05) ──────────────────────────────────────────

/**
 * Nombres de las campañas que mandaron estos mensajes, en una sola consulta. Lo usan el hilo y
 * los eventos de tiempo real para poder decir "Campaña «X»" sin una lectura por burbuja. Una
 * campaña que ya no existe simplemente no aparece en el mapa.
 */
export async function getNombresCampanas(
  tenantId: TenantId,
  campaignIds: ReadonlyArray<Types.ObjectId | string>,
): Promise<Map<string, string>> {
  const unicos = [...new Set(campaignIds.map(String))];
  if (unicos.length === 0) return new Map();

  const campanas = await findScoped(Campaign, tenantId, {
    _id: { $in: unicos.map((id) => new Types.ObjectId(id)) },
  })
    .select('nombre')
    .lean<Array<{ _id: Types.ObjectId; nombre: string }>>();

  return new Map(campanas.map((c) => [String(c._id), c.nombre]));
}

// ─── Puente con el webhook de entrega ───────────────────────────────────────────

/**
 * Propaga el `status` del webhook al destinatario de campaña (criterio 10 de MARK-01).
 *
 * Lo llama `updateDeliveryStatus` (`message.service.ts`), que es el único camino por el que entran
 * los `statuses` de Meta. Si el `metaMessageId` no pertenece a ninguna campaña, es un no-op: la
 * inmensa mayoría de los mensajes del sistema no lo son.
 *
 * Desde HU-MARK-04 `delivered` deja su marca de tiempo y `read` deja de ignorarse: es la
 * "apertura" de las métricas. Las dos escrituras viven en `campaign.metrics.service.ts`.
 *
 * El `tenantId` entra por argumento y filtra la búsqueda: resolver un `metaMessageId` sin tenant es
 * exactamente la fuga que cerró HT-WA-01-V2.
 */
export async function applyDeliveryStatusToRecipient(
  tenantId: TenantId,
  metaMessageId: string,
  status: MessageStatus,
): Promise<void> {
  const ahora = new Date();

  if (status === 'delivered') {
    await marcarEntregado(tenantId, { metaMessageId }, ahora);
    return;
  }

  if (status === 'read') {
    await registrarLectura(tenantId, metaMessageId, ahora);
    return;
  }

  if (status !== 'failed') return;

  const actualizado = await findOneAndUpdateScoped(
    CampaignRecipient,
    tenantId,
    // Solo desde `enviado`: un `failed` que llegue tarde no pisa un `omitido` de una campaña
    // cancelada.
    { metaMessageId, estado: 'enviado' },
    { $set: { estado: 'fallido' } },
    { new: true },
  ).lean<LeanCampaignRecipient | null>();

  if (!actualizado) return;

  const campana = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: actualizado.campaignId },
    { $inc: { 'totales.fallidos': 1 } },
  ).lean<LeanCampaign | null>();

  // HU-MARK-07: la etiqueta es de quien recibió el mensaje. Si Meta lo da por fallido después de
  // aceptarlo, se retira — pero solo si la puso ESTE envío: a quien ya la tenía no se le quita.
  if (campana?.tagId && actualizado.etiquetaAgregada === true) {
    await findOneAndUpdateScoped(
      Cliente,
      tenantId,
      { _id: actualizado.clienteId },
      { $pull: { tagIds: campana.tagId } },
    );
    await findOneAndUpdateScoped(
      CampaignRecipient,
      tenantId,
      { _id: actualizado._id },
      { $set: { etiquetaAgregada: false } },
    );
  }
}

/**
 * Pone la etiqueta de la campaña a un destinatario recién enviado (HU-MARK-07, criterio 8). Lo llama
 * el worker justo después de marcarlo `enviado`, así "tiene la etiqueta" y "se le envió" coinciden.
 *
 * El filtro `tagIds: { $ne }` hace dos cosas a la vez: el `$addToSet` no puede duplicar, y saber si
 * el documento cambió dice si la etiqueta la puso este envío o el contacto ya la tenía.
 */
export async function etiquetarDestinatario(
  tenantId: TenantId,
  tagId: Types.ObjectId,
  destinatario: Pick<LeanCampaignRecipient, '_id' | 'clienteId'>,
): Promise<void> {
  const agregado = await findOneAndUpdateScoped(
    Cliente,
    tenantId,
    { _id: destinatario.clienteId, tagIds: { $ne: tagId } },
    { $addToSet: { tagIds: tagId } },
  )
    .select({ _id: 1 })
    .lean();
  await findOneAndUpdateScoped(
    CampaignRecipient,
    tenantId,
    { _id: destinatario._id },
    { $set: { etiquetaAgregada: agregado !== null } },
  );
}
