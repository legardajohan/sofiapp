import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Types } from 'mongoose';
import app from '../../app.js';
import { Tenant } from '../tenant/tenant.model.js';
import { Subscription } from '../billing/subscription.model.js';
import { Payment } from '../billing/payment.model.js';
import { Invoice } from '../invoicing/invoice.model.js';
import {
  seedInvoice, seedPayment, seedPlan, seedSubscription, seedTenant,
} from './admin-revenue.fixtures.js';
import type { IRevenueOverview } from './admin-revenue.types.js';

/*
 * HU-SAAS-07 invariant (docs/multi-tenancy.md §5.3 and §8): the panel is cross-tenant by design, but
 * each row reflects only its own tenant, the body carries no PII, nothing is written and no role other
 * than superadmin gets in.
 */

const SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const URL = '/api/admin/revenue';
const DAY = 86_400_000;

const token = (rol: 'superadmin' | 'admin', tenantId: string | null): string =>
  jwt.sign(
    { sub: '507f1f77bcf86cd799439011', tenantId, email: 'x@x.com', nombre: 'X', rol, activo: true },
    SECRET,
    { expiresIn: '1h' },
  );

describe('HU-SAAS-07 — revenue panel isolation', () => {
  let a: Types.ObjectId;
  let b: Types.ObjectId;
  let c: Types.ObjectId;

  beforeEach(async () => {
    const planA = await seedPlan('Plan Alfa');
    const planB = await seedPlan('Plan Beta');
    a = await seedTenant('Empresa A');
    b = await seedTenant('Empresa B');
    c = await seedTenant('Empresa C');
    await seedSubscription(a, {
      origin: 'pago', planId: planA, period: 'mensual', validUntil: new Date(Date.now() + 3 * DAY),
      autoRenew: true, lastPaymentId: await seedPayment(a, { total: '119000.00', base: '100000.00' }),
    });
    await seedSubscription(b, {
      origin: 'manual', planId: planB, period: 'anual', validUntil: new Date(Date.now() + 5 * DAY),
      renewalIssue: 'plan_inactive',
    });
    await seedInvoice(a, { createdAt: new Date(Date.now() - 3_600_000) });
  });

  async function fetchPanel(): Promise<{ body: IRevenueOverview; raw: string }> {
    const res = await request(app).get(URL).set('Cookie', `token=${token('superadmin', null)}`);
    expect(res.status).toBe(200);
    return { body: res.body as IRevenueOverview, raw: res.text };
  }

  it('each row reflects only its own tenant and MRR sums only A', async () => {
    const { body } = await fetchPanel();
    const rowA = body.expiringSoon.items.find((r) => r.tenantId === String(a));
    const rowB = body.expiringSoon.items.find((r) => r.tenantId === String(b));
    expect(rowA).toMatchObject({ plan: { name: 'Plan Alfa' }, period: 'mensual', autoRenew: true, renewalIssue: null });
    expect(rowB).toMatchObject({ plan: { name: 'Plan Beta' }, period: 'anual', autoRenew: false, renewalIssue: 'plan_inactive' });
    expect(body.mrr).toMatchObject({ totalCop: '119000.00', baseCop: '100000.00', subscriptions: 1 });
    expect(body.manualActivations.active).toBe(1);
    expect(body.noPlan.items.map((r) => r.tenantId)).toEqual([String(c)]);
  });

  it('the body carries no PII, fiscal data, card data, references or payment ids', async () => {
    const { raw } = await fetchPanel();
    const paymentIds = (await Payment.collection.find({}).toArray()).map((p) => String(p._id));
    const forbidden = [
      'NIT-', 'pii.test', 'Razon Social Secreta', '900123456', 'Comprador Secreto', '800999888',
      'ref-secret', 'last4', 'providerPaymentSourceId', 'fiscal', 'buyer', 'contacto', ...paymentIds,
    ];
    for (const needle of forbidden) expect(raw).not.toContain(needle);
  });

  it('is read-only: no collection changes and no subscription is created', async () => {
    const snapshot = async (): Promise<string> =>
      JSON.stringify([
        await Tenant.collection.find({}).toArray(),
        await Subscription.collection.find({}).toArray(),
        await Payment.collection.find({}).toArray(),
        await Invoice.collection.find({}).toArray(),
      ]);
    const before = await snapshot();
    await fetchPanel();
    expect(await snapshot()).toBe(before);
    expect(await Subscription.collection.countDocuments({ tenantId: c })).toBe(0);
  });

  it('an admin with the token of A gets 403', async () => {
    const res = await request(app).get(URL).set('Cookie', `token=${token('admin', String(a))}`);
    expect(res.status).toBe(403);
  });
});
