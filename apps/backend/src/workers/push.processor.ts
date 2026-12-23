import { PUSH_JOB_OPTS, PUSH_RECEIPTS_DELAY_MS, PUSH_RECEIPTS_JOB, pushQueue } from '../config/queues.js';
import { listUserTokens, removeTokens } from '../features/devices/device.service.js';
import { isTenantEnabled } from '../features/billing/tenant-enablement.service.js';
import { countAssignedUnread } from '../features/conversation/conversation.service.js';
import type { IPushProvider } from '../integrations/push/push-provider.interface.js';
import type { PushReceiptsJobData, PushSendJobData } from '../services/push/push.enqueue.js';
import { logger } from '../utils/logger.js';

/** Schedules the receipts check. Injectable so tests do not need Redis. */
export type ScheduleReceipts = (data: PushReceiptsJobData) => Promise<void>;

export const scheduleReceiptsOnQueue: ScheduleReceipts = async (data) => {
  await pushQueue.add(PUSH_RECEIPTS_JOB, data, { ...PUSH_JOB_OPTS, delay: PUSH_RECEIPTS_DELAY_MS });
};


/**
 * Sends one push event to every device of one user (MOB-02). Everything is scoped by the job's
 * `tenantId`: a push of tenant A only ever reads tokens of A. Provider errors propagate so BullMQ
 * retries; tokens the provider reports as unregistered are deleted.
 */
export async function processPushSendJob(
  data: PushSendJobData,
  provider: IPushProvider,
  scheduleReceipts: ScheduleReceipts = scheduleReceiptsOnQueue,
): Promise<void> {
  const { tenantId, userId, payload } = data;
  // A tenant that is not enabled (no plan, expired, suspended or deleted) gets no push: its app shows
  // only the access-unavailable screen (ADR 0025 §2, ADR 0027 D7).
  if (!(await isTenantEnabled(tenantId))) return;

  const tokens = await listUserTokens(tenantId, userId);
  if (tokens.length === 0) return;

  // MOB-08 D6: the badge travels with the push, counted for this user inside the job's tenant.
  const badge = await countAssignedUnread(tenantId, userId);
  const result = await provider.send(tokens, { ...payload, badge });
  await removeTokens(tenantId, result.invalidTokens);
  if (result.invalidTokens.length > 0) {
    logger.info('Push: tokens no registrados eliminados', { count: result.invalidTokens.length });
  }
  if (result.tickets.length > 0) await scheduleReceipts({ tenantId, tickets: result.tickets });
}

/** Checks Expo's delivery receipts and deletes the tokens of uninstalled apps. */
export async function processPushReceiptsJob(data: PushReceiptsJobData, provider: IPushProvider): Promise<void> {
  const { invalidTokens } = await provider.checkReceipts(data.tickets);
  await removeTokens(data.tenantId, invalidTokens);
}
