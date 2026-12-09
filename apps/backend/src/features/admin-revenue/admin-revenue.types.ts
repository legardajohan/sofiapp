import type { PeriodoCobro } from '@sofiapp/shared';
import type { PaymentOrigin, RenewalIssueCode } from '../billing/billing.types.js';
import type { EstadoTenant } from '../tenant/tenant.types.js';

export const EXPIRING_SOON_DAYS = 7;
export const REVENUE_LIST_LIMIT = 50;
export const REVENUE_TIME_ZONE = 'America/Bogota';
/** Colombia has no DST: fixed UTC-5. */
export const BOGOTA_UTC_OFFSET_HOURS = -5;

export type RenewalBucket = 'expiringSoon' | 'expired' | 'noPlan' | 'current';
export type InvoiceAgeBucket = 'under24h' | 'from24hTo72h' | 'over72h';

export interface ITenantRenewalRow {
  tenantId: string;
  name: string;
  slug: string;
  tenantStatus: EstadoTenant;
  plan: { id: string; name: string } | null;
  period: PeriodoCobro | null;
  validUntil: string | null;
  autoRenew: boolean;
  renewalIssue: RenewalIssueCode | null;
}

export interface IRevenueList {
  total: number;
  items: ITenantRenewalRow[];
}

export interface IMoneyCount {
  count: number;
  amountCop: string;
}

export interface IRevenueOverview {
  generatedAt: string;
  month: { label: string; timeZone: typeof REVENUE_TIME_ZONE; from: string; to: string };
  mrr: {
    totalCop: string;
    baseCop: string;
    subscriptions: number;
    byPeriod: Record<PeriodoCobro, number>;
  };
  monthCharges: {
    approved: IMoneyCount & { byOrigin: Record<PaymentOrigin, IMoneyCount> };
    declined: number;
    errored: number;
  };
  manualActivations: { active: number };
  subscriptions: { active: number; expired: number; noPlan: number };
  expiringSoon: IRevenueList & { days: number; withAutoRenew: number };
  expired: IRevenueList;
  noPlan: IRevenueList;
  pendingInvoices: {
    count: number;
    totalAmountCop: string;
    oldestAgeHours: number | null;
    byAge: Record<InvoiceAgeBucket, number>;
  };
}

/** Input of the pure MRR step: one per current paid subscription, already joined with its payment. */
export interface IMrrInput {
  period: PeriodoCobro;
  totalCop: string;
  baseCop: string;
}

/** Subscription fields the pure classifier needs. */
export interface IClassifiableSubscription {
  estado: import('@sofiapp/shared').EstadoSuscripcion;
  vigenciaHasta: Date | null;
}
