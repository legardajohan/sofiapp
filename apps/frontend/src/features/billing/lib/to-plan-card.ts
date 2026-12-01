import type { PlanCardData, PlanCardPrice } from '@/components/billing';
import { PERIODOS_COBRO } from '@sofiapp/shared';
import type { ICatalogPlan, PeriodoCobro } from '../types/index.js';

/** Tenant catalog plan -> neutral model of the shared `PlanCard` (same six capabilities as the superadmin card). */
export function catalogPlanToCardData(plan: ICatalogPlan): PlanCardData {
  const prices: Partial<Record<PeriodoCobro, PlanCardPrice>> = {};
  for (const period of PERIODOS_COBRO) {
    const price = plan.prices[period];
    if (!price) continue;
    prices[period] = {
      totalCop: price.totalCop,
      monthlyEquivalentCop: period === 'mensual' ? null : price.monthlyEquivalentCop,
      savingsPct: price.savingsPct,
    };
  }
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    featured: plan.featured,
    prices,
    capabilities: {
      users: plan.limits.users,
      admins: plan.limits.admins,
      messagesPerMonth: plan.limits.messagesPerMonth,
      leads: plan.limits.leads,
      campaignsPerMonth: plan.limits.campaignsPerMonth,
      ...(plan.profileCount > 0 ? { profiles: plan.profileCount } : {}),
    },
  };
}
