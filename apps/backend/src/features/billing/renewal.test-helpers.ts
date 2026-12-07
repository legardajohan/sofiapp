import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { findOneAndUpdateScoped } from '../../repositories/base.repository.js';
import { saveFiscalProfile } from './billing-fiscal-profile.service.js';
import { createPayablePlan, createTenantWithPrincipal, stub, validProfile } from './billing.test-helpers.js';
import { savePaymentMethod } from './payment-method.service.js';
import { Subscription } from './subscription.model.js';
import type { IPaymentMethodResponse } from './billing.types.js';

// HU-BILL-04 test utilities. Not a test.

export const DAY_MS = 86_400_000;
export const ACTOR_IP = '203.0.113.20';

export interface RenewalTenant {
  tenantId: string;
  principalId: string;
  token: string;
  planId: string;
}

export function saveCard(
  tenantId: string,
  principalId: string,
  cardToken = 'tok_test_card_ok',
): Promise<IPaymentMethodResponse> {
  return savePaymentMethod(
    tenantId,
    { userId: principalId, ip: ACTOR_IP },
    { cardToken, recurringAuthorizationVersion: env.LEGAL_RECURRING_VERSION },
    { sleep: () => Promise.resolve() },
  );
}

/** Writes an `activa` subscription from a payment, mensual, expiring at `vigenciaHasta`. */
export async function setActiveSubscription(
  tenantId: string,
  planId: string,
  vigenciaHasta: Date,
  extra: { renovacionAutomatica?: boolean; periodo?: 'mensual' | 'trimestral' } = {},
): Promise<string> {
  const sub = await findOneAndUpdateScoped(
    Subscription,
    tenantId,
    {},
    {
      $set: {
        estado: 'activa',
        planId: new Types.ObjectId(planId),
        planVersion: 1,
        periodo: extra.periodo ?? 'mensual',
        vigenciaDesde: new Date(vigenciaHasta.getTime() - 30 * DAY_MS),
        vigenciaHasta,
        origen: 'pago',
        renovacionAutomatica: extra.renovacionAutomatica ?? false,
      },
    },
    { upsert: true, new: true },
  )
    .lean<{ _id: Types.ObjectId }>()
    .exec();
  if (!sub) throw new Error('subscription not written');
  return sub._id.toString();
}

/**
 * A tenant ready to renew: principal, complete fiscal profile, a priced plan, an active subscription
 * expiring at `vigenciaHasta`, a saved card and (by default) the switch on.
 */
export async function renewalReadyTenant(
  vigenciaHasta: Date,
  opts: { card?: boolean; autoRenew?: boolean; prices?: Record<string, string> } = {},
): Promise<RenewalTenant> {
  const { tenantId, principalId, token } = await createTenantWithPrincipal();
  await saveFiscalProfile(tenantId, validProfile());
  const planId = await createPayablePlan(undefined, opts.prices);
  await setActiveSubscription(tenantId, planId, vigenciaHasta, {
    renovacionAutomatica: opts.autoRenew ?? true,
  });
  if (opts.card ?? true) await saveCard(tenantId, principalId);
  return { tenantId, principalId, token, planId };
}

export function resetStub(): void {
  const s = stub();
  s.resetPaymentSources();
}
