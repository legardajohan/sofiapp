import type { PlanPeriodSelection } from '@/components/billing';
import { PERIODOS_COBRO } from '@sofiapp/shared';
import type { ICatalogPlan, ISubscription } from '../types/index.js';

export const DOWNGRADE_REASON = 'Contáctanos para bajar de plan';

/** `activa` and `vigenciaHasta > now` (mirror of the backend rule; the backend decides). */
export function isCurrent(subscription: ISubscription, now: Date = new Date()): boolean {
  return (
    subscription.estado === 'activa' &&
    subscription.vigenciaHasta !== null &&
    new Date(subscription.vigenciaHasta).getTime() > now.getTime()
  );
}

/** planId -> reason, for the catalog plans of a lower tier than the current one (only while current). */
export function lowerTierReasons(
  plans: ICatalogPlan[],
  subscription: ISubscription | undefined,
  now: Date = new Date(),
): Partial<Record<string, string>> {
  const currentTier = subscription && isCurrent(subscription, now) ? subscription.plan?.tier : null;
  if (typeof currentTier !== 'number') return {};
  const reasons: Partial<Record<string, string>> = {};
  for (const plan of plans) {
    if (typeof plan.tier === 'number' && plan.tier < currentTier) reasons[plan.id] = DOWNGRADE_REASON;
  }
  return reasons;
}

/** Some catalog plan has a higher tier than the contracted one. */
export function canUpgrade(plans: ICatalogPlan[], subscription: ISubscription): boolean {
  const currentTier = subscription.plan?.tier;
  if (typeof currentTier !== 'number') return false;
  return plans.some((plan) => typeof plan.tier === 'number' && plan.tier > currentTier);
}

/**
 * Plan and period of the current subscription if the plan is still payable: its contracted period,
 * or the first one with a price. `null` when it is not in the catalog (then «Renovar» is hidden).
 */
export function renewableSelection(
  plans: ICatalogPlan[],
  subscription: ISubscription,
): PlanPeriodSelection | null {
  const plan = plans.find((candidate) => candidate.id === subscription.planId);
  if (!plan) return null;
  const contracted = subscription.periodo;
  if (contracted && plan.prices[contracted]) return { planId: plan.id, period: contracted };
  const first = PERIODOS_COBRO.find((period) => plan.prices[period] !== undefined);
  return first ? { planId: plan.id, period: first } : null;
}
