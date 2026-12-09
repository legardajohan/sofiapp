import type { Types } from 'mongoose';
import { Decimal } from 'decimal.js';
import type { EstadoSuscripcion, PeriodoCobro } from '@sofiapp/shared';
import { Tenant } from '../tenant/tenant.model.js';
import type { EstadoTenant } from '../tenant/tenant.types.js';
import { Plan } from '../plan/plan.model.js';
import { Subscription } from '../billing/subscription.model.js';
import { Payment } from '../billing/payment.model.js';
import { Invoice } from '../invoicing/invoice.model.js';
import { computeAgeHours } from '../invoicing/invoice.mappers.js';
import type { PaymentOrigin, RenewalIssueCode } from '../billing/billing.types.js';
import {
  classifySubscription,
  bogotaMonthRange,
  computeMrr,
  invoiceAgeBucket,
  sortRenewalRows,
  type IRenewalSortable,
} from './admin-revenue.rules.js';
import {
  EXPIRING_SOON_DAYS,
  REVENUE_LIST_LIMIT,
  REVENUE_TIME_ZONE,
  type IMoneyCount,
  type IMrrInput,
  type InvoiceAgeBucket,
  type IRevenueList,
  type IRevenueOverview,
  type RenewalBucket,
} from './admin-revenue.types.js';

/*
 * Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): this is the ONLY file of the
 * feature that reads models without `*Scoped`. The superadmin has no tenant and the panel covers all
 * of them. Aggregates only, minimal projections, read-only. Never read contact, tax id, fiscal data,
 * buyer, acceptances, card data or payment references.
 */

interface TenantLean {
  _id: Types.ObjectId;
  nombre: string;
  slug: string;
  estado: EstadoTenant;
  createdAt: Date;
}

interface SubscriptionLean {
  tenantId: Types.ObjectId;
  estado: EstadoSuscripcion;
  planId?: Types.ObjectId | null;
  periodo?: PeriodoCobro | null;
  vigenciaHasta?: Date | null;
  origen?: 'pago' | 'manual' | null;
  ultimoPagoId?: Types.ObjectId | null;
  renovacionAutomatica?: boolean;
  renewalIssue?: { code: RenewalIssueCode } | null;
}

interface PaymentMrrLean {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  periodo: PeriodoCobro;
  precio: { totalCop: { toString(): string }; baseCop: { toString(): string } };
}

interface ChargeGroup {
  _id: { estado: 'APROBADO' | 'RECHAZADO' | 'ERROR'; origin: PaymentOrigin };
  count: number;
  amount: { toString(): string } | null;
}

interface InvoiceTotals {
  count: number;
  total: { toString(): string } | null;
  oldest: Date | null;
}

const money = (value: Decimal): string => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);

function toRenewalRow(
  tenant: TenantLean,
  sub: SubscriptionLean | null,
  planNames: ReadonlyMap<string, string>,
): IRenewalSortable {
  const planId = sub?.planId ? sub.planId.toString() : null;
  return {
    tenantId: tenant._id.toString(),
    name: tenant.nombre,
    slug: tenant.slug,
    tenantStatus: tenant.estado,
    plan: planId ? { id: planId, name: planNames.get(planId) ?? '—' } : null,
    period: sub?.periodo ?? null,
    validUntil: sub?.vigenciaHasta ? sub.vigenciaHasta.toISOString() : null,
    autoRenew: sub?.renovacionAutomatica ?? false,
    renewalIssue: sub?.renewalIssue?.code ?? null,
    tenantCreatedAt: tenant.createdAt,
  };
}

function toList(
  bucket: 'expiringSoon' | 'expired' | 'noPlan',
  rows: readonly IRenewalSortable[],
): IRevenueList {
  const items = sortRenewalRows(bucket, rows)
    .slice(0, REVENUE_LIST_LIMIT)
    .map(({ tenantCreatedAt: _tenantCreatedAt, ...row }) => row);
  return { total: rows.length, items };
}

async function readTenants(): Promise<TenantLean[]> {
  // Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.
  return Tenant.find({}).select('nombre slug estado createdAt').lean<TenantLean[]>();
}

async function readSubscriptions(): Promise<SubscriptionLean[]> {
  // Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.
  return Subscription.find({})
    .select(
      'tenantId estado planId periodo vigenciaHasta origen ultimoPagoId renovacionAutomatica renewalIssue.code',
    )
    .lean<SubscriptionLean[]>();
}

async function readPlanNames(planIds: readonly Types.ObjectId[]): Promise<Map<string, string>> {
  if (planIds.length === 0) return new Map();
  // Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.
  const plans = await Plan.find({ _id: { $in: planIds } })
    .select('nombre')
    .lean<{ _id: Types.ObjectId; nombre: string }[]>();
  return new Map(plans.map((p) => [p._id.toString(), p.nombre]));
}

async function readLastPayments(ids: readonly Types.ObjectId[]): Promise<Map<string, PaymentMrrLean>> {
  if (ids.length === 0) return new Map();
  // Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.
  const payments = await Payment.find({ _id: { $in: ids }, estado: 'APROBADO' })
    .select('tenantId periodo precio.totalCop precio.baseCop')
    .lean<PaymentMrrLean[]>();
  return new Map(payments.map((p) => [p._id.toString(), p]));
}

async function readMonthCharges(from: Date, to: Date): Promise<ChargeGroup[]> {
  // Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.
  return Payment.aggregate<ChargeGroup>([
    {
      $match: {
        finalizadoEn: { $gte: from, $lt: to },
        estado: { $in: ['APROBADO', 'RECHAZADO', 'ERROR'] },
      },
    },
    {
      $group: {
        _id: { estado: '$estado', origin: { $ifNull: ['$origin', 'checkout'] } },
        count: { $sum: 1 },
        amount: { $sum: '$precio.totalCop' },
      },
    },
  ]);
}

async function readPendingInvoices(now: Date): Promise<IRevenueOverview['pendingInvoices']> {
  // Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.
  const [totals] = await Invoice.aggregate<InvoiceTotals>([
    { $match: { status: 'pending_issue' } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        total: { $sum: '$totalAmount' },
        oldest: { $min: '$createdAt' },
      },
    },
  ]);
  // Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.
  const dates = await Invoice.find({ status: 'pending_issue' })
    .select('createdAt')
    .lean<{ createdAt: Date }[]>();
  const byAge: Record<InvoiceAgeBucket, number> = { under24h: 0, from24hTo72h: 0, over72h: 0 };
  for (const { createdAt } of dates) byAge[invoiceAgeBucket(computeAgeHours(createdAt, now))] += 1;
  return {
    count: totals?.count ?? 0,
    totalAmountCop: money(new Decimal(totals?.total?.toString() ?? 0)),
    oldestAgeHours: totals?.oldest ? computeAgeHours(totals.oldest, now) : null,
    byAge,
  };
}

function foldMonthCharges(groups: readonly ChargeGroup[]): IRevenueOverview['monthCharges'] {
  const sums: Record<PaymentOrigin, { count: number; amount: Decimal }> = {
    checkout: { count: 0, amount: new Decimal(0) },
    renewal: { count: 0, amount: new Decimal(0) },
  };
  let declined = 0;
  let errored = 0;
  for (const g of groups) {
    if (g._id.estado === 'RECHAZADO') declined += g.count;
    else if (g._id.estado === 'ERROR') errored += g.count;
    else {
      const bucket = sums[g._id.origin];
      bucket.count += g.count;
      bucket.amount = bucket.amount.plus(g.amount?.toString() ?? 0);
    }
  }
  const asMoney = (b: { count: number; amount: Decimal }): IMoneyCount => ({
    count: b.count,
    amountCop: money(b.amount),
  });
  return {
    approved: {
      count: sums.checkout.count + sums.renewal.count,
      amountCop: money(sums.checkout.amount.plus(sums.renewal.amount)),
      byOrigin: { checkout: asMoney(sums.checkout), renewal: asMoney(sums.renewal) },
    },
    declined,
    errored,
  };
}

export async function getRevenueOverview(now: Date = new Date()): Promise<IRevenueOverview> {
  const month = bogotaMonthRange(now);
  const [tenants, rawSubs, charges, pendingInvoices] = await Promise.all([
    readTenants(),
    readSubscriptions(),
    readMonthCharges(month.from, month.to),
    readPendingInvoices(now),
  ]);

  const tenantIds = new Set(tenants.map((t) => t._id.toString()));
  // Orphan subscriptions (tenant deleted) are dropped.
  const subs = new Map(
    rawSubs.filter((s) => tenantIds.has(s.tenantId.toString())).map((s) => [s.tenantId.toString(), s]),
  );

  const classified = tenants.map((tenant) => {
    const sub = subs.get(tenant._id.toString()) ?? null;
    const bucket = classifySubscription(
      sub ? { estado: sub.estado, vigenciaHasta: sub.vigenciaHasta ?? null } : null,
      now,
    );
    return { tenant, sub, bucket };
  });
  const isCurrent = (b: RenewalBucket): boolean => b === 'current' || b === 'expiringSoon';

  const paidIds = classified
    .filter((c) => isCurrent(c.bucket) && c.sub?.origen === 'pago' && c.sub.ultimoPagoId)
    .map((c) => c.sub!.ultimoPagoId!);
  const planIds = [...new Map(
    rawSubs.filter((s) => s.planId).map((s) => [s.planId!.toString(), s.planId!]),
  ).values()];
  const [planNames, payments] = await Promise.all([readPlanNames(planIds), readLastPayments(paidIds)]);

  const mrrInputs: IMrrInput[] = [];
  for (const { tenant, sub, bucket } of classified) {
    if (!isCurrent(bucket) || sub?.origen !== 'pago' || !sub.ultimoPagoId) continue;
    const payment = payments.get(sub.ultimoPagoId.toString());
    // Defense: a payment of another tenant never counts.
    if (!payment || payment.tenantId.toString() !== tenant._id.toString()) continue;
    mrrInputs.push({
      period: payment.periodo,
      totalCop: payment.precio.totalCop.toString(),
      baseCop: payment.precio.baseCop.toString(),
    });
  }

  const rowsOf = (wanted: RenewalBucket): IRenewalSortable[] =>
    classified.filter((c) => c.bucket === wanted).map((c) => toRenewalRow(c.tenant, c.sub, planNames));
  const expiringRows = rowsOf('expiringSoon');

  return {
    generatedAt: now.toISOString(),
    month: {
      label: month.label,
      timeZone: REVENUE_TIME_ZONE,
      from: month.from.toISOString(),
      to: month.to.toISOString(),
    },
    mrr: { ...computeMrr(mrrInputs), subscriptions: mrrInputs.length },
    monthCharges: foldMonthCharges(charges),
    manualActivations: {
      active: classified.filter((c) => isCurrent(c.bucket) && c.sub?.origen === 'manual').length,
    },
    subscriptions: {
      active: classified.filter((c) => isCurrent(c.bucket)).length,
      expired: classified.filter((c) => c.bucket === 'expired').length,
      noPlan: classified.filter((c) => c.bucket === 'noPlan').length,
    },
    expiringSoon: {
      ...toList('expiringSoon', expiringRows),
      days: EXPIRING_SOON_DAYS,
      withAutoRenew: expiringRows.filter((r) => r.autoRenew).length,
    },
    expired: toList('expired', rowsOf('expired')),
    noPlan: toList('noPlan', rowsOf('noPlan')),
    pendingInvoices,
  };
}

