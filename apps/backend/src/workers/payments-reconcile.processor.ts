import { env } from '../config/env.js';
import { getPaymentProvider } from '../integrations/payments/payment-provider.factory.js';
import { logger } from '../utils/logger.js';
import {
  RECONCILE_BATCH_SIZE,
  markLapsedSubscriptions,
  reconcilePendingPayments,
} from '../features/billing/reconciliation.service.js';
import type { IReconcileSummary, ReconcileDeps } from '../features/billing/billing.types.js';

/**
 * HT-PAY-03 sweep. Step 1 (pending payments) runs before step 2 (lapsed subscriptions): an approval
 * reconciled in this pass extends the validity before it is evaluated. Both share one `now`, read
 * before any Wompi call. A global read error fails the job (next tick retries); per-item errors do not.
 */
export async function processPaymentsReconcileJob(
  overrides: Partial<ReconcileDeps> = {},
): Promise<IReconcileSummary> {
  const deps: ReconcileDeps = {
    provider: overrides.provider ?? getPaymentProvider(),
    now: overrides.now ?? new Date(),
    pendingAfterMinutes:
      overrides.pendingAfterMinutes ?? env.PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES,
    batchSize: overrides.batchSize ?? RECONCILE_BATCH_SIZE,
  };

  const pending = await reconcilePendingPayments(deps);
  const subscriptions = await markLapsedSubscriptions(deps);

  const moved = pending.applied + pending.expired + subscriptions.lapsed;
  if (moved > 0 || pending.failed > 0 || subscriptions.failed > 0) {
    logger.info('payments-reconcile: sweep finished', {
      checked: pending.checked,
      applied: pending.applied,
      expired: pending.expired,
      stillPending: pending.stillPending,
      unchanged: pending.unchanged,
      skipped: pending.skipped,
      failed: pending.failed,
      subscriptionsChecked: subscriptions.checked,
      subscriptionsLapsed: subscriptions.lapsed,
      subscriptionsFailed: subscriptions.failed,
    });
  }
  return { pending, subscriptions };
}
