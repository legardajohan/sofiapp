import { PUSH_JOB_OPTS, PUSH_RECEIPTS_DELAY_MS, PUSH_RECEIPTS_JOB, pushQueue } from '../config/queues.js';
import { listUserTokens, removeTokens } from '../features/devices/device.service.js';
import { getTenantStatus } from '../features/tenant/tenant.service.js';
import type { IPushProvider } from '../integrations/push/push-provider.interface.js';
import type { PushReceiptsJobData, PushSendJobData } from '../services/push/push.enqueue.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

/** Schedules the receipts check. Injectable so tests do not need Redis. */
export type ScheduleReceipts = (data: PushReceiptsJobData) => Promise<void>;

export const scheduleReceiptsOnQueue: ScheduleReceipts = async (data) => {
  await pushQueue.add(PUSH_RECEIPTS_JOB, data, { ...PUSH_JOB_OPTS, delay: PUSH_RECEIPTS_DELAY_MS });
};

/** A suspended tenant gets no push (MOB-02). A deleted one neither. */
async function tenantCanReceivePush(tenantId: string): Promise<boolean> {
  try {
    return (await getTenantStatus(tenantId)) !== 'suspendido';
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 404) return false;
    throw err;
  }
}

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
  if (!(await tenantCanReceivePush(tenantId))) return;

  const tokens = await listUserTokens(tenantId, userId);
  if (tokens.length === 0) return;

  const result = await provider.send(tokens, payload);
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
