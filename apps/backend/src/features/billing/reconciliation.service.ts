import type { Types } from 'mongoose';
import { findOneAndUpdateScoped } from '../../repositories/base.repository.js';
import { logger } from '../../utils/logger.js';
import { Payment } from './payment.model.js';
import { Subscription } from './subscription.model.js';
import { obtenerPago, transicionarPago } from './payment.service.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import type {
  ILapsedSummary,
  IPendingReconcileSummary,
  IReconcileCandidate,
  PendingReconcileOutcome,
  ReconcileDeps,
} from './billing.types.js';

export const RECONCILE_BATCH_SIZE = 100;

/**
 * Cross-tenant by nature (docs/multi-tenancy.md §5, entry 9): the trigger ("time passed") is global,
 * there is no token. Projects ONLY { _id, tenantId }; every re-read and write goes through `*Scoped`
 * with the tenantId of its own row. Served by the { estado: 1, expiraEn: 1 } index (HT-PAY-04).
 */
function listPendingCandidates(
  now: Date,
  createdBefore: Date,
  afterId: Types.ObjectId | null,
  limit: number,
): Promise<IReconcileCandidate[]> {
  return Payment.find({
    estado: 'PENDIENTE',
    $or: [{ createdAt: { $lte: createdBefore } }, { expiraEn: { $lte: now } }],
    ...(afterId ? { _id: { $gt: afterId } } : {}),
  })
    .select({ _id: 1, tenantId: 1 })
    .sort({ _id: 1 })
    .limit(limit)
    .lean<IReconcileCandidate[]>()
    .exec();
}

/** Same pattern as above; served by the { estado: 1, vigenciaHasta: 1 } index. */
function listLapsedSubscriptions(
  now: Date,
  afterId: Types.ObjectId | null,
  limit: number,
): Promise<IReconcileCandidate[]> {
  return Subscription.find({
    estado: 'activa',
    vigenciaHasta: { $lt: now },
    ...(afterId ? { _id: { $gt: afterId } } : {}),
  })
    .select({ _id: 1, tenantId: 1 })
    .sort({ _id: 1 })
    .limit(limit)
    .lean<IReconcileCandidate[]>()
    .exec();
}

/**
 * One payment, fully scoped with its own tenantId. Provider and apply errors bubble up: the caller
 * counts them as `failed` and the payment stays PENDIENTE for the next sweep.
 */
export async function reconcilePendingPayment(
  tenantId: string,
  paymentId: string,
  deps: Pick<ReconcileDeps, 'provider' | 'now'>,
): Promise<PendingReconcileOutcome> {
  const payment = await obtenerPago(tenantId, paymentId);
  if (payment.estado !== 'PENDIENTE') return 'skipped';

  const tx = await deps.provider.buscarPorReferencia(payment.reference);

  if (tx) {
    // Only entry point that moves a payment from a provider transaction (D1): APROBADO activates
    // the subscription in the HU-BILL-03 transaction.
    const result = await aplicarTransaccionProveedor(tenantId, paymentId, tx, 'conciliacion');
    if (result.resultado === 'aplicado') return 'applied';
    if (result.resultado === 'sin_cambio' && result.estadoPago === 'PENDIENTE') {
      return 'still_pending';
    }
    return 'unchanged';
  }

  if (new Date(payment.expiraEn) > deps.now) return 'still_pending';

  const expired = await transicionarPago(tenantId, paymentId, 'EXPIRADO', {
    origen: 'conciliacion',
  });
  return expired.resultado === 'aplicada' ? 'expired' : 'skipped';
}

const OUTCOME_COUNTER: Record<
  PendingReconcileOutcome,
  Exclude<keyof IPendingReconcileSummary, 'checked' | 'failed'>
> = {
  applied: 'applied',
  expired: 'expired',
  still_pending: 'stillPending',
  unchanged: 'unchanged',
  skipped: 'skipped',
};

/** Step 1. Pages PENDIENTE candidates by _id; one failure never stops the batch. */
export async function reconcilePendingPayments(
  deps: ReconcileDeps,
): Promise<IPendingReconcileSummary> {
  const summary: IPendingReconcileSummary = {
    checked: 0,
    applied: 0,
    expired: 0,
    stillPending: 0,
    unchanged: 0,
    skipped: 0,
    failed: 0,
  };
  const createdBefore = new Date(deps.now.getTime() - deps.pendingAfterMinutes * 60_000);
  let afterId: Types.ObjectId | null = null;

  for (;;) {
    const page = await listPendingCandidates(deps.now, createdBefore, afterId, deps.batchSize);
    for (const candidate of page) {
      summary.checked += 1;
      const tenantId = String(candidate.tenantId);
      const paymentId = String(candidate._id);
      try {
        const outcome = await reconcilePendingPayment(tenantId, paymentId, deps);
        summary[OUTCOME_COUNTER[outcome]] += 1;
      } catch (err) {
        summary.failed += 1;
        logger.warn('payments-reconcile: payment could not be reconciled', {
          tenantId,
          paymentId,
          reason: err instanceof Error ? err.message : 'unknown',
        });
      }
    }
    const last = page[page.length - 1];
    if (!last || page.length < deps.batchSize) break;
    afterId = last._id;
  }
  return summary;
}

/** Step 2 (D7). Conditional `activa → vencida`; never touches the tenant. */
export async function markLapsedSubscriptions(
  deps: Pick<ReconcileDeps, 'now' | 'batchSize'>,
): Promise<ILapsedSummary> {
  const summary: ILapsedSummary = { checked: 0, lapsed: 0, failed: 0 };
  let afterId: Types.ObjectId | null = null;

  for (;;) {
    const page = await listLapsedSubscriptions(deps.now, afterId, deps.batchSize);
    for (const candidate of page) {
      summary.checked += 1;
      try {
        const updated = await findOneAndUpdateScoped(
          Subscription,
          candidate.tenantId,
          { _id: candidate._id, estado: 'activa', vigenciaHasta: { $lt: deps.now } },
          { $set: { estado: 'vencida' } },
          { new: true },
        )
          .lean()
          .exec();
        if (updated) summary.lapsed += 1;
      } catch (err) {
        summary.failed += 1;
        logger.warn('payments-reconcile: subscription could not be marked lapsed', {
          tenantId: String(candidate.tenantId),
          subscriptionId: String(candidate._id),
          reason: err instanceof Error ? err.message : 'unknown',
        });
      }
    }
    const last = page[page.length - 1];
    if (!last || page.length < deps.batchSize) break;
    afterId = last._id;
  }
  return summary;
}
