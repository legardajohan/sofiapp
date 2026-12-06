import type { PeriodoCobro } from '../../billing/types/index.js';
import type { EstadoTenant } from '../../admin-tenants/types/index.js';

/** Mirror of `IRevenueOverview` from the backend (HU-SAAS-07). Money travels as strings (ADR 0005). */

export type PaymentOrigin = 'checkout' | 'renewal';
export type RenewalIssueCode = 'price_missing' | 'plan_inactive';
export type InvoiceAgeBucket = 'under24h' | 'from24hTo72h' | 'over72h';

export interface TenantRenewalRow {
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

export interface RevenueList {
  total: number;
  items: TenantRenewalRow[];
}

export interface MoneyCount {
  count: number;
  amountCop: string;
}

export interface RevenueOverview {
  generatedAt: string;
  month: { label: string; timeZone: string; from: string; to: string };
  mrr: {
    totalCop: string;
    baseCop: string;
    subscriptions: number;
    byPeriod: Record<PeriodoCobro, number>;
  };
  monthCharges: {
    approved: MoneyCount & { byOrigin: Record<PaymentOrigin, MoneyCount> };
    declined: number;
    errored: number;
  };
  manualActivations: { active: number };
  subscriptions: { active: number; expired: number; noPlan: number };
  expiringSoon: RevenueList & { days: number; withAutoRenew: number };
  expired: RevenueList;
  noPlan: RevenueList;
  pendingInvoices: {
    count: number;
    totalAmountCop: string;
    oldestAgeHours: number | null;
    byAge: Record<InvoiceAgeBucket, number>;
  };
}
