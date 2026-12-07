import { logger } from '../utils/logger.js';
import { isTenantEnabled } from '../features/billing/tenant-enablement.service.js';

export type GatedQueue = 'ai-reply' | 'flow-runtime' | 'campaign-broadcast' | 'inbound-message';

/**
 * ADR 0025 §5: true when the job may act on behalf of the tenant. When false, logs
 * `{ tenantId, queue, reason: 'tenant_not_enabled', ...extra }` (no PII) and the caller returns
 * WITHOUT throwing, so BullMQ does not retry.
 */
export async function isTenantEnabledForJob(
  queue: GatedQueue,
  tenantId: string,
  extra?: { campaignId?: string },
): Promise<boolean> {
  if (await isTenantEnabled(tenantId)) return true;
  logger.info('worker: job skipped, tenant not enabled', {
    tenantId,
    queue,
    reason: 'tenant_not_enabled',
    ...extra,
  });
  return false;
}
