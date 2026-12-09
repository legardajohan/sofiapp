import { MESES_POR_PERIODO_COBRO, PERIODOS_COBRO, type PeriodoCobro } from '@sofiapp/shared';
import { Decimal } from 'decimal.js';
import { redondearComercial, toDecimal } from '../../services/pricing/money.util.js';
import { isSubscriptionCurrent } from '../billing/billing-plan-rules.js';
import {
  BOGOTA_UTC_OFFSET_HOURS,
  EXPIRING_SOON_DAYS,
  type IClassifiableSubscription,
  type IMrrInput,
  type InvoiceAgeBucket,
  type ITenantRenewalRow,
  type RenewalBucket,
} from './admin-revenue.types.js';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Calendar month of `now` in Bogota (UTC-5, no DST): `from` inclusive, `to` exclusive. */
export function bogotaMonthRange(now: Date): { label: string; from: Date; to: Date } {
  const local = new Date(now.getTime() + BOGOTA_UTC_OFFSET_HOURS * HOUR_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const shift = -BOGOTA_UTC_OFFSET_HOURS;
  return {
    label: `${year}-${String(month + 1).padStart(2, '0')}`,
    from: new Date(Date.UTC(year, month, 1, shift)),
    to: new Date(Date.UTC(year, month + 1, 1, shift)),
  };
}

export function classifySubscription(
  sub: IClassifiableSubscription | null,
  now: Date,
): RenewalBucket {
  if (!sub || sub.estado === 'sin_plan') return 'noPlan';
  if (isSubscriptionCurrent(sub, now)) {
    const limit = now.getTime() + EXPIRING_SOON_DAYS * DAY_MS;
    return sub.vigenciaHasta!.getTime() <= limit ? 'expiringSoon' : 'current';
  }
  return 'expired';
}

function emptyByPeriod(): Record<PeriodoCobro, number> {
  return Object.fromEntries(PERIODOS_COBRO.map((p) => [p, 0])) as Record<PeriodoCobro, number>;
}

/** Monthly recurring revenue: each amount divided by its period months, rounded only at the end. */
export function computeMrr(rows: readonly IMrrInput[]): {
  totalCop: string;
  baseCop: string;
  byPeriod: Record<PeriodoCobro, number>;
} {
  let total = new Decimal(0);
  let base = new Decimal(0);
  const byPeriod = emptyByPeriod();
  for (const row of rows) {
    const months = MESES_POR_PERIODO_COBRO[row.period];
    total = total.plus(toDecimal(row.totalCop).div(months));
    base = base.plus(toDecimal(row.baseCop).div(months));
    byPeriod[row.period] += 1;
  }
  return {
    totalCop: redondearComercial(total, 2).toFixed(2),
    baseCop: redondearComercial(base, 2).toFixed(2),
    byPeriod,
  };
}

/** < 24 h · 24-72 h (inclusive) · > 72 h. */
export function invoiceAgeBucket(ageHours: number): InvoiceAgeBucket {
  if (ageHours < 24) return 'under24h';
  if (ageHours <= 72) return 'from24hTo72h';
  return 'over72h';
}

export interface IRenewalSortable extends ITenantRenewalRow {
  tenantCreatedAt: Date;
}

/** expiringSoon: validUntil asc · expired: validUntil desc · noPlan: tenant creation desc · tie: name. */
export function sortRenewalRows<T extends IRenewalSortable>(
  bucket: 'expiringSoon' | 'expired' | 'noPlan',
  rows: readonly T[],
): T[] {
  const time = (row: T): number =>
    bucket === 'noPlan'
      ? row.tenantCreatedAt.getTime()
      : row.validUntil
        ? new Date(row.validUntil).getTime()
        : 0;
  const direction = bucket === 'expiringSoon' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const diff = (time(a) - time(b)) * direction;
    return diff !== 0 ? diff : a.name.localeCompare(b.name, 'es');
  });
}
