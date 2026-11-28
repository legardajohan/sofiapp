import { getTenantStatus } from '../tenant/tenant.service.js';
import { Plan } from '../plan/plan.model.js';
import { obtenerSuscripcion } from './subscription.service.js';
import type { ITenantSubscriptionResponse } from './billing.types.js';

/** Tenant subscription (lazy read: `sin_plan` without a document) plus the plan name. */
export async function getTenantSubscription(tenantId: string): Promise<ITenantSubscriptionResponse> {
  const subscription = await obtenerSuscripcion(tenantId);
  // D5: a suspended tenant that paid stays suspended; the admin sees the contact note.
  const pendingReactivation =
    subscription.estado === 'activa' &&
    subscription.origen === 'pago' &&
    (await getTenantStatus(tenantId)) === 'suspendido';
  if (!subscription.planId) return { ...subscription, planName: null, pendingReactivation };
  const plan = await Plan.findById(subscription.planId).select('nombre').lean<{ nombre: string }>().exec();
  return { ...subscription, planName: plan?.nombre ?? null, pendingReactivation };
}
