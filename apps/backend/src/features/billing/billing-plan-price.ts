import type { PeriodoCobro } from '@sofiapp/shared';
import { aCentavos } from '../../services/pricing/money.util.js';
import { Plan } from '../plan/plan.model.js';
import type { RenewalIssueCode } from './billing.types.js';

export type PlanPriceResult =
  | {
      ok: true;
      planVersion: number;
      /** COP with VAT, as stored on the plan (ADR 0005: string). */
      totalCop: string;
      amountInCents: number;
      tier: number | undefined;
    }
  | { ok: false; reason: RenewalIssueCode };

interface PricedPlanLean {
  activo?: boolean;
  numeroVersion?: number;
  tier?: number;
  precios?: Partial<Record<PeriodoCobro, { toString(): string } | null>>;
}

/**
 * Current price of a plan for a period (HU-BILL-04, shared with `createAttempt`). The amount ALWAYS
 * comes from the plan, never from a client. `Plan` is a global catalog: it takes no scope.
 */
export async function resolvePlanPrice(planId: string, period: PeriodoCobro): Promise<PlanPriceResult> {
  const plan = await Plan.findById(planId)
    .select('activo numeroVersion tier precios')
    .lean<PricedPlanLean>()
    .exec();
  if (!plan || plan.activo !== true) return { ok: false, reason: 'plan_inactive' };
  const price = plan.precios?.[period];
  if (price === undefined || price === null) return { ok: false, reason: 'price_missing' };
  const totalCop = price.toString();
  return {
    ok: true,
    planVersion: plan.numeroVersion ?? 1,
    totalCop,
    amountInCents: aCentavos(totalCop),
    tier: plan.tier,
  };
}
