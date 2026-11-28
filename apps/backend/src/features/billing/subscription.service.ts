import mongoose from 'mongoose';
import type { ClientSession, FilterQuery, Types } from 'mongoose';
import type { PeriodoCobro } from '@sofiapp/shared';
import {
  findByIdScoped,
  findOneAndUpdateScoped,
  findOneScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import {
  buildPlanAssignment,
  getTenantStatus,
  promoteTrialTenant,
  writePlanAssignment,
} from '../tenant/tenant.service.js';
import { Payment } from './payment.model.js';
import { Subscription } from './subscription.model.js';
import { computeValidity } from './subscription.validity.js';
import {
  SUSCRIPCION_SIN_PLAN,
  aSubscriptionResponse,
  toAdminSubscriptionResponse,
} from './billing.mappers.js';
import type {
  ActivationOptions,
  IActivationResult,
  IPayment,
  ISubscription,
  ISubscriptionDocument,
  ISubscriptionResponse,
} from './billing.types.js';

const MAX_WRITE_ATTEMPTS = 3;
const CHANGED_WHILE_ACTIVATING = 'La suscripción cambió mientras se activaba; intenta de nuevo.';

type SubscriptionFields = Partial<ISubscription>;
type PaymentLean = IPayment & { _id: Types.ObjectId };

/**
 * Lectura perezosa: un tenant sin documento está `sin_plan` y NO se escribe nada al preguntarlo.
 * Las escrituras de activación viven abajo (HU-BILL-03); marcar `vencida` llega con HT-PAY-03.
 */
export async function obtenerSuscripcion(tenantId: string): Promise<ISubscriptionResponse> {
  const doc = await findOneScoped(Subscription, tenantId).lean<ISubscription>().exec();
  return doc ? aSubscriptionResponse(doc) : { ...SUSCRIPCION_SIN_PLAN };
}

interface IActivationWrite {
  outcome: IActivationResult['outcome'];
  subscription: ISubscription;
}

/**
 * Compare-and-set over the snapshot that was read, with upsert for the lazy read (no document =
 * `sin_plan`). `build` receives the fresh snapshot on each attempt and returns the fields to write,
 * or `null` when the payment was already applied (D2). Retries up to 3 times when someone else wrote
 * in between (CAS miss or the unique `{ tenantId }` index on the upsert).
 */
async function writeSubscriptionActivation(
  tenantId: string,
  session: ClientSession,
  build: (current: ISubscription | null) => SubscriptionFields | null,
): Promise<IActivationWrite> {
  for (let attempt = 1; attempt <= MAX_WRITE_ATTEMPTS; attempt += 1) {
    const current = await findOneScoped(Subscription, tenantId)
      .session(session)
      .lean<ISubscription>()
      .exec();
    const fields = build(current);
    if (fields === null) {
      if (!current) throw new AppError(CHANGED_WHILE_ACTIVATING, 409);
      return { outcome: 'already_applied', subscription: current };
    }

    const filter: FilterQuery<ISubscriptionDocument> =
      current === null
        ? {}
        : {
            estado: current.estado,
            vigenciaHasta: current.vigenciaHasta,
            ultimoPagoId: current.ultimoPagoId,
          };
    try {
      const written = await findOneAndUpdateScoped<ISubscriptionDocument>(
        Subscription,
        tenantId,
        filter,
        { $set: fields },
        { new: true, upsert: current === null, session },
      )
        .lean<ISubscription>()
        .exec();
      if (written) return { outcome: 'activated', subscription: written };
    } catch (err) {
      if ((err as { code?: number } | null)?.code !== 11000) throw err;
    }
  }
  throw new AppError(CHANGED_WHILE_ACTIVATING, 409);
}

/**
 * Activation by an approved payment (D1). Always runs inside the caller's session, in the same
 * transaction as the payment transition. Plan, version and period are the payment's snapshot.
 * Idempotent by `ultimoPagoId` (D2).
 */
export async function activateSubscriptionFromPayment(
  tenantId: string,
  paymentId: string,
  options: ActivationOptions,
): Promise<IActivationResult> {
  const { session, assignment } = options;
  const now = options.now ?? new Date();

  const payment = await findByIdScoped(Payment, tenantId, paymentId)
    .session(session)
    .lean<PaymentLean>()
    .exec();
  if (!payment) throw new AppError('Pago no encontrado', 404);
  if (payment.estado !== 'APROBADO') throw new AppError('El pago no está aprobado', 409);

  const write = await writeSubscriptionActivation(tenantId, session, (current) => {
    if (current?.ultimoPagoId?.toString() === paymentId) return null;
    return {
      estado: 'activa',
      planId: payment.planId,
      planVersion: payment.planVersion,
      periodo: payment.periodo,
      ...computeValidity(current, payment.periodo, now),
      origen: 'pago',
      ultimoPagoId: payment._id,
      activatedBy: null,
      activatedAt: now,
    };
  });

  if (write.outcome === 'already_applied') {
    return {
      outcome: 'already_applied',
      subscription: toAdminSubscriptionResponse(write.subscription),
      tenantStatus: await getTenantStatus(tenantId, { session }),
    };
  }

  await writePlanAssignment(tenantId, assignment, { session });
  const tenantStatus = await promoteTrialTenant(tenantId, { session });

  logger.info('billing: subscription activated', { tenantId, paymentId, origin: 'pago' });
  if (tenantStatus === 'suspendido') {
    logger.warn('billing: payment approved on a suspended tenant', {
      tenantId,
      paymentId,
      origin: 'pago',
    });
  }
  return {
    outcome: 'activated',
    subscription: toAdminSubscriptionResponse(write.subscription),
    tenantStatus,
  };
}

/**
 * Manual activation by the superadmin: plan + period, same validity rule as a payment, no invoice.
 * The period needs no price (it is not a charge, D4). Opens its own transaction. `tenantId` is the
 * `:id` of the superadmin route (documented cross-tenant exception).
 */
export async function activateSubscriptionManually(
  tenantId: string,
  planId: string,
  period: PeriodoCobro,
  actorId: string,
): Promise<IActivationResult> {
  await getTenantStatus(tenantId);
  const assignment = await buildPlanAssignment(planId, { requireActive: true });
  const now = new Date();

  const session = await mongoose.startSession();
  try {
    let result: IActivationResult | undefined;
    await session.withTransaction(async () => {
      const write = await writeSubscriptionActivation(tenantId, session, (current) => ({
        estado: 'activa',
        planId: new mongoose.Types.ObjectId(planId),
        planVersion: assignment.planVersion,
        periodo: period,
        ...computeValidity(current, period, now),
        origen: 'manual',
        activatedBy: new mongoose.Types.ObjectId(actorId),
        activatedAt: now,
      }));
      await writePlanAssignment(tenantId, assignment, { session });
      const tenantStatus = await promoteTrialTenant(tenantId, { session });
      result = {
        outcome: write.outcome,
        subscription: toAdminSubscriptionResponse(write.subscription),
        tenantStatus,
      };
    });
    if (!result) throw new AppError('No se pudo activar la suscripción.', 500);
    logger.info('billing: subscription activated', { tenantId, origin: 'manual', actorId });
    return result;
  } finally {
    await session.endSession();
  }
}
