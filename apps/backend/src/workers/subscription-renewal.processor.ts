import { env } from '../config/env.js';
import { getPaymentProvider } from '../integrations/payments/payment-provider.factory.js';
import { logger } from '../utils/logger.js';
import {
  RENEWAL_BATCH_SIZE,
  chargeRenewal,
  sweepRenewals,
  type RenewalChargeDeps,
  type RenewalDeps,
} from '../features/billing/renewal.service.js';
import type {
  IRenewalSweepSummary,
  RenewalChargeJobData,
  RenewalChargeOutcome,
} from '../features/billing/billing.types.js';

/**
 * HU-BILL-04 sweep: enqueues the renewal charges that are due. `now` is read once. The queue is
 * injected by `worker.ts` so this module never opens a Redis connection on import.
 */
export async function processRenewalSweepJob(
  enqueueCharge: RenewalDeps['enqueueCharge'],
  overrides: Partial<Omit<RenewalDeps, 'enqueueCharge'>> = {},
): Promise<IRenewalSweepSummary> {
  const deps: RenewalDeps = {
    provider: overrides.provider ?? getPaymentProvider(),
    now: overrides.now ?? new Date(),
    daysBefore: overrides.daysBefore ?? env.RENEWAL_DAYS_BEFORE,
    retryAfterHours: overrides.retryAfterHours ?? env.RENEWAL_RETRY_AFTER_HOURS,
    batchSize: overrides.batchSize ?? RENEWAL_BATCH_SIZE,
    enqueueCharge,
  };
  const summary = await sweepRenewals(deps);
  if (summary.enqueued > 0 || summary.failed > 0) {
    logger.info('subscription-renewal: sweep finished', { ...summary });
  }
  return summary;
}

/**
 * HU-BILL-04 charge. NEVER throws for a business outcome or a failed POST: a BullMQ retry would be a
 * second charge. An unexpected error is logged and swallowed for the same reason; the next sweep
 * decides again from what is stored.
 */
export async function processRenewalChargeJob(
  data: RenewalChargeJobData,
  overrides: Partial<RenewalChargeDeps> = {},
): Promise<RenewalChargeOutcome | 'error'> {
  const deps: RenewalChargeDeps = {
    provider: overrides.provider ?? getPaymentProvider(),
    now: overrides.now ?? new Date(),
    daysBefore: overrides.daysBefore ?? env.RENEWAL_DAYS_BEFORE,
    retryAfterHours: overrides.retryAfterHours ?? env.RENEWAL_RETRY_AFTER_HOURS,
  };
  const log = { tenantId: data.tenantId, subscriptionId: data.subscriptionId, attempt: data.attempt };
  try {
    const outcome = await chargeRenewal(data, deps);
    logger.info('subscription-renewal: charge job finished', { ...log, outcome });
    return outcome;
  } catch (err) {
    logger.error('subscription-renewal: charge job failed', {
      ...log,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return 'error';
  }
}
