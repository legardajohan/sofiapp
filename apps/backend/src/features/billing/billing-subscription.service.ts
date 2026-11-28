import { Plan } from '../plan/plan.model.js';
import { obtenerSuscripcion } from './subscription.service.js';
import type { ITenantSubscriptionResponse } from './billing.types.js';

/** Tenant subscription (lazy read: `sin_plan` without a document) plus the plan name. */
export async function getTenantSubscription(tenantId: string): Promise<ITenantSubscriptionResponse> {
  const subscription = await obtenerSuscripcion(tenantId);
  if (!subscription.planId) return { ...subscription, planName: null };
  const plan = await Plan.findById(subscription.planId).select('nombre').lean<{ nombre: string }>().exec();
  return { ...subscription, planName: plan?.nombre ?? null };
}
