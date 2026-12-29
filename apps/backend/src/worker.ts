import { Worker } from 'bullmq';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import {
  processRenewalChargeJob,
  processRenewalSweepJob,
} from './workers/subscription-renewal.processor.js';
import { RENEWAL_SWEEP_EVERY_MS } from './features/billing/renewal.service.js';
import type { RenewalChargeJobData } from './features/billing/billing.types.js';
import {
  marcarMediaFallida,
  processMediaIngestJob,
  type MediaIngestJobData,
} from './workers/media-ingest.processor.js';
import {
  AI_REPLY_QUEUE_NAME,
  INBOUND_QUEUE_NAME,
  KB_INDEX_QUEUE_NAME,
  FLOW_RUNTIME_QUEUE_NAME,
  REMINDER_SWEEP_JOB,
  REMINDER_SWEEP_SCHEDULER_ID,
  SANDBOX_SWEEP_JOB,
  SANDBOX_SWEEP_SCHEDULER_ID,
  ORGANIZADOR_SWEEP_JOB,
  ORGANIZADOR_SWEEP_SCHEDULER_ID,
  CAMPAIGN_QUEUE_NAME,
  CAMPAIGN_START_JOB,
  CAMPAIGN_SCHEDULED_START_JOB,
  CAMPAIGN_SWEEP_SCHEDULER_ID,
  MEDIA_INGEST_QUEUE_NAME,
  PAYMENTS_QUEUE_NAME,
  PAYMENT_EVENT_JOB,
  PAYMENTS_RECONCILE_QUEUE_NAME,
  PAYMENTS_RECONCILE_JOB,
  PAYMENTS_RECONCILE_SCHEDULER_ID,
  paymentsReconcileQueue,
  SUBSCRIPTION_RENEWAL_QUEUE_NAME,
  RENEWAL_SWEEP_JOB,
  RENEWAL_CHARGE_JOB,
  RENEWAL_CHARGE_JOB_OPTS,
  RENEWAL_SWEEP_SCHEDULER_ID,
  subscriptionRenewalQueue,
  ACCOUNT_UPDATE_JOB,
  CHANNEL_CHECK_INTERVAL_MS,
  CHANNEL_CHECK_JOB,
  CHANNEL_CHECK_SCHEDULER_ID,
  CHANNEL_CHECK_SWEEP_JOB,
  CHANNEL_CONNECTION_QUEUE_NAME,
  channelConnectionQueue,
  TEMPLATE_QUEUE_NAME,
  TEMPLATE_STATUS_JOB,
  TEMPLATE_SYNC_SCHEDULER_ID,
  TEMPLATE_SYNC_SWEEP_JOB,
  TEMPLATE_SYNC_TENANT_JOB,
  campaignQueue,
  flowRuntimeQueue,
  templateQueue,
  PUSH_QUEUE_NAME,
  PUSH_RECEIPTS_JOB,
  PUSH_SEND_JOB,
} from './config/queues.js';
import {
  processAccountUpdateJob,
  processConnectionCheckJob,
  processConnectionSweep,
} from './workers/channel-connection.processor.js';
import type {
  IAccountUpdateJobData,
  IConnectionCheckJobData,
} from './features/channel/channel-connection.types.js';
import { processPushReceiptsJob, processPushSendJob } from './workers/push.processor.js';
import { createExpoPushProvider } from './integrations/push/expo-push.provider.js';
import type { PushReceiptsJobData, PushSendJobData } from './services/push/push.enqueue.js';
import {
  processTemplateStatusJob,
  processTemplateSyncSweep,
  processTemplateSyncTenant,
} from './workers/template.processor.js';
import type {
  TemplateStatusJobData,
  TemplateSyncTenantJobData,
} from './features/whatsapp-template/whatsapp-template.types.js';
import { processPaymentsReconcileJob } from './workers/payments-reconcile.processor.js';
import { processPaymentEventJob } from './workers/payment-event.processor.js';
import type { WompiEventJobData } from './features/billing/billing.types.js';
import { processInboundJob, type InboundJobData } from './workers/inbound-message.processor.js';
import { processKbIndexJob } from './workers/kb-index.processor.js';
import { processAiReplyJob, type AiReplyJobData } from './workers/ai-reply.processor.js';
import { processFlowRuntimeJob } from './workers/flow-runtime.processor.js';
import {
  processCampaignJob,
  processCampaignSweep,
  processScheduledStart,
} from './workers/campaign-broadcast.processor.js';
import { suscribirInvalidacionVentana } from './features/send-window/send-window.service.js';
import { GeminiProvider } from './integrations/llm/gemini.provider.js';
import type { KbIndexJobData } from './features/kb/kb.types.js';
import type { FlowJobData } from './features/flow/flow.types.js';
import type {
  CampaignJobData,
  CampaignStartJobData,
} from './features/campaign/campaign.types.js';

const redisConnection = { url: env.REDIS_URL };

// Ingesta de entrantes de WhatsApp (HT-WA-01) y decisión de auto-responder (HU-IA-02 / HU-FLOW-01)
const inboundWorker = new Worker<InboundJobData>(
  INBOUND_QUEUE_NAME,
  async (job) => {
    await processInboundJob(job.data);
  },
  { connection: redisConnection },
);

// Placeholder workers — se implementan en M04, M01-02 y M07
const llmWorker = new Worker(
  'llm-process',
  async (job) => {
    logger.info('llm-process job recibido', { id: job.id, name: job.name });
  },
  { connection: redisConnection },
);

const outboundWorker = new Worker(
  'outbound-send',
  async (job) => {
    logger.info('outbound-send job recibido', { id: job.id, name: job.name });
  },
  { connection: redisConnection },
);

// Difusión de campañas (HU-MARK-01). `concurrency: 1` porque el pacing es secuencial por
// definición: dos lotes en paralelo se saltarían el intervalo entre envíos y, entre los dos,
// podrían pasarse del cupo del número. El `limiter` es la red de seguridad frente al límite de
// ~80 msg/s de la Graph API (meta-whatsapp.md §5), muy por debajo a propósito.
const campaignWorker = new Worker<CampaignJobData | CampaignStartJobData | Record<string, never>>(
  CAMPAIGN_QUEUE_NAME,
  async (job) => {
    if (job.name === CAMPAIGN_START_JOB) {
      await processCampaignSweep();
      return;
    }
    if (job.name === CAMPAIGN_SCHEDULED_START_JOB) {
      await processScheduledStart(job.data as CampaignStartJobData);
      return;
    }
    await processCampaignJob(job.data as CampaignJobData);
  },
  {
    connection: redisConnection,
    concurrency: 1,
    limiter: { max: env.CAMPAIGN_MAX_PER_SECOND, duration: 1000 },
  },
);

// KB / RAG — indexación de conocimiento (HU-KB-01)
const kbIndexWorker = new Worker<KbIndexJobData>(
  KB_INDEX_QUEUE_NAME,
  async (job) => {
    await processKbIndexJob(job.data, new GeminiProvider());
  },
  { connection: redisConnection },
);

// Chatbot IA — auto-reply con RAG sobre la KB (HU-IA-01)
const aiReplyWorker = new Worker<AiReplyJobData>(
  AI_REPLY_QUEUE_NAME,
  async (job) => {
    await processAiReplyJob(job.data);
  },
  { connection: redisConnection },
);

// Eje del tiempo del motor de flujos (HU-FLOW-02): nodos `espera` y recordatorios de inactividad.
// `concurrency` explícita porque el envío pega contra la Graph API y no conviene ráfagas.
const flowRuntimeWorker = new Worker<FlowJobData | Record<string, never>>(
  FLOW_RUNTIME_QUEUE_NAME,
  processFlowRuntimeJob,
  { connection: redisConnection, concurrency: 5 },
);

// Descarga de la media entrante (HU-OMNI-06). `concurrency: 3` acota el ancho de banda y la
// memoria: una ráfaga de 40 fotos de un catálogo no debe competir con la ingesta de mensajes, que
// es lo que enciende la bandeja en vivo.
const mediaIngestWorker = new Worker<MediaIngestJobData>(
  MEDIA_INGEST_QUEUE_NAME,
  async (job) => {
    await processMediaIngestJob(job.data);
  },
  { connection: redisConnection, concurrency: 3 },
);

// Red de seguridad del último intento: los fallos definitivos los marca el propio processor sin
// lanzar, pero un recuperable que agota los 5 reintentos llega aquí. Sin esto, el hilo se quedaría
// con el esqueleto de "descargando" girando para siempre.
mediaIngestWorker.on('failed', (job, err) => {
  if (!job) return;
  if (job.attemptsMade < (job.opts.attempts ?? 1)) return;

  void marcarMediaFallida(
    job.data.tenantId,
    job.data.messageId,
    job.data.clienteId,
    'No se pudo descargar el archivo. Pídele al cliente que lo reenvíe.',
  ).catch((e: unknown) => {
    logger.error('No se pudo marcar la media como fallida', {
      jobId: job.id,
      error: String(e),
      causaOriginal: String(err),
    });
  });
});

// Estado de las plantillas en Meta (HT-WA-04): eventos del webhook y sincronización de respaldo.
// `concurrency: 2`: el barrido llama a la Graph API por tenant y no hay ninguna prisa.
const templateWorker = new Worker<
  TemplateStatusJobData | TemplateSyncTenantJobData | Record<string, never>
>(
  TEMPLATE_QUEUE_NAME,
  async (job) => {
    if (job.name === TEMPLATE_STATUS_JOB) {
      await processTemplateStatusJob(job.data as TemplateStatusJobData);
    } else if (job.name === TEMPLATE_SYNC_SWEEP_JOB) {
      await processTemplateSyncSweep();
    } else if (job.name === TEMPLATE_SYNC_TENANT_JOB) {
      await processTemplateSyncTenant(job.data as TemplateSyncTenantJobData);
    }
  },
  { connection: redisConnection, concurrency: 2 },
);

// Health of each company's WhatsApp connection (META-05). No rush: it calls the Graph API.
const channelConnectionWorker = new Worker<
  IAccountUpdateJobData | IConnectionCheckJobData | Record<string, never>
>(
  CHANNEL_CONNECTION_QUEUE_NAME,
  async (job) => {
    if (job.name === ACCOUNT_UPDATE_JOB) {
      await processAccountUpdateJob(job.data as IAccountUpdateJobData);
    } else if (job.name === CHANNEL_CHECK_SWEEP_JOB) {
      await processConnectionSweep();
    } else if (job.name === CHANNEL_CHECK_JOB) {
      await processConnectionCheckJob(job.data as IConnectionCheckJobData);
    }
  },
  { connection: redisConnection, concurrency: 2 },
);

// Eventos del webhook de Wompi (HT-PAY-02).
const paymentsWorker = new Worker(
  PAYMENTS_QUEUE_NAME,
  async (job) => {
    if (job.name === PAYMENT_EVENT_JOB) {
      await processPaymentEventJob(job.data as WompiEventJobData);
      return;
    }
    logger.warn('payments: job desconocido', { name: job.name });
  },
  { connection: redisConnection, concurrency: 5 },
);

// Conciliación periódica de pagos (HT-PAY-03). `concurrency: 1`: dos barridos nunca se solapan.
const paymentsReconcileWorker = new Worker(
  PAYMENTS_RECONCILE_QUEUE_NAME,
  async (job) => {
    if (job.name === PAYMENTS_RECONCILE_JOB) {
      await processPaymentsReconcileJob();
      return;
    }
    logger.warn('payments-reconcile: unknown job', { name: job.name });
  },
  { connection: redisConnection, concurrency: 1 },
);

// Mobile push notifications (MOB-02). Own queue: a slow Expo call never delays the inbox, and a
// failed push is retried without touching the event that caused it.
const pushProvider = createExpoPushProvider();
const pushWorker = new Worker<PushSendJobData | PushReceiptsJobData>(
  PUSH_QUEUE_NAME,
  async (job) => {
    if (job.name === PUSH_SEND_JOB) {
      await processPushSendJob(job.data as PushSendJobData, pushProvider);
      return;
    }
    if (job.name === PUSH_RECEIPTS_JOB) {
      await processPushReceiptsJob(job.data as PushReceiptsJobData, pushProvider);
      return;
    }
    logger.warn('push: unknown job', { name: job.name });
  },
  { connection: redisConnection, concurrency: 5 },
);

// Automatic renewal (HU-BILL-04, ADR 0026). `concurrency: 1`: charges run one at a time.
const subscriptionRenewalWorker = new Worker(
  SUBSCRIPTION_RENEWAL_QUEUE_NAME,
  async (job) => {
    if (job.name === RENEWAL_SWEEP_JOB) {
      await processRenewalSweepJob(async (data, jobId) => {
        await subscriptionRenewalQueue.add(RENEWAL_CHARGE_JOB, data, {
          ...RENEWAL_CHARGE_JOB_OPTS,
          jobId,
        });
      });
      return;
    }
    if (job.name === RENEWAL_CHARGE_JOB) {
      await processRenewalChargeJob(job.data as RenewalChargeJobData);
      return;
    }
    logger.warn('subscription-renewal: unknown job', { name: job.name });
  },
  { connection: redisConnection, concurrency: 1 },
);

const workers = [
  inboundWorker,
  llmWorker,
  outboundWorker,
  campaignWorker,
  kbIndexWorker,
  aiReplyWorker,
  flowRuntimeWorker,
  mediaIngestWorker,
  templateWorker,
  channelConnectionWorker,
  paymentsWorker,
  paymentsReconcileWorker,
  pushWorker,
  subscriptionRenewalWorker,
];

for (const w of workers) {
  w.on('failed', (job, err) => {
    logger.error(`Worker ${w.name} job falló`, { jobId: job?.id, error: String(err) });
  });
}

// Solo el inbound traza también los jobs completados: es la cola que se depura a mano cuando un
// mensaje de WhatsApp "no llega", y ahí el silencio no distingue "no se encoló" de "se procesó y
// no hizo nada". Las demás se dejan en silencio para no inundar el log.
inboundWorker.on('completed', (job) => {
  logger.info('Job completado', { jobId: job.id, queue: job.queueName });
});

mongoose
  .connect(env.MONGODB_URI)
  .then(async () => {
    logger.info('Worker conectado a MongoDB');

    // El worker también envía (campañas, IA, flujos): su caché de ventanas se invalida igual que
    // la del proceso web cuando un admin guarda la política (HU-CONF-01).
    suscribirInvalidacionVentana();

    // Barrido periódico de recordatorios (HU-FLOW-02): Job Scheduler idempotente por
    // `schedulerId` — reiniciar el proceso no duplica la programación.
    await flowRuntimeQueue.upsertJobScheduler(
      REMINDER_SWEEP_SCHEDULER_ID,
      { every: env.REMINDER_SWEEP_INTERVAL_MS },
      { name: REMINDER_SWEEP_JOB, opts: { removeOnComplete: 100 } },
    );

    // Barrido diario de conversaciones de prueba inactivas (HU-IA-08). Mismo patrón idempotente.
    await flowRuntimeQueue.upsertJobScheduler(
      SANDBOX_SWEEP_SCHEDULER_ID,
      { every: 24 * 60 * 60 * 1000 },
      { name: SANDBOX_SWEEP_JOB, opts: { removeOnComplete: 100 } },
    );

    // Barrido del Organizador (HU-PDF-02, ADR 0020): avisa los recordatorios que acaban de vencer.
    await flowRuntimeQueue.upsertJobScheduler(
      ORGANIZADOR_SWEEP_SCHEDULER_ID,
      { every: env.ORGANIZADOR_SWEEP_INTERVAL_MS },
      { name: ORGANIZADOR_SWEEP_JOB, opts: { removeOnComplete: 100, removeOnFail: 100 } },
    );

    // Barrido de campañas programadas (HU-MARK-01). Mismo patrón idempotente: reiniciar el proceso
    // no duplica la programación. Es lo que levanta una campaña con fecha futura — un `delay` de
    // BullMQ a días vista se perdería al purgar Redis; un documento en Mongo, no.
    await campaignQueue.upsertJobScheduler(
      CAMPAIGN_SWEEP_SCHEDULER_ID,
      { every: env.CAMPAIGN_SWEEP_INTERVAL_MS },
      { name: CAMPAIGN_START_JOB, opts: { removeOnComplete: 100 } },
    );

    // Sincronización de respaldo de plantillas (HT-WA-04): mismo patrón idempotente.
    await templateQueue.upsertJobScheduler(
      TEMPLATE_SYNC_SCHEDULER_ID,
      { every: env.TEMPLATE_SYNC_INTERVAL_MS },
      { name: TEMPLATE_SYNC_SWEEP_JOB, opts: { removeOnComplete: 100 } },
    );

    // Daily check of each WhatsApp connection (META-05): same idempotent pattern.
    await channelConnectionQueue.upsertJobScheduler(
      CHANNEL_CHECK_SCHEDULER_ID,
      { every: CHANNEL_CHECK_INTERVAL_MS },
      { name: CHANNEL_CHECK_SWEEP_JOB, opts: { removeOnComplete: 100, removeOnFail: 100 } },
    );

    // Conciliación de pagos (HT-PAY-03): mismo patrón idempotente.
    await paymentsReconcileQueue.upsertJobScheduler(
      PAYMENTS_RECONCILE_SCHEDULER_ID,
      { every: env.PAYMENTS_RECONCILE_EVERY_MINUTES * 60_000 },
      { name: PAYMENTS_RECONCILE_JOB, opts: { removeOnComplete: 100, removeOnFail: 100 } },
    );

    // Automatic renewal sweep (HU-BILL-04): same idempotent pattern, every hour.
    await subscriptionRenewalQueue.upsertJobScheduler(
      RENEWAL_SWEEP_SCHEDULER_ID,
      { every: RENEWAL_SWEEP_EVERY_MS },
      { name: RENEWAL_SWEEP_JOB, opts: { removeOnComplete: 100, removeOnFail: 100 } },
    );

    logger.info('Proceso WORKER iniciado y escuchando colas BullMQ');
  })
  .catch((err: unknown) => {
    logger.error('Worker: fallo al conectar a MongoDB', { error: String(err) });
    process.exit(1);
  });
