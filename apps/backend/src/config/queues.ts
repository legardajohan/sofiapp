import { Queue } from 'bullmq';
import { env } from './env.js';

export const INBOUND_QUEUE_NAME = 'inbound-messages';
export const KB_INDEX_QUEUE_NAME = 'kb-index';
export const KB_INDEX_JOB_NAME = 'index-document';
export const AI_REPLY_QUEUE_NAME = 'ai-reply';
export const AI_REPLY_JOB_NAME = 'auto-reply';

// HU-FLOW-02 — eje del tiempo del motor de flujos: reanudación de nodos `espera` y recordatorios
// de inactividad antes de que expire la ventana de 24 h.
export const FLOW_RUNTIME_QUEUE_NAME = 'flow-runtime';
export const FLOW_RESUME_JOB = 'resume';
export const FLOW_REMINDER_JOB = 'reminder';
export const REMINDER_SWEEP_JOB = 'sweep';
export const REMINDER_SWEEP_SCHEDULER_ID = 'reminder-sweep';
// HU-IA-08 — barrido diario de las conversaciones de prueba inactivas. Comparte la cola `flow-runtime`:
// reacciona al paso del tiempo, igual que los recordatorios.
export const SANDBOX_SWEEP_JOB = 'sandbox-sweep';
export const SANDBOX_SWEEP_SCHEDULER_ID = 'sandbox-sweep';
// HU-PDF-02 — barrido del Organizador: recordatorios de notas pendientes que acaban de vencer.
// Comparte `flow-runtime` porque, como los anteriores, reacciona al paso del tiempo.
export const ORGANIZADOR_SWEEP_JOB = 'organizador-sweep';
export const ORGANIZADOR_SWEEP_SCHEDULER_ID = 'organizador-sweep';

// HU-MARK-01 — difusión de campañas. El nombre de la cola es el que `apps/backend/CLAUDE.md` y
// `docs/architecture.md` ya tenían reservado, y el que ocupaba el worker placeholder de `worker.ts`.
// Descarga de la media entrante (HU-OMNI-06). Cola propia y no inline en `inbound-messages`:
// esa corre con `attempts: 5` y un fallo de descarga reintentaría TODA la ingesta —upsert del
// cliente, guardado del mensaje, disparo de la IA— por algo que no está ahí.
export const MEDIA_INGEST_QUEUE_NAME = 'media-ingest';
export const MEDIA_INGEST_JOB = 'descargar';

export const CAMPAIGN_QUEUE_NAME = 'campaign-broadcast';
/** Un lote de destinatarios. El job se re-encola a sí mismo hasta agotar la campaña. */
export const CAMPAIGN_BATCH_JOB = 'batch';
/** Barrido de campañas `programada` cuya hora ya llegó. */
export const CAMPAIGN_START_JOB = 'start-scheduled';
export const CAMPAIGN_SWEEP_SCHEDULER_ID = 'campaign-sweep';
/**
 * Arranque **exacto** de una campaña programada (HU-MARK-03): job con `delay` hasta la hora
 * indicada. El barrido de `CAMPAIGN_START_JOB` queda como red de seguridad si Redis lo pierde.
 */
export const CAMPAIGN_SCHEDULED_START_JOB = 'start-exact';

// HT-WA-04 — estado de las plantillas en Meta: eventos del webhook `message_template_status_update`
// y la sincronización de respaldo, que pregunta a Meta por los tenants con plantillas en revisión.
export const TEMPLATE_QUEUE_NAME = 'whatsapp-templates';
export const TEMPLATE_STATUS_JOB = 'status-update';
export const TEMPLATE_SYNC_SWEEP_JOB = 'sync-sweep';
export const TEMPLATE_SYNC_TENANT_JOB = 'sync-tenant';
export const TEMPLATE_SYNC_SCHEDULER_ID = 'template-sync-sweep';

// META-05 — health of each company's WhatsApp connection: `account_update` events from the webhook
// and the daily check of the credential.
export const CHANNEL_CONNECTION_QUEUE_NAME = 'channel-connection';
export const ACCOUNT_UPDATE_JOB = 'account-update';
export const CHANNEL_CHECK_SWEEP_JOB = 'check-sweep';
export const CHANNEL_CHECK_JOB = 'check-tenant';
export const CHANNEL_CHECK_SCHEDULER_ID = 'channel-check-sweep';
export const CHANNEL_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

// HT-PAY-02 — eventos del webhook de Wompi. Cola propia; la conciliación periódica (HT-PAY-03)
// tiene la suya, `payments-reconcile` (D6).
export const PAYMENTS_QUEUE_NAME = 'payments';
export const PAYMENT_EVENT_JOB = 'wompi-event';
export const PAYMENT_EVENT_JOB_OPTS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
} as const;

// HT-PAY-03 — periodic reconciliation (D6). Own queue with concurrency 1: two sweeps never overlap
// and a slow Wompi call never takes a slot from webhook events (`payments`).
export const PAYMENTS_RECONCILE_QUEUE_NAME = 'payments-reconcile';
export const PAYMENTS_RECONCILE_JOB = 'reconcile';
export const PAYMENTS_RECONCILE_SCHEDULER_ID = 'payments-reconcile';

// MOB-02 — mobile push notifications. `send` delivers one event to one user's devices;
// `receipts` checks Expo's delivery receipts later and drops tokens of uninstalled apps.
export const PUSH_QUEUE_NAME = 'push';
export const PUSH_SEND_JOB = 'send';
export const PUSH_RECEIPTS_JOB = 'receipts';
/** Expo recommends checking receipts about 15 minutes after sending. */
export const PUSH_RECEIPTS_DELAY_MS = 15 * 60 * 1000;
export const PUSH_JOB_OPTS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 2000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
} as const;

// HU-BILL-04 — automatic renewal (ADR 0026). Own queue: a slow Wompi charge never takes a slot
// from webhook events or from the reconciliation.
export const SUBSCRIPTION_RENEWAL_QUEUE_NAME = 'subscription-renewal';
export const RENEWAL_SWEEP_JOB = 'sweep';
export const RENEWAL_CHARGE_JOB = 'charge';
export const RENEWAL_SWEEP_SCHEDULER_ID = 'subscription-renewal';
/**
 * A charge is never retried by BullMQ: a retry would be a second charge. Completed jobs are removed
 * at once, so the jobId only deduplicates while a charge is waiting or running; a cycle the job
 * skipped (no price, a manual payment pending…) can be enqueued again by a later sweep. One charge
 * per cycle is guaranteed by the unique index on `payments`, not by the jobId.
 */
export const RENEWAL_CHARGE_JOB_OPTS = {
  attempts: 1,
  removeOnComplete: true,
  removeOnFail: 5000,
} as const;

const connection = { url: env.REDIS_URL };

export const inboundQueue = new Queue(INBOUND_QUEUE_NAME, { connection });
export const kbIndexQueue = new Queue(KB_INDEX_QUEUE_NAME, { connection });
export const aiReplyQueue = new Queue(AI_REPLY_QUEUE_NAME, { connection });
export const flowRuntimeQueue = new Queue(FLOW_RUNTIME_QUEUE_NAME, { connection });
export const campaignQueue = new Queue(CAMPAIGN_QUEUE_NAME, { connection });
export const mediaIngestQueue = new Queue(MEDIA_INGEST_QUEUE_NAME, { connection });
export const templateQueue = new Queue(TEMPLATE_QUEUE_NAME, { connection });
export const channelConnectionQueue = new Queue(CHANNEL_CONNECTION_QUEUE_NAME, { connection });
export const paymentsQueue = new Queue(PAYMENTS_QUEUE_NAME, { connection });
export const paymentsReconcileQueue = new Queue(PAYMENTS_RECONCILE_QUEUE_NAME, { connection });
export const pushQueue = new Queue(PUSH_QUEUE_NAME, { connection });
export const subscriptionRenewalQueue = new Queue(SUBSCRIPTION_RENEWAL_QUEUE_NAME, { connection });
