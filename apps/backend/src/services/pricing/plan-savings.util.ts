import { Decimal } from 'decimal.js';
import { MESES_POR_PERIODO_COBRO, PERIODOS_COBRO, type PeriodoCobro } from '@sofiapp/shared';
import type { IPreciosPlan, PlanSavingsResponse } from '../../features/plan/plan.types.js';

/**
 * Savings of paying a period upfront versus paying the monthly price every month (ADR 0024 §3).
 * Pure; `decimal.js` only, no floats until the final integer. `null` when there is nothing to show.
 */
export function computeSavingsPct(
  period: PeriodoCobro,
  periodPrice: Decimal | null,
  monthlyPrice: Decimal | null,
): number | null {
  if (period === 'mensual' || !periodPrice || !monthlyPrice || monthlyPrice.lte(0)) return null;
  const full = monthlyPrice.times(MESES_POR_PERIODO_COBRO[period]);
  const pct = new Decimal(1).minus(periodPrice.div(full)).times(100).floor();
  return pct.lte(0) ? null : pct.toNumber();
}

function toDecimal(value: { toString(): string } | null | undefined): Decimal | null {
  if (value === undefined || value === null) return null;
  return new Decimal(value.toString());
}

/** Savings for the 4 periods from the legacy `precios` (Decimal128) map. */
export function computePlanSavings(precios: IPreciosPlan | undefined): PlanSavingsResponse {
  const monthly = toDecimal(precios?.mensual);
  const out = {} as PlanSavingsResponse;
  for (const period of PERIODOS_COBRO) {
    out[period] = computeSavingsPct(period, toDecimal(precios?.[period]), monthly);
  }
  return out;
}
