import { describe, it, expect } from 'vitest';
import {
  bogotaMonthRange,
  classifySubscription,
  computeMrr,
  invoiceAgeBucket,
  sortRenewalRows,
  type IRenewalSortable,
} from './admin-revenue.rules.js';

const NOW = new Date('2026-12-05T15:00:00.000Z');
const DAY = 86_400_000;
const row = (name: string, validUntil: string | null, createdAt = '2026-01-01'): IRenewalSortable => ({
  tenantId: name, name, slug: name, tenantStatus: 'activo', plan: null, period: null,
  validUntil, autoRenew: false, renewalIssue: null, tenantCreatedAt: new Date(createdAt),
});

describe('computeMrr', () => {
  it('prorates each period by its months', () => {
    const r = computeMrr([
      { period: 'mensual', totalCop: '100000.00', baseCop: '84033.61' },
      { period: 'trimestral', totalCop: '270000.00', baseCop: '226890.76' },
      { period: 'anual', totalCop: '1200000.00', baseCop: '1008403.36' },
    ]);
    expect(r.totalCop).toBe('290000.00');
    expect(r.byPeriod).toEqual({ mensual: 1, trimestral: 1, semestral: 0, anual: 1 });
  });

  it('semester 600000 adds 100000', () => {
    expect(computeMrr([{ period: 'semestral', totalCop: '600000.00', baseCop: '0' }]).totalCop).toBe('100000.00');
  });

  it('rounds only the final total', () => {
    const one = { period: 'trimestral' as const, totalCop: '100000.00', baseCop: '100000.00' };
    const r = computeMrr([one, one, one]);
    expect(r.totalCop).toBe('100000.00');
    expect(r.baseCop).toBe('100000.00');
  });

  it('returns zeros without rows', () => {
    expect(computeMrr([]).totalCop).toBe('0.00');
  });
});

describe('bogotaMonthRange', () => {
  it('04:59Z of day 1 is still the previous month', () => {
    expect(bogotaMonthRange(new Date('2026-12-01T04:59:00Z')).label).toBe('2026-11');
  });
  it('05:00Z of day 1 starts the month', () => {
    const r = bogotaMonthRange(new Date('2026-12-01T05:00:00Z'));
    expect(r.label).toBe('2026-12');
    expect(r.from.toISOString()).toBe('2026-12-01T05:00:00.000Z');
  });
  it('december ends on january of next year', () => {
    expect(bogotaMonthRange(NOW).to.toISOString()).toBe('2027-01-01T05:00:00.000Z');
  });
});

describe('classifySubscription', () => {
  it('maps null and sin_plan to noPlan', () => {
    expect(classifySubscription(null, NOW)).toBe('noPlan');
    expect(classifySubscription({ estado: 'sin_plan', vigenciaHasta: null }, NOW)).toBe('noPlan');
  });
  it('maps vencida and past activa to expired', () => {
    expect(classifySubscription({ estado: 'vencida', vigenciaHasta: new Date(NOW.getTime() - DAY) }, NOW)).toBe('expired');
    expect(classifySubscription({ estado: 'activa', vigenciaHasta: new Date(NOW.getTime() - 1) }, NOW)).toBe('expired');
  });
  it('7 days is expiringSoon (edge included), 8 days is current', () => {
    expect(classifySubscription({ estado: 'activa', vigenciaHasta: new Date(NOW.getTime() + 7 * DAY) }, NOW)).toBe('expiringSoon');
    expect(classifySubscription({ estado: 'activa', vigenciaHasta: new Date(NOW.getTime() + 8 * DAY) }, NOW)).toBe('current');
  });
});

describe('invoiceAgeBucket', () => {
  it.each([[23, 'under24h'], [24, 'from24hTo72h'], [72, 'from24hTo72h'], [73, 'over72h']] as const)(
    '%i h -> %s', (h, b) => expect(invoiceAgeBucket(h)).toBe(b));
});

describe('sortRenewalRows', () => {
  it('expiringSoon ascending, ties by name', () => {
    const r = sortRenewalRows('expiringSoon', [row('b', '2026-12-09'), row('a', '2026-12-09'), row('c', '2026-12-06')]);
    expect(r.map((x) => x.name)).toEqual(['c', 'a', 'b']);
  });
  it('expired descending', () => {
    const r = sortRenewalRows('expired', [row('a', '2026-11-01'), row('b', '2026-12-01')]);
    expect(r.map((x) => x.name)).toEqual(['b', 'a']);
  });
  it('noPlan by tenant creation descending', () => {
    const r = sortRenewalRows('noPlan', [row('a', null, '2026-01-01'), row('b', null, '2026-06-01')]);
    expect(r.map((x) => x.name)).toEqual(['b', 'a']);
  });
});
