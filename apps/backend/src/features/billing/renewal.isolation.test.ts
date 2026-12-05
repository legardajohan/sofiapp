import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { env } from '../../config/env.js';
import * as repository from '../../repositories/base.repository.js';
import { Invoice } from '../invoicing/invoice.model.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import { cookie, stub } from './billing.test-helpers.js';
import { Payment } from './payment.model.js';
import { PaymentMethod } from './payment-method.model.js';
import { Subscription } from './subscription.model.js';
import { chargeRenewal, sweepRenewals } from './renewal.service.js';
import { DAY_MS, renewalReadyTenant, resetStub, type RenewalTenant } from './renewal.test-helpers.js';
import type { RenewalChargeJobData } from './billing.types.js';

// HU-BILL-04 — multi-tenant isolation of the card, the switch and the renewal (CA 23).

const dueValidity = (): Date => new Date(Date.now() + 2.5 * DAY_MS);
const deps = () => ({ provider: stub(), now: new Date(), daysBefore: 3, retryAfterHours: 24 });

async function sweepAndCharge(): Promise<RenewalChargeJobData[]> {
  const jobs: RenewalChargeJobData[] = [];
  await sweepRenewals({
    ...deps(),
    batchSize: 50,
    enqueueCharge: (data) => {
      jobs.push(data);
      return Promise.resolve();
    },
  });
  for (const job of jobs) await chargeRenewal(job, deps());
  return jobs;
}

let a: RenewalTenant;
let b: RenewalTenant;

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetStub();
  vi.restoreAllMocks();
  a = await renewalReadyTenant(dueValidity(), { card: false });
  b = await renewalReadyTenant(dueValidity());
});

describe('renewal isolation — HU-BILL-04 (CA 23)', () => {
  it('A without a card is never charged with B’s card; B is charged with its own', async () => {
    await sweepAndCharge();
    expect(await Payment.countDocuments({ tenantId: a.tenantId })).toBe(0);
    const bCard = await PaymentMethod.findOne({ tenantId: b.tenantId, status: 'active' }).lean();
    expect(stub().chargeCalls).toHaveLength(1);
    expect(stub().chargeCalls[0]?.paymentSourceId).toBe(bCard?.providerPaymentSourceId);
    const bPayment = await Payment.findOne({ tenantId: b.tenantId, origin: 'renewal' }).lean();
    expect(String(bPayment?.paymentMethodId)).toBe(String(bCard?._id));
  });

  it('A’s payment, renewalIssue and invoice only touch A', async () => {
    await request(app)
      .post('/api/billing/payment-method')
      .set(cookie(a.token))
      .send({ cardToken: 'tok_test_a', recurringAuthorizationVersion: env.LEGAL_RECURRING_VERSION });
    // B's plan loses its price → issue on B only.
    await (await import('../plan/plan.model.js')).Plan.updateOne(
      { _id: b.planId },
      { $set: { activo: false } },
    );
    stub().setNextChargeOutcome('APPROVED');
    await sweepAndCharge();

    const aPayment = await Payment.findOne({ origin: 'renewal' }).lean();
    expect(String(aPayment?.tenantId)).toBe(a.tenantId);
    const aCard = await PaymentMethod.findOne({ tenantId: a.tenantId, status: 'active' }).lean();
    expect(stub().chargeCalls[0]?.paymentSourceId).toBe(aCard?.providerPaymentSourceId);
    expect((await Subscription.findOne({ tenantId: a.tenantId }).lean())?.renewalIssue).toBeNull();
    expect((await Subscription.findOne({ tenantId: b.tenantId }).lean())?.renewalIssue?.code).toBe(
      'plan_inactive',
    );
    expect(await Invoice.countDocuments({ tenantId: a.tenantId })).toBe(1);
    expect(await Invoice.countDocuments({ tenantId: b.tenantId })).toBe(0);
    expect(String((await Subscription.findOne({ tenantId: b.tenantId }).lean())?.ultimoPagoId)).not.toBe(
      String(aPayment?._id),
    );
  });

  it('A’s token never sees, deletes or replaces B’s card, nor turns B’s switch on', async () => {
    const bCard = await PaymentMethod.findOne({ tenantId: b.tenantId, status: 'active' }).lean();
    await Subscription.updateOne({ tenantId: b.tenantId }, { $set: { renovacionAutomatica: false } });

    const view = await request(app).get('/api/billing/payment-method').set(cookie(a.token)).send({});
    expect(view.body.card).toBeNull();
    expect((await request(app).delete('/api/billing/payment-method').set(cookie(a.token)).send({})).status).toBe(404);
    await request(app)
      .post('/api/billing/payment-method')
      .set(cookie(a.token))
      .send({ cardToken: 'tok_test_a2', recurringAuthorizationVersion: env.LEGAL_RECURRING_VERSION });
    expect((await PaymentMethod.findById(bCard?._id).lean())?.status).toBe('active');

    await request(app).patch('/api/billing/subscription/auto-renew').set(cookie(a.token)).send({ enabled: true });
    expect((await Subscription.findOne({ tenantId: b.tenantId }).lean())?.renovacionAutomatica).toBe(false);
    expect((await Subscription.findOne({ tenantId: a.tenantId }).lean())?.renovacionAutomatica).toBe(true);
  });

  it('every re-read and write of the sweep and the charge uses the tenantId of its own row', async () => {
    const spies = [
      vi.spyOn(repository, 'findOneScoped'),
      vi.spyOn(repository, 'findScoped'),
      vi.spyOn(repository, 'findOneAndUpdateScoped'),
      vi.spyOn(repository, 'createScoped'),
    ];
    const jobs = await sweepAndCharge();
    expect(jobs.map((j) => j.tenantId).sort()).toEqual([a.tenantId, b.tenantId].sort());
    const tenantsSeen = new Set(
      spies.flatMap((s) => s.mock.calls.map((c) => String((c as unknown[])[1]))),
    );
    expect(tenantsSeen.size).toBeGreaterThan(0);
    for (const t of tenantsSeen) expect([a.tenantId, b.tenantId]).toContain(t);
  });
});
