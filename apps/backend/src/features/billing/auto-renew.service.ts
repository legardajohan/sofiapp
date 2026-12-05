import mongoose from 'mongoose';
import { findOneAndUpdateScoped } from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { getFiscalSnapshot } from './billing-fiscal-profile.service.js';
import { getTenantSubscription } from './billing-subscription.service.js';
import { getActivePaymentMethod } from './payment-method.service.js';
import { Subscription } from './subscription.model.js';
import type { ITenantSubscriptionResponse } from './billing.types.js';

/**
 * The automatic-renewal switch (HU-BILL-04, ADR 0026 §5). Turning it on needs an active card, a
 * contracted plan and a complete fiscal profile (the renewal invoice needs it). The card check and
 * the write share a transaction: a concurrent card DELETE also writes the subscription, so one of
 * the two aborts with a write conflict and is retried with the fresh read.
 */
export async function setAutoRenew(
  tenantId: string,
  enabled: boolean,
): Promise<ITenantSubscriptionResponse> {
  if (!enabled) {
    await findOneAndUpdateScoped(
      Subscription,
      tenantId,
      {},
      { $set: { renovacionAutomatica: false } },
    ).exec();
    return getTenantSubscription(tenantId);
  }

  if (!(await getFiscalSnapshot(tenantId))) {
    throw new AppError('Completa tus datos de facturación para activar el cobro automático', 409);
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (!(await getActivePaymentMethod(tenantId, session))) {
        throw new AppError('Guarda una tarjeta para activar el cobro automático', 409);
      }
      const updated = await findOneAndUpdateScoped(
        Subscription,
        tenantId,
        { estado: { $ne: 'sin_plan' }, planId: { $ne: null } },
        { $set: { renovacionAutomatica: true } },
        { new: true, session },
      ).exec();
      if (!updated) throw new AppError('Necesitas un plan para activar el cobro automático', 409);
    });
  } finally {
    await session.endSession();
  }
  return getTenantSubscription(tenantId);
}
