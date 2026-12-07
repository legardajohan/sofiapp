import { getTenantStatus } from '../tenant/tenant.service.js';
import { Plan } from '../plan/plan.model.js';
import { obtenerSuscripcion } from './subscription.service.js';
import { buildCatalogPlan, CATALOG_PLAN_SELECT } from './billing-catalog.service.js';
import type { CatalogPlanLean } from './billing-catalog.service.js';
import { computeDaysRemaining } from './billing-plan-rules.js';
import { getRenewalStatus } from './renewal.service.js';
import type { ICatalogPlan, ITenantSubscriptionResponse } from './billing.types.js';

/** Card of the contracted plan; shown even if the plan is no longer active (global catalog, no scope). */
async function findContractedPlan(planId: string): Promise<{ card: ICatalogPlan; name: string } | null> {
  const doc = await Plan.findById(planId).select(CATALOG_PLAN_SELECT).lean<CatalogPlanLean>().exec();
  return doc ? { card: buildCatalogPlan(doc), name: doc.nombre } : null;
}

/** Tenant subscription (lazy read: `sin_plan` without a document) plus the plan card and days left. */
export async function getTenantSubscription(
  tenantId: string,
  now: Date = new Date(),
): Promise<ITenantSubscriptionResponse> {
  const subscription = await obtenerSuscripcion(tenantId);
  // D5: a suspended tenant that paid stays suspended; the admin sees the contact note.
  const pendingReactivation =
    subscription.estado === 'activa' &&
    subscription.origen === 'pago' &&
    (await getTenantStatus(tenantId)) === 'suspendido';
  const contracted = subscription.planId ? await findContractedPlan(subscription.planId) : null;
  return {
    ...subscription,
    planName: contracted?.name ?? null,
    pendingReactivation,
    plan: contracted?.card ?? null,
    daysRemaining: computeDaysRemaining(subscription, now),
    // HU-BILL-04: what the billing screen needs to show the automatic renewal.
    autoRenew: subscription.renovacionAutomatica,
    renewal: await getRenewalStatus(tenantId),
  };
}
