import type { PeriodoCobro } from '@sofiapp/shared';
import type { PlanCardData } from './plan-card.types.js';

/**
 * Keeps only one period's price. With a single period the `PlanCard` shows fixed text instead of the
 * period selector, which is what «Cambiar plan» needs: the period is not chosen there.
 */
export function restrictToPeriod(card: PlanCardData, period: PeriodoCobro | null): PlanCardData {
  const price = period === null ? undefined : card.prices[period];
  return { ...card, prices: period !== null && price ? { [period]: price } : {} };
}
