import { describe, it, expect } from 'vitest';
import { getRevenueOverview } from './admin-revenue.service.js';
import {
  seedInvoice, seedPayment, seedPlan, seedSubscription, seedTenant,
} from './admin-revenue.fixtures.js';

const NOW = new Date('2026-12-05T15:00:00.000Z');
const DAY = 86_400_000;
const inDays = (d: number): Date => new Date(NOW.getTime() + d * DAY);
const HOUR = 3_600_000;

describe('getRevenueOverview — MRR', () => {
  it('sums only current paid subscriptions with an approved payment of the same tenant', async () => {
    const planId = await seedPlan('Pro');
    const paid = await seedTenant('Paid');
    await seedSubscription(paid, {
      origin: 'pago', planId, period: 'trimestral', validUntil: inDays(30),
      lastPaymentId: await seedPayment(paid, { period: 'trimestral', total: '270000.00', base: '226890.76' }),
    });
    const manual = await seedTenant('Manual');
    await seedSubscription(manual, {
      origin: 'manual', validUntil: inDays(30), planId,
      lastPaymentId: await seedPayment(manual, { total: '999999.00' }),
    });
    const legacy = await seedTenant('Legacy');
    await seedSubscription(legacy, { origin: null, validUntil: inDays(30), lastPaymentId: await seedPayment(legacy) });
    const rejected = await seedTenant('Rejected');
    await seedSubscription(rejected, {
      origin: 'pago', validUntil: inDays(30), lastPaymentId: await seedPayment(rejected, { status: 'RECHAZADO' }),
    });
    const missing = await seedTenant('Missing');
    await seedSubscription(missing, { origin: 'pago', validUntil: inDays(30), lastPaymentId: null });
    const other = await seedTenant('Other');
    const foreign = await seedTenant('Foreign');
    await seedSubscription(other, {
      origin: 'pago', validUntil: inDays(30), lastPaymentId: await seedPayment(foreign, { total: '500000.00' }),
    });
    const expired = await seedTenant('Expired');
    await seedSubscription(expired, { status: 'vencida', origin: 'pago', validUntil: inDays(-1), lastPaymentId: await seedPayment(expired) });
    const stale = await seedTenant('Stale');
    await seedSubscription(stale, { origin: 'pago', validUntil: inDays(-1), lastPaymentId: await seedPayment(stale) });
    const noPlan = await seedTenant('No Plan');
    await seedSubscription(noPlan, { status: 'sin_plan' });

    const r = await getRevenueOverview(NOW);
    expect(r.mrr.totalCop).toBe('90000.00');
    expect(r.mrr.baseCop).toBe('75630.25');
    expect(r.mrr.subscriptions).toBe(1);
    expect(r.mrr.byPeriod.trimestral).toBe(1);
    expect(r.manualActivations.active).toBe(1);
    expect(r.subscriptions.active).toBe(6);
    expect(r.subscriptions.expired).toBe(2);
    expect(typeof r.mrr.totalCop).toBe('string');
  });
});

describe('getRevenueOverview — month charges', () => {
  it('counts by finish date in the Bogota month and by origin', async () => {
    const t = await seedTenant('T');
    await seedPayment(t, { total: '100000.00', finishedAt: new Date('2026-12-01T05:00:00Z') });
    await seedPayment(t, { total: '50000.00', origin: 'renewal', finishedAt: new Date('2026-12-03T10:00:00Z') });
    await seedPayment(t, { total: '25000.00', origin: null, finishedAt: new Date('2026-12-04T10:00:00Z') });
    await seedPayment(t, { total: '777.00', finishedAt: new Date('2026-12-01T04:59:00Z') });
    await seedPayment(t, { status: 'RECHAZADO', finishedAt: new Date('2026-12-02T10:00:00Z') });
    await seedPayment(t, { status: 'ERROR', finishedAt: new Date('2026-12-02T10:00:00Z') });
    for (const status of ['EXPIRADO', 'ANULADO', 'PENDIENTE']) {
      await seedPayment(t, { status, finishedAt: new Date('2026-12-02T10:00:00Z') });
    }
    const { monthCharges } = await getRevenueOverview(NOW);
    expect(monthCharges.approved).toEqual({
      count: 3,
      amountCop: '175000.00',
      byOrigin: {
        checkout: { count: 2, amountCop: '125000.00' },
        renewal: { count: 1, amountCop: '50000.00' },
      },
    });
    expect(monthCharges.declined).toBe(1);
    expect(monthCharges.errored).toBe(1);
  });

  it('returns zero strings with no payments', async () => {
    const { monthCharges } = await getRevenueOverview(NOW);
    expect(monthCharges.approved.amountCop).toBe('0.00');
    expect(monthCharges.approved.byOrigin.renewal).toEqual({ count: 0, amountCop: '0.00' });
  });
});

describe('getRevenueOverview — lists', () => {
  it('puts each tenant in one list with autoRenew and renewalIssue', async () => {
    const planId = await seedPlan('Pro');
    const soon = await seedTenant('Soon');
    await seedSubscription(soon, { planId, period: 'mensual', validUntil: inDays(7), autoRenew: true, renewalIssue: 'price_missing' });
    const far = await seedTenant('Far');
    await seedSubscription(far, { planId, validUntil: inDays(8) });
    const stale = await seedTenant('Stale');
    await seedSubscription(stale, { validUntil: inDays(-2) });
    const lapsed = await seedTenant('Lapsed');
    await seedSubscription(lapsed, { status: 'vencida', validUntil: inDays(-10) });
    await seedTenant('Nodoc');
    const nop = await seedTenant('Nop');
    await seedSubscription(nop, { status: 'sin_plan' });

    const r = await getRevenueOverview(NOW);
    expect(r.expiringSoon.items.map((i) => i.name)).toEqual(['Soon']);
    expect(r.expiringSoon.items[0]).toMatchObject({
      plan: { name: 'Pro' }, period: 'mensual', autoRenew: true, renewalIssue: 'price_missing',
    });
    expect(r.expiringSoon.withAutoRenew).toBe(1);
    expect(r.expired.items.map((i) => i.name)).toEqual(['Stale', 'Lapsed']);
    expect(r.noPlan.items.map((i) => i.name).sort()).toEqual(['Nodoc', 'Nop']);
    expect(r.subscriptions).toEqual({ active: 2, expired: 2, noPlan: 2 });
    expect(r.expired.items[0]).not.toHaveProperty('tenantCreatedAt');
  });

  it('caps lists at 50 but keeps the real total and withAutoRenew', async () => {
    for (let i = 0; i < 51; i += 1) {
      const t = await seedTenant(`T${String(i).padStart(2, '0')}`);
      await seedSubscription(t, { validUntil: inDays(3), autoRenew: true });
    }
    const r = await getRevenueOverview(NOW);
    expect(r.expiringSoon.items).toHaveLength(50);
    expect(r.expiringSoon.total).toBe(51);
    expect(r.expiringSoon.withAutoRenew).toBe(51);
  });
});

describe('getRevenueOverview — pending invoices', () => {
  it('aggregates count, total, oldest age and buckets; issued ones do not count', async () => {
    const t = await seedTenant('T');
    await seedInvoice(t, { total: '100000.00', createdAt: new Date(NOW.getTime() - 5 * HOUR) });
    await seedInvoice(t, { total: '200000.00', createdAt: new Date(NOW.getTime() - 30 * HOUR) });
    await seedInvoice(t, { total: '450000.00', createdAt: new Date(NOW.getTime() - 80 * HOUR) });
    await seedInvoice(t, { status: 'issued', total: '999.00', createdAt: new Date(NOW.getTime() - 200 * HOUR) });
    const { pendingInvoices } = await getRevenueOverview(NOW);
    expect(pendingInvoices).toEqual({
      count: 3, totalAmountCop: '750000.00', oldestAgeHours: 80,
      byAge: { under24h: 1, from24hTo72h: 1, over72h: 1 },
    });
  });

  it('reports null age and zero total without invoices', async () => {
    const { pendingInvoices } = await getRevenueOverview(NOW);
    expect(pendingInvoices).toMatchObject({ count: 0, totalAmountCop: '0.00', oldestAgeHours: null });
  });
});
