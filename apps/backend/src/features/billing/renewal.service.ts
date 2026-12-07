import { Types } from 'mongoose';
import type { FilterQuery } from 'mongoose';
import { env } from '../../config/env.js';
import type {
  IPaymentProvider,
  TransaccionProveedor,
} from '../../integrations/payments/payment-provider.interface.js';
import { findOneAndUpdateScoped, findOneScoped, findScoped } from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { getTenantStatus } from '../tenant/tenant.service.js';
import { getFiscalSnapshot } from './billing-fiscal-profile.service.js';
import { resolvePlanPrice } from './billing-plan-price.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import { Payment } from './payment.model.js';
import { PENDING_PAYMENT_EXISTS, RENEWAL_CHARGE_EXISTS, crearPagoPendiente } from './payment.service.js';
import { getActivePaymentMethod } from './payment-method.service.js';
import {
  cardExpiresBefore,
  decideRenewalAction,
  isFailedPayment,
  nextChargeAt,
  retryAt,
  type RenewalCyclePayment,
} from './renewal.rules.js';
import { Subscription } from './subscription.model.js';
import type {
  IPayment,
  IRenewalCandidate,
  IRenewalStatus,
  IRenewalSweepSummary,
  ISubscription,
  ISubscriptionDocument,
  RenewalAttempt,
  RenewalChargeJobData,
  RenewalChargeOutcome,
} from './billing.types.js';

// HU-BILL-04 (ADR 0026 §6–§9): automatic renewal. The sweep reads cross-tenant ONLY { _id, tenantId };
// everything else is re-read scoped with the tenant of its own row. Approval goes through the single
// `aplicarTransaccionProveedor`: there is no activation code of its own here.

export const RENEWAL_PAYMENT_TTL_MINUTES = 60;
export const RENEWAL_SWEEP_EVERY_MS = 60 * 60_000;
export const RENEWAL_BATCH_SIZE = 100;

const DAY_MS = 86_400_000;

type SubscriptionLean = ISubscription & { _id: Types.ObjectId };
type PaymentLean = IPayment & { _id: Types.ObjectId };

export interface RenewalDeps {
  provider: IPaymentProvider;
  now: Date;
  daysBefore: number;
  retryAfterHours: number;
  batchSize: number;
  enqueueCharge: (data: RenewalChargeJobData, jobId: string) => Promise<void>;
}

export type RenewalChargeDeps = Omit<RenewalDeps, 'enqueueCharge' | 'batchSize'>;

/** BullMQ forbids ':' in custom job ids. */
export function renewalJobId(subscriptionId: string, renewalFor: Date, attempt: RenewalAttempt): string {
  return `renewal-${subscriptionId}-${renewalFor.getTime()}-${attempt}`;
}

/**
 * Cross-tenant by nature (multi-tenancy.md §5, entry 10): the trigger is the passing of time.
 * Projects ONLY { _id, tenantId }; served by the `{ estado, vigenciaHasta }` index.
 */
async function listRenewalCandidates(
  now: Date,
  windowEnd: Date,
  afterId: Types.ObjectId | null,
  limit: number,
): Promise<IRenewalCandidate[]> {
  const filter: FilterQuery<ISubscriptionDocument> = {
    estado: 'activa',
    renovacionAutomatica: true,
    vigenciaHasta: { $gt: now, $lte: windowEnd },
    ...(afterId ? { _id: { $gt: afterId } } : {}),
  };
  return Subscription.find(filter)
    .select({ _id: 1, tenantId: 1 })
    .sort({ _id: 1 })
    .limit(limit)
    .lean<IRenewalCandidate[]>()
    .exec();
}

async function readCycle(
  tenantId: string,
  subscriptionId: string,
): Promise<{ sub: SubscriptionLean; payments: PaymentLean[] } | null> {
  const sub = await findOneScoped(Subscription, tenantId, { _id: subscriptionId })
    .lean<SubscriptionLean>()
    .exec();
  if (!sub) return null;
  const payments = sub.vigenciaHasta
    ? await findScoped(Payment, tenantId, { origin: 'renewal', renewalFor: sub.vigenciaHasta })
        .lean<PaymentLean[]>()
        .exec()
    : [];
  return { sub, payments };
}

function toCyclePayments(payments: readonly PaymentLean[]): RenewalCyclePayment[] {
  return payments
    .filter((p): p is PaymentLean & { renewalAttempt: RenewalAttempt } => p.renewalAttempt === 1 || p.renewalAttempt === 2)
    .map((p) => ({ renewalAttempt: p.renewalAttempt, estado: p.estado, finalizadoEn: p.finalizadoEn }));
}

/** Pages over the candidates and enqueues the charges that are due. One failure never stops the batch. */
export async function sweepRenewals(deps: RenewalDeps): Promise<IRenewalSweepSummary> {
  const summary: IRenewalSweepSummary = { checked: 0, enqueued: 0, skipped: 0, failed: 0 };
  const windowEnd = new Date(deps.now.getTime() + deps.daysBefore * DAY_MS);
  let afterId: Types.ObjectId | null = null;

  for (;;) {
    const batch = await listRenewalCandidates(deps.now, windowEnd, afterId, deps.batchSize);
    for (const candidate of batch) {
      summary.checked += 1;
      const tenantId = candidate.tenantId.toString();
      const subscriptionId = candidate._id.toString();
      try {
        const cycle = await readCycle(tenantId, subscriptionId);
        if (!cycle?.sub.vigenciaHasta) {
          summary.skipped += 1;
          continue;
        }
        const action = decideRenewalAction({
          subscription: cycle.sub,
          payments: toCyclePayments(cycle.payments),
          now: deps.now,
          daysBefore: deps.daysBefore,
          retryAfterHours: deps.retryAfterHours,
        });
        if (action.kind !== 'charge') {
          summary.skipped += 1;
          continue;
        }
        // A manual attempt in progress holds the single PENDIENTE slot: try again next pass.
        const manualPending = await findOneScoped(Payment, tenantId, { estado: 'PENDIENTE' })
          .select({ _id: 1 })
          .lean()
          .exec();
        if (manualPending) {
          summary.skipped += 1;
          continue;
        }
        await deps.enqueueCharge(
          {
            tenantId,
            subscriptionId,
            renewalFor: cycle.sub.vigenciaHasta.toISOString(),
            attempt: action.attempt,
          },
          renewalJobId(subscriptionId, cycle.sub.vigenciaHasta, action.attempt),
        );
        summary.enqueued += 1;
      } catch (err) {
        summary.failed += 1;
        logger.error('billing: renewal sweep failed for a subscription', {
          tenantId,
          subscriptionId,
          reason: err instanceof Error ? err.message : 'unknown',
        });
      }
    }
    if (batch.length < deps.batchSize) break;
    afterId = batch[batch.length - 1]?._id ?? null;
  }
  return summary;
}

/** Records a renewal issue; a repeated sweep with the same reason keeps the first `detectedAt`. */
async function recordIssue(
  tenantId: string,
  subscriptionId: Types.ObjectId,
  reason: 'price_missing' | 'plan_inactive',
  now: Date,
): Promise<void> {
  await findOneAndUpdateScoped(
    Subscription,
    tenantId,
    {
      _id: subscriptionId,
      $or: [{ renewalIssue: null }, { 'renewalIssue.code': { $ne: reason } }],
    },
    { $set: { renewalIssue: { code: reason, detectedAt: now } } },
  ).exec();
}

/**
 * One renewal charge (plan §2.11). Everything is scoped with `data.tenantId`; it re-reads and decides
 * again, so a stale or duplicated job charges nothing. Never throws for a business reason or a failed
 * POST: a BullMQ retry would be a second charge.
 */
export async function chargeRenewal(
  data: RenewalChargeJobData,
  deps: RenewalChargeDeps,
): Promise<RenewalChargeOutcome> {
  const { tenantId, attempt } = data;
  const log = { tenantId, subscriptionId: data.subscriptionId, attempt };

  const cycle = await readCycle(tenantId, data.subscriptionId);
  if (!cycle?.sub.vigenciaHasta || cycle.sub.vigenciaHasta.toISOString() !== data.renewalFor) {
    return 'stale';
  }
  const { sub } = cycle;
  const renewalFor = cycle.sub.vigenciaHasta;
  const action = decideRenewalAction({
    subscription: sub,
    payments: toCyclePayments(cycle.payments),
    now: deps.now,
    daysBefore: deps.daysBefore,
    retryAfterHours: deps.retryAfterHours,
  });
  if (action.kind !== 'charge' || action.attempt !== attempt) return 'not_due';

  // Decided 2026-12-05 (ADR 0026 §6): a suspended tenant is not charged; a payment would not lift it.
  if ((await getTenantStatus(tenantId)) === 'suspendido') {
    logger.info('billing: renewal skipped, tenant suspended', log);
    return 'suspended';
  }

  const card = await getActivePaymentMethod(tenantId);
  if (!card) {
    logger.warn('billing: renewal skipped, no active payment method', log);
    return 'no_card';
  }

  if (!sub.planId || !sub.periodo) return 'stale';
  const price = await resolvePlanPrice(sub.planId.toString(), sub.periodo);
  if (!price.ok) {
    await recordIssue(tenantId, sub._id, price.reason, deps.now);
    logger.warn('billing: renewal not charged', { ...log, reason: price.reason });
    return 'issue';
  }

  const fiscal = await getFiscalSnapshot(tenantId);
  if (!fiscal) {
    logger.warn('billing: renewal skipped, incomplete fiscal profile', log);
    return 'no_fiscal_profile';
  }

  let paymentId: string;
  let reference: string;
  let amountInCents: number;
  try {
    const payment = await crearPagoPendiente(tenantId, {
      origin: 'renewal',
      renewalFor,
      renewalAttempt: attempt,
      paymentMethodId: card._id.toString(),
      planId: sub.planId.toString(),
      planVersion: price.planVersion,
      periodo: sub.periodo,
      precioTotalCop: price.totalCop,
      fiscalData: fiscal,
      expiraEn: new Date(deps.now.getTime() + RENEWAL_PAYMENT_TTL_MINUTES * 60_000),
      intentadoPor: card.createdBy.toString(),
    });
    paymentId = payment._id;
    reference = payment.reference;
    amountInCents = payment.amountInCents;
  } catch (err) {
    if (err instanceof AppError && err.message === RENEWAL_CHARGE_EXISTS) return 'duplicate';
    if (err instanceof AppError && err.message === PENDING_PAYMENT_EXISTS) {
      logger.info('billing: renewal waits for a pending payment', log);
      return 'blocked_by_pending';
    }
    throw err;
  }

  await findOneAndUpdateScoped(
    Subscription,
    tenantId,
    { _id: sub._id },
    { $set: { renewalIssue: null } },
  ).exec();

  const chargeLog = { ...log, paymentId, reference };
  let tx: TransaccionProveedor;
  try {
    tx = await deps.provider.chargePaymentSource({
      paymentSourceId: card.providerPaymentSourceId,
      reference,
      amountInCents,
      currency: 'COP',
      // The fiscal snapshot's billing e-mail: payment_methods stores no e-mail (plan §3).
      customerEmail: fiscal.billingEmail,
      recurrent: true,
    });
  } catch (err) {
    // The payment stays PENDIENTE: the reconciliation applies it or expires it (HT-PAY-03).
    logger.warn('billing: renewal charge failed', {
      ...chargeLog,
      reason: err instanceof AppError ? err.message : 'unknown',
    });
    return 'charge_failed';
  }

  try {
    await aplicarTransaccionProveedor(tenantId, paymentId, tx, 'consulta');
  } catch (err) {
    // The webhook or the reconciliation will close it: both are idempotent.
    logger.warn('billing: could not apply the renewal charge response', {
      ...chargeLog,
      reason: err instanceof Error ? err.message : 'unknown',
    });
  }
  logger.info('billing: renewal charged', chargeLog);
  return 'charged';
}

const NO_RENEWAL: IRenewalStatus = {
  nextChargeAt: null,
  nextChargeAmountCop: null,
  inProgress: false,
  lastFailure: null,
  issue: null,
  cardExpiresBeforeNextCharge: false,
};

/** What HU-BILL-12 needs to show the renewal (plan §2.11), for the token's tenant only. */
export async function getRenewalStatus(
  tenantId: string,
  cfg: { daysBefore: number; retryAfterHours: number } = {
    daysBefore: env.RENEWAL_DAYS_BEFORE,
    retryAfterHours: env.RENEWAL_RETRY_AFTER_HOURS,
  },
): Promise<IRenewalStatus> {
  const sub = await findOneScoped(Subscription, tenantId).lean<SubscriptionLean>().exec();
  if (!sub) return { ...NO_RENEWAL };
  const issue = sub.renewalIssue?.code ?? null;

  const payments = sub.vigenciaHasta
    ? await findScoped(Payment, tenantId, { origin: 'renewal', renewalFor: sub.vigenciaHasta })
        .lean<PaymentLean[]>()
        .exec()
    : [];
  const inProgress = payments.some((p) => p.estado === 'PENDIENTE');

  const lastFailed = payments
    .filter((p) => isFailedPayment(p.estado) && (p.renewalAttempt === 1 || p.renewalAttempt === 2))
    .sort((a, b) => (b.renewalAttempt ?? 0) - (a.renewalAttempt ?? 0))[0];
  let lastFailure: IRenewalStatus['lastFailure'] = null;
  if (lastFailed && (lastFailed.renewalAttempt === 1 || lastFailed.renewalAttempt === 2)) {
    const failedAt = lastFailed.finalizadoEn ?? lastFailed.createdAt;
    const retry = retryAt(failedAt, cfg.retryAfterHours);
    const retryLeft =
      lastFailed.renewalAttempt === 1 &&
      !payments.some((p) => p.renewalAttempt === 2) &&
      sub.vigenciaHasta !== null &&
      retry.getTime() < sub.vigenciaHasta.getTime();
    lastFailure = {
      attempt: lastFailed.renewalAttempt,
      failedAt: failedAt.toISOString(),
      retryAt: retryLeft ? retry.toISOString() : null,
    };
  }

  const scheduled =
    sub.estado === 'activa' && sub.renovacionAutomatica && sub.vigenciaHasta !== null;
  const chargeAt = scheduled && sub.vigenciaHasta ? nextChargeAt(sub.vigenciaHasta, cfg.daysBefore) : null;

  let nextChargeAmountCop: string | null = null;
  if (chargeAt && issue === null && sub.planId && sub.periodo) {
    const price = await resolvePlanPrice(sub.planId.toString(), sub.periodo);
    nextChargeAmountCop = price.ok ? price.totalCop : null;
  }

  let cardExpiresBeforeNextCharge = false;
  if (chargeAt) {
    const card = await getActivePaymentMethod(tenantId);
    cardExpiresBeforeNextCharge = card ? cardExpiresBefore(card.expMonth, card.expYear, chargeAt) : false;
  }

  return {
    nextChargeAt: chargeAt ? chargeAt.toISOString() : null,
    nextChargeAmountCop,
    inProgress,
    lastFailure,
    issue,
    cardExpiresBeforeNextCharge,
  };
}
