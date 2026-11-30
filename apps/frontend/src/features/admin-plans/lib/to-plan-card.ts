import type { PlanCardData, PlanCardPrice } from '@/components/billing';
import { monthlyEquivalentCop } from '../pricing.js';
import { PERIODOS_COBRO, type IPlan, type PeriodoCobro } from '../types/index.js';

/** Legacy superadmin `IPlan` (Spanish fields) -> neutral model of the shared `PlanCard`. */
export function adminPlanToCardData(plan: IPlan): PlanCardData {
  const prices: Partial<Record<PeriodoCobro, PlanCardPrice>> = {};
  for (const period of PERIODOS_COBRO) {
    const total = plan.precios[period];
    if (total === null) continue;
    prices[period] = {
      totalCop: total,
      monthlyEquivalentCop: period === 'mensual' ? null : monthlyEquivalentCop(total, period),
      savingsPct: plan.savingsPct?.[period] ?? null,
    };
  }

  const limits = plan.limites;
  const profiles = plan.perfilesPermitidos?.length;
  return {
    id: plan._id,
    name: plan.nombre,
    description: plan.descripcion ?? null,
    featured: plan.featured,
    prices,
    capabilities: {
      users: limits?.usuarios,
      admins: limits?.administradores,
      messagesPerMonth: limits?.mensajesMes,
      leads: limits?.leads,
      campaignsPerMonth: limits?.campanasMes,
      profiles: profiles ? profiles : undefined,
    },
  };
}
