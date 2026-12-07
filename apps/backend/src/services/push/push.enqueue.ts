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

/**
 * Queues a push for one user. **Never throws and never waits for Redis**: it is called right after
 * `publishRealtime` in requests and workers, and a push is only a notice — with Redis down the
 * assignment must still answer at once. The worker does the sending.
 */
export function enqueuePush(tenantId: string, userId: string, payload: IPushPayload): void {
  try {
    const data: PushSendJobData = { tenantId, userId, payload };
    const opts =
      payload.type === 'message.new'
        ? {
            ...PUSH_JOB_OPTS,
            // A burst of messages in one conversation produces one push. No `:` in the id.
            deduplication: {
              id: `msg-${tenantId}-${userId}-${payload.conversationId}`,
              ttl: MESSAGE_PUSH_DEDUP_MS,
            },
          }
        : PUSH_JOB_OPTS;
    pushQueue.add(PUSH_SEND_JOB, data, opts).catch((err: unknown) => {
      logger.error('No se pudo encolar el push', { error: String(err), type: payload.type });
    });
  } catch (err) {
    logger.error('No se pudo encolar el push', { error: String(err), type: payload.type });
  }
}
