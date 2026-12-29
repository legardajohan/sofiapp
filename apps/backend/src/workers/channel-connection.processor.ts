import { CHANNEL_CHECK_JOB, channelConnectionQueue } from '../config/queues.js';
import {
  applyAccountUpdate,
  checkConnection,
  listConnectedTenantIds,
} from '../features/channel/channel-connection.service.js';
import type {
  IAccountUpdateJobData,
  IConnectionCheckJobData,
} from '../features/channel/channel-connection.types.js';

export async function processAccountUpdateJob(data: IAccountUpdateJobData): Promise<void> {
  await applyAccountUpdate(data.tenantId, data.event);
}

/** Daily sweep: one job per company, so a failure in one never stops the others. */
export async function processConnectionSweep(): Promise<number> {
  const tenantIds = await listConnectedTenantIds();
  for (const tenantId of tenantIds) {
    const data: IConnectionCheckJobData = { tenantId };
    await channelConnectionQueue.add(CHANNEL_CHECK_JOB, data, {
      jobId: `channel-check-${tenantId}`,
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
  return tenantIds.length;
}

export async function processConnectionCheckJob(data: IConnectionCheckJobData): Promise<void> {
  await checkConnection(data.tenantId);
}
