import { Decimal } from 'decimal.js';
import { MESES_POR_PERIODO_COBRO, PERIODOS_COBRO } from '@sofiapp/shared';
import { Plan } from '../plan/plan.model.js';
import type { IPlan } from '../plan/plan.types.js';
import { desglosarIva, redondearComercial } from '../../services/pricing/money.util.js';
import { comparePlansByTier } from '../plan/plan.sort.js';
import { computeSavingsPct } from '../../services/pricing/plan-savings.util.js';
import { toCatalogPlan } from './billing.mappers.js';
import type { ICatalogPlan } from './billing.types.js';

type PlanLean = IPlan & { _id: { toString(): string } };

/**
 * Payable plans (active and with at least one price). `Plan` is a GLOBAL catalog (no `tenantId`),
 * so it takes no scope. The backend computes the breakdown; the frontend only formats it (ADR 0005 §3).
 */
export async function listPayablePlans(): Promise<ICatalogPlan[]> {
  const plans = await Plan.find({ activo: true })
    .select('nombre descripcion limites precios tier featured')
    .lean<PlanLean[]>()
    .exec();

  const out: ICatalogPlan[] = [];
  for (const plan of plans.sort(comparePlansByTier)) {
    const rawMonthly = plan.precios?.mensual;
    const monthly = rawMonthly ? new Decimal(rawMonthly.toString()) : null;
    const prices: ICatalogPlan['prices'] = {};
    for (const period of PERIODOS_COBRO) {
      const raw = plan.precios?.[period];
      if (raw === undefined || raw === null) continue;
      const total = new Decimal(raw.toString());
      if (total.lte(0)) continue;
      const totalCop = total.toFixed(2);
      const { baseCop, ivaCop } = desglosarIva(totalCop);
      prices[period] = {
        totalCop,
        baseCop,
        vatCop: ivaCop,
        monthlyEquivalentCop: redondearComercial(total.div(MESES_POR_PERIODO_COBRO[period])).toFixed(2),
        savingsPct: computeSavingsPct(period, total, monthly),
      };
    }
    if (Object.keys(prices).length === 0) continue;
    out.push(toCatalogPlan(plan, prices));
  }
  return out;
}
