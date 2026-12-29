import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import {
  findByIdScoped,
  findOneAndUpdateScoped,
  findScoped,
} from '../repositories/base.repository.js';
import { publishRealtime } from '../realtime/realtime.publisher.js';
import { Campaign } from '../features/campaign/campaign.model.js';
import { CampaignRecipient } from '../features/campaign/campaign-recipient.model.js';
import {
  encolarLote,
  etiquetarDestinatario,
  launchCampaign,
  prepararImagenCabecera,
  resolverPresupuesto,
} from '../features/campaign/campaign.service.js';
import { sendOutbound } from '../features/message/message.service.js';
import {
  aperturaDeError,
  consultarVentana,
  esVentanaCerrada,
  registrarRetencion,
} from '../features/send-window/send-window.service.js';
import { notificarSaliente } from '../features/conversation/conversation.service.js';
import type { IMessageSource } from '../features/conversation/conversation.mapper.js';
import { Cliente } from '../features/cliente/cliente.model.js';
import {
  resolverParametros,
  type IContactoParametros,
} from '../features/campaign/campaign.parametros.js';
import { isInvalidCredentialError } from '../integrations/meta/meta-connection.client.js';
import { isTenantEnabledForJob } from './tenant-gate.js';
import {
  CAMPAIGN_NOT_SENT_INACTIVE_PLAN,
  CAMPAIGN_PAUSED_INACTIVE_PLAN,
  CAMPAIGN_PAUSED_INVALID_CREDENTIAL,
} from '../features/campaign/campaign.types.js';
import type {
  CampaignJobData,
  CampaignStartJobData,
  LeanCampaign,
  LeanCampaignRecipient,
} from '../features/campaign/campaign.types.js';

/** Cuánto esperar antes de volver a mirar si el cupo de 24 h liberó capacidad. */
const REINTENTO_SIN_CUPO_MS = 15 * 60_000;

function dormir(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Mensaje de error legible para la fila del destinatario. Nunca vuelca el stack en la UI. */
function motivoDeError(err: unknown): string {
  const mensaje = (err as { message?: string })?.message;
  return (mensaje ?? 'Error desconocido al enviar.').slice(0, 300);
}

async function emitirProgreso(tenantId: string, campana: LeanCampaign): Promise<void> {
  await publishRealtime({
    type: 'campaign:progress',
    tenantId,
    campaignId: campana._id.toString(),
    estado: campana.estado,
    totales: campana.totales,
    retenidaHasta: campana.retenidaHasta ? campana.retenidaHasta.toISOString() : null,
  });
}

/** Why this contact must not receive a campaign now, or `null` when nothing prevents it. */
async function findExclusionReason(tenantId: string, clienteId: string): Promise<string | null> {
  const contact = await findByIdScoped(Cliente, tenantId, clienteId)
    .select('marketingOptOut bloqueado')
    .lean<{ marketingOptOut?: boolean; bloqueado?: boolean } | null>();
  if (contact?.marketingOptOut) return 'El contacto pidió no recibir campañas.';
  if (contact?.bloqueado) return 'El contacto está bloqueado o inactivo.';
  return null;
}

/** Paused, not failed: after reconnecting WhatsApp the pending recipients can still receive it. */
async function pauseForInvalidCredential(
  tenantId: string,
  campaignId: Types.ObjectId,
): Promise<void> {
  const paused = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campaignId, estado: 'en_curso' },
    { $set: { estado: 'pausada', motivo: CAMPAIGN_PAUSED_INVALID_CREDENTIAL } },
    { new: true },
  ).lean<LeanCampaign | null>();
  if (paused) await emitirProgreso(tenantId, paused);
}

/** Sin apertura en el horizonte de la política: se reevalúa en una hora por si el admin la cambia. */
const REEVALUAR_VENTANA_MS = 60 * 60_000;

/**
 * Retiene la campaña hasta la siguiente apertura de la ventana horaria (HU-CONF-01): re-encola el
 * siguiente lote con `delay`, marca `retenidaHasta` y lo emite. La campaña sigue `en_curso` y nadie
 * queda `fallido`. La auditoría se escribe solo en la TRANSICIÓN a retenida: un lote que se
 * re-evalúa y sigue cerrado no vuelve a auditar.
 */
async function retenerPorVentana(
  tenantId: string,
  campana: LeanCampaign,
  lote: number,
  siguienteApertura: Date | null,
): Promise<void> {
  const campaignId = campana._id.toString();
  const ahora = Date.now();
  const delay = siguienteApertura ? Math.max(siguienteApertura.getTime() - ahora, 0) : REEVALUAR_VENTANA_MS;
  const retenidaHasta = new Date(ahora + delay);

  await encolarLote(tenantId, campaignId, lote + 1, delay);
  const actualizada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id },
    { $set: { retenidaHasta } },
    { new: true },
  ).lean<LeanCampaign | null>();
  if (actualizada) await emitirProgreso(tenantId, actualizada);

  if (!campana.retenidaHasta) {
    await registrarRetencion(tenantId, {
      categoria: 'campana',
      accion: 'retenido',
      siguienteApertura,
      campaignId,
    });
  }
}

/**
 * Cierra la campaña. `fallida` solo en el caso degenerado: se acabaron los destinatarios y no se
 * llegó a enviar ni uno — eso no es "terminó", es que no funcionó.
 */
async function finalizar(tenantId: string, campana: LeanCampaign): Promise<void> {
  const huboEnvios = campana.totales.enviados > 0;
  const cerrada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id },
    {
      $set: {
        estado: huboEnvios ? 'completada' : 'fallida',
        finalizadaAt: new Date(),
        motivo: huboEnvios ? null : 'Ningún destinatario pudo recibir el mensaje.',
      },
    },
    { new: true },
  ).lean<LeanCampaign | null>();

  if (cerrada) await emitirProgreso(tenantId, cerrada);
}

/**
 * Procesa un lote de una campaña (HU-MARK-01).
 *
 * Se re-encola a sí mismo hasta agotar los destinatarios. Puro respecto a BullMQ —recibe datos, no
 * un `Job`— para poder probarlo sin Redis, igual que los otros cuatro procesadores del proyecto.
 *
 * Tres invariantes que sostienen el criterio 9 del spec:
 *
 * 1. **Nunca envía más de lo disponible.** El presupuesto se recalcula en CADA lote, no una vez al
 *    lanzar: entre lote y lote pueden haber salido recordatorios de HU-FLOW-02 por el mismo número.
 * 2. **Sin cupo no falla: espera.** La campaña sigue `en_curso` y el job vuelve más tarde. Agotar
 *    el cupo diario es el funcionamiento normal de una campaña grande, no un error.
 * 3. **Un destinatario que falla no tumba el lote.** Se marca `fallido` con su motivo y sigue.
 */
export async function processCampaignJob(data: CampaignJobData): Promise<void> {
  const { tenantId, campaignId, lote } = data;

  const campana = await findByIdScoped(Campaign, tenantId, campaignId).lean<LeanCampaign | null>();
  if (!campana) {
    logger.warn('Lote de campaña sin campaña', { campaignId, tenantId });
    return;
  }

  // Pausar/cancelar no mata los jobs en vuelo: se comprueba aquí. Es más simple que perseguir un
  // job ya encolado y no depende de poder alcanzarlo.
  if (campana.estado !== 'en_curso') {
    logger.info('Lote de campaña descartado: la campaña no está en curso', {
      campaignId,
      estado: campana.estado,
    });
    return;
  }

  // ADR 0025 §5: a tenant without a current plan sends nothing. Pause (not close) so whoever pays
  // decides whether to resume; the pending recipients stay `pendiente` and no next batch is queued.
  if (!(await isTenantEnabledForJob('campaign-broadcast', tenantId, { campaignId }))) {
    const pausada = await findOneAndUpdateScoped(
      Campaign,
      tenantId,
      { _id: campana._id, estado: 'en_curso' },
      { $set: { estado: 'pausada', motivo: CAMPAIGN_PAUSED_INACTIVE_PLAN } },
      { new: true },
    ).lean<LeanCampaign | null>();
    if (pausada) await emitirProgreso(tenantId, pausada);
    return;
  }

  // Ventana horaria (HU-CONF-01), antes del presupuesto: fuera de franja no se gasta nada.
  const ventana = await consultarVentana(tenantId, 'campana');
  if (!ventana.permitido) {
    await retenerPorVentana(tenantId, campana, lote, ventana.siguienteApertura);
    return;
  }
  if (campana.retenidaHasta) {
    // Pasó la ventana: se limpia la marca. El progreso del final del lote la emite ya en `null`.
    await findOneAndUpdateScoped(Campaign, tenantId, { _id: campana._id }, { $set: { retenidaHasta: null } });
  }

  const presupuesto = await resolverPresupuesto(tenantId);

  if (presupuesto.disponible <= 0) {
    logger.info('Campaña sin cupo disponible: se reintenta más tarde', {
      campaignId,
      tier: presupuesto.tier,
      calidad: presupuesto.calidad,
    });
    await encolarLote(tenantId, campaignId, lote + 1, REINTENTO_SIN_CUPO_MS);
    return;
  }

  const tamano = Math.min(env.CAMPAIGN_BATCH_SIZE, presupuesto.disponible);

  const destinatarios = await findScoped(CampaignRecipient, tenantId, {
    campaignId: new Types.ObjectId(campaignId),
    estado: 'pendiente',
  })
    .limit(tamano)
    .lean<LeanCampaignRecipient[]>();

  if (destinatarios.length === 0) {
    await finalizar(tenantId, campana);
    return;
  }

  // HU-MARK-03 — imagen de cabecera. No-op si ya hay un id vigente; se renueva si caducaría a
  // mitad del envío. Si Meta no la acepta, el error sube y BullMQ reintenta el lote: sin imagen no
  // se puede enviar la plantilla, así que tampoco tiene sentido marcar a nadie como fallido.
  const imagenCabecera = await prepararImagenCabecera(tenantId, campana);

  // HU-MARK-05 — variables de contacto. Una sola lectura para todo el lote, y solo si la campaña
  // las usa: las de parámetros fijos no pagan nada.
  const dinamicos = campana.parametrosDinamicos ?? [];
  const contactos = new Map<string, IContactoParametros>();
  if (dinamicos.length > 0) {
    const clientes = await findScoped(Cliente, tenantId, {
      _id: { $in: destinatarios.map((d) => d.clienteId) },
    })
      .select('nombre telefono')
      .lean<Array<{ _id: Types.ObjectId; nombre?: string | null; telefono: string }>>();
    for (const c of clientes) contactos.set(String(c._id), c);
  }

  // La imagen ya vive en nuestro almacenamiento: el mensaje del hilo apunta a ella (HU-MARK-05).
  const imagenGuardada = campana.contenido?.imagen;
  const mediaCabecera = imagenGuardada
    ? {
        mediaKey: imagenGuardada.mediaKey,
        mimeType: imagenGuardada.mimeType,
        tamanoBytes: imagenGuardada.tamanoBytes,
      }
    : undefined;

  let enviados = 0;
  let omitidos = 0;
  let fallidos = 0;
  /** La franja cerró a mitad del lote: `undefined` = no pasó; si no, la siguiente apertura. */
  let cierreAMitad: Date | null | undefined;
  let credentialInvalid = false;

  for (const [indice, destinatario] of destinatarios.entries()) {
    const clienteId = destinatario.clienteId.toString();
    const contacto = contactos.get(clienteId);
    try {
      // The audience was built when the campaign was launched, maybe days ago. Whoever opted out or
      // was blocked since then is skipped, so this is read right before each send.
      const exclusion = await findExclusionReason(tenantId, clienteId);
      if (exclusion) {
        await findOneAndUpdateScoped(
          CampaignRecipient,
          tenantId,
          { _id: destinatario._id },
          { $set: { estado: 'omitido', error: exclusion } },
        );
        omitidos += 1;
        continue;
      }

      const mensaje = await sendOutbound(
        tenantId,
        clienteId,
        {
          modo: 'plantilla',
          templateId: campana.templateId.toString(),
          parametros: contacto
            ? resolverParametros(campana.parametros, dinamicos, contacto)
            : campana.parametros,
          ...(imagenCabecera ? { imagenCabecera } : {}),
        },
        'bot',
        { categoria: 'campana', campaignId, ...(mediaCabecera ? { mediaCabecera } : {}) },
      );

      await findOneAndUpdateScoped(
        CampaignRecipient,
        tenantId,
        { _id: destinatario._id },
        {
          $set: {
            estado: 'enviado',
            metaMessageId: mensaje.metaMessageId ?? null,
            enviadoAt: new Date(),
            error: null,
          },
        },
      );
      enviados += 1;

      // HU-MARK-07 — etiqueta en el mismo paso que confirma el envío: nunca a un fallido, nunca a
      // un omitido. Como la notificación de abajo, fuera del criterio de éxito: el mensaje ya salió
      // y no puede volver a `fallido` porque etiquetar falle.
      if (campana.tagId) {
        try {
          await etiquetarDestinatario(tenantId, campana.tagId, destinatario);
        } catch (err) {
          logger.warn('No se pudo etiquetar a un destinatario de campaña', {
            campaignId,
            clienteId,
            error: String(err),
          });
        }
      }

      // Fuera del criterio de éxito a propósito: el mensaje YA salió. Si avisar a la bandeja
      // falla, el destinatario sigue `enviado` y el hilo lo mostrará en el próximo refetch.
      try {
        await notificarSaliente(tenantId, clienteId, mensaje as unknown as IMessageSource);
      } catch (err) {
        logger.warn('No se pudo notificar a la bandeja un envío de campaña', {
          campaignId,
          clienteId,
          error: String(err),
        });
      }
    } catch (err) {
      if (isInvalidCredentialError(err)) {
        // Nobody else in the batch can receive it either: stop here and leave them pending.
        credentialInvalid = true;
        break;
      }
      if (esVentanaCerrada(err)) {
        // La franja cerró a mitad del lote: no es un fallo del destinatario. Se corta el lote sin
        // marcarlo y se retiene la campaña; el destinatario sigue `pendiente` para el próximo.
        cierreAMitad = aperturaDeError(err);
        break;
      }
      // Deliberadamente por destinatario: un número dado de baja, un contacto borrado o un 470 de
      // Meta son casos de UNA fila. Propagar tumbaría el lote entero y BullMQ reintentaría envíos
      // ya hechos.
      await findOneAndUpdateScoped(
        CampaignRecipient,
        tenantId,
        { _id: destinatario._id },
        { $set: { estado: 'fallido', error: motivoDeError(err) } },
      );
      fallidos += 1;
      logger.warn('Destinatario de campaña fallido', {
        campaignId,
        destinatarioId: destinatario._id.toString(),
        error: String(err),
      });
    }

    // Cadencia. No se espera tras el último del lote: ahí ya se encola el siguiente con `delay`.
    if (indice < destinatarios.length - 1) await dormir(presupuesto.intervaloMs);
  }

  const actualizada = await findOneAndUpdateScoped(
    Campaign,
    tenantId,
    { _id: campana._id },
    {
      $inc: {
        'totales.enviados': enviados,
        'totales.fallidos': fallidos,
        'totales.omitidos': omitidos,
      },
    },
    { new: true },
  ).lean<LeanCampaign | null>();

  if (credentialInvalid) {
    await pauseForInvalidCredential(tenantId, campana._id);
    return;
  }

  if (cierreAMitad !== undefined) {
    await retenerPorVentana(tenantId, actualizada ?? campana, lote, cierreAMitad);
    return;
  }

  if (actualizada) await emitirProgreso(tenantId, actualizada);

  await encolarLote(tenantId, campaignId, lote + 1, presupuesto.intervaloMs);
}

/**
 * Arranca una campaña `programada` en nombre de quien la creó. Si no puede arrancar (cuota agotada,
 * calidad en rojo, plantilla retirada, imagen rechazada por Meta) la marca `fallida` con el motivo
 * en vez de dejarla esperando para siempre. Lo comparten el barrido y el arranque exacto.
 */
async function lanzarProgramada(
  tenantId: Types.ObjectId | string,
  campana: LeanCampaign,
): Promise<void> {
  const campaignId = campana._id.toString();
  // ADR 0025 §5: due while the tenant is blocked → definitively skipped (no retry, no quota used).
  if (!(await isTenantEnabledForJob('campaign-broadcast', tenantId.toString(), { campaignId }))) {
    const omitida = await findOneAndUpdateScoped(
      Campaign,
      tenantId,
      { _id: campana._id, estado: 'programada' },
      {
        $set: {
          estado: 'fallida',
          finalizadaAt: new Date(),
          motivo: CAMPAIGN_NOT_SENT_INACTIVE_PLAN,
        },
      },
      { new: true },
    ).lean<LeanCampaign | null>();
    if (omitida) await emitirProgreso(tenantId.toString(), omitida);
    return;
  }
  try {
    await launchCampaign(tenantId.toString(), campana.creadaPor.toString(), campaignId);
    logger.info('Campaña programada lanzada', { campaignId });
  } catch (err) {
    await findOneAndUpdateScoped(
      Campaign,
      tenantId,
      { _id: campana._id },
      { $set: { estado: 'fallida', finalizadaAt: new Date(), motivo: motivoDeError(err) } },
    );
    logger.error('No se pudo lanzar una campaña programada', { campaignId, error: String(err) });
  }
}

/**
 * Barrido de campañas programadas cuya hora ya llegó.
 *
 * **Excepción cross-tenant documentada** (`docs/multi-tenancy.md` §5), la misma forma que el
 * barrido de recordatorios de HU-FLOW-02: la consulta es global porque el disparador lo es —una
 * pasada para toda la plataforma—, devuelve **solo identificadores**, y a partir de ahí cada
 * campaña se procesa con su propio `tenantId` y todo vuelve a pasar por `*Scoped`.
 */
export async function processCampaignSweep(): Promise<void> {
  const vencidas = await Campaign.find({
    estado: 'programada',
    programadaPara: { $lte: new Date() },
  })
    .select('tenantId')
    .limit(50)
    .lean<Array<{ _id: Types.ObjectId; tenantId: Types.ObjectId }>>();

  for (const { _id, tenantId } of vencidas) {
    const campana = await findByIdScoped(Campaign, tenantId, _id.toString()).lean<
      LeanCampaign | null
    >();
    if (!campana) continue;
    await lanzarProgramada(tenantId, campana);
  }
}

/**
 * Arranque **exacto** de una campaña programada (HU-MARK-03, criterios 4 y 5).
 *
 * Tres salidas sin hacer nada, y las tres son el funcionamiento normal:
 *
 * 1. La campaña no existe en ese tenant.
 * 2. Ya no está `programada`: la lanzó el barrido, la cancelaron o la lanzaron a mano.
 * 3. `programadaPara` ya no coincide con la del job: se reprogramó y este es el job de la hora
 *    anterior. El de la hora nueva ya está encolado con otro `jobId`.
 *
 * Job y barrido comparten la cola `campaign-broadcast`, que corre con `concurrency: 1`: nunca se
 * ejecutan a la vez, así que el segundo en llegar siempre ve la campaña ya `en_curso` (salida 2).
 */
export async function processScheduledStart(data: CampaignStartJobData): Promise<void> {
  const { tenantId, campaignId, programadaParaMs } = data;

  const campana = await findByIdScoped(Campaign, tenantId, campaignId).lean<LeanCampaign | null>();
  if (!campana) {
    logger.warn('Arranque programado sin campaña', { campaignId, tenantId });
    return;
  }
  if (campana.estado !== 'programada') return;
  if (!campana.programadaPara || campana.programadaPara.getTime() !== programadaParaMs) {
    logger.info('Arranque programado obsoleto: la campaña se reprogramó', { campaignId });
    return;
  }

  await lanzarProgramada(tenantId, campana);
}
