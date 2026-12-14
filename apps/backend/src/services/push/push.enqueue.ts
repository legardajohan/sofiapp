import { PUSH_JOB_OPTS, PUSH_SEND_JOB, pushQueue } from '../../config/queues.js';
import type { IPushPayload, IPushTicket } from '../../integrations/push/push-provider.interface.js';
import { logger } from '../../utils/logger.js';

/** At most one `message.new` push per user and conversation in this window (MOB-02). */
export const MESSAGE_PUSH_DEDUP_MS = 60_000;

export interface PushSendJobData {
  tenantId: string;
  userId: string;
  payload: IPushPayload;
}

export interface PushReceiptsJobData {
  tenantId: string;
  tickets: IPushTicket[];
}

export interface EnqueuePushOptions {
  /**
   * `pendiente.due` only (MOB-13): the `recordatorioAt` that fell due. It makes the job id
   * deterministic — one push per pending task and instant, even if the sweep enqueues twice — and it
   * stays out of the payload, which carries only the type and the id.
   */
  dueAt?: Date;
}

/** Job id of a due reminder: one per tenant, pending task and instant. No `:` (BullMQ separator). */
export function dueReminderJobId(tenantId: string, pendienteId: string, dueAt: Date): string {
  return `due-${tenantId}-${pendienteId}-${dueAt.getTime()}`;
}

function jobOptions(tenantId: string, userId: string, payload: IPushPayload, options: EnqueuePushOptions) {
  if (payload.type === 'message.new') {
    return {
      ...PUSH_JOB_OPTS,
      // A burst of messages in one conversation produces one push. No `:` in the id.
      deduplication: {
        id: `msg-${tenantId}-${userId}-${payload.conversationId}`,
        ttl: MESSAGE_PUSH_DEDUP_MS,
      },
    };
  }
  if (payload.type === 'pendiente.due' && options.dueAt) {
    return { ...PUSH_JOB_OPTS, jobId: dueReminderJobId(tenantId, payload.pendienteId, options.dueAt) };
  }
  return PUSH_JOB_OPTS;
}

/**
 * Queues a push for one user. **Never throws and never waits for Redis**: it is called right after
 * `publishRealtime` in requests and workers, and a push is only a notice — with Redis down the
 * assignment must still answer at once. The worker does the sending.
 */
export function enqueuePush(
  tenantId: string,
  userId: string,
  payload: IPushPayload,
  options: EnqueuePushOptions = {},
): void {
  try {
    const data: PushSendJobData = { tenantId, userId, payload };
    pushQueue.add(PUSH_SEND_JOB, data, jobOptions(tenantId, userId, payload, options)).catch((err: unknown) => {
      logger.error('No se pudo encolar el push', { error: String(err), type: payload.type });
    });
  } catch (err) {
    logger.error('No se pudo encolar el push', { error: String(err), type: payload.type });
  }
}
