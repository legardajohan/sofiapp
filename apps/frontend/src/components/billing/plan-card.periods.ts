import { PERIODOS_COBRO, type PeriodoCobro } from '@sofiapp/shared';
import type { PlanCardData } from './plan-card.types.js';

export const PERIOD_TEXT: Record<PeriodoCobro, { label: string; perUnit: string }> = {
  mensual: { label: 'Mensual', perUnit: '/ mes' },
  trimestral: { label: 'Trimestral', perUnit: '/ trimestre' },
  semestral: { label: 'Semestral', perUnit: '/ semestre' },
  anual: { label: 'Anual', perUnit: '/ año' },
};

/** Periods that have a price, in presentation order (monthly to annual). */
export function availablePeriods(prices: PlanCardData['prices']): PeriodoCobro[] {
  return PERIODOS_COBRO.filter((period) => prices[period] !== undefined);
}

/** `defaultPeriod` if it has a price, else the first period with a price, else null. */
export function resolveInitialPeriod(
  prices: PlanCardData['prices'],
  defaultPeriod?: PeriodoCobro,
): PeriodoCobro | null {
  const available = availablePeriods(prices);
  if (defaultPeriod !== undefined && available.includes(defaultPeriod)) return defaultPeriod;
  return available[0] ?? null;
}
