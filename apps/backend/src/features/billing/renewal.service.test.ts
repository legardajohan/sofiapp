import { beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { aCentavos } from '../../services/pricing/money.util.js';
import { logger } from '../../utils/logger.js';
import { processPaymentEventJob } from '../../workers/payment-event.processor.js';
import { Invoice } from '../invoicing/invoice.model.js';
import { Plan } from '../plan/plan.model.js';
import { Tenant } from '../tenant/tenant.model.js';
import { createAttempt, listPayments } from './billing-attempt.service.js';
import { currentAcceptances, stub } from './billing.test-helpers.js';
import { asegurarIndicesBilling } from './billing.fixtures.js';
import { getTenantSubscription } from './billing-subscription.service.js';
import { reconcilePendingPayment } from './reconciliation.service.js';
import { claveIdempotenciaEvento } from './wompi-webhook.service.js';
import { Payment } from './payment.model.js';
import { PaymentMethod } from './payment-method.model.js';
import { Subscription } from './subscription.model.js';
import { crearPagoPendiente } from './payment.service.js';
import { dtoPago } from './billing.fixtures.js';
import {
  RENEWAL_PAYMENT_TTL_MINUTES,
  chargeRenewal,
  getRenewalStatus,
  renewalJobId,
  sweepRenewals,
  type RenewalChargeDeps,
} from './renewal.service.js';
import { DAY_MS, renewalReadyTenant, resetStub, type RenewalTenant } from './renewal.test-helpers.js';
import type { RenewalAttempt, RenewalChargeJobData, WompiEventJobData } from './billing.types.js';
import type { TransaccionProveedor } from '../../integrations/payments/payment-provider.interface.js';

const HOUR_MS = 3_600_000;

/** Validity 2.5 days ahead of the real clock: inside the 3-day window, still in the future. */
const dueValidity = (): Date => new Date(Date.now() + 2.5 * DAY_MS);

function deps(now: Date = new Date()): RenewalChargeDeps {
  return { provider: stub(), now, daysBefore: 3, retryAfterHours: 24 };
}

async function subscriptionOf(tenantId: string) {
  const sub = await Subscription.findOne({ tenantId }).lean();
  if (!sub?.vigenciaHasta) throw new Error('no subscription');
  return sub as typeof sub & { vigenciaHasta: Date };
}

async function jobData(t: RenewalTenant, attempt: RenewalAttempt = 1): Promise<RenewalChargeJobData> {
  const sub = await subscriptionOf(t.tenantId);
  return {
    tenantId: t.tenantId,
    subscriptionId: sub._id.toString(),
    renewalFor: sub.vigenciaHasta.toISOString(),
    attempt,
  };
}

async function sweep(now: Date = new Date()): Promise<{ data: RenewalChargeJobData; jobId: string }[]> {
  const enqueued: { data: RenewalChargeJobData; jobId: string }[] = [];
  await sweepRenewals({
    ...deps(now),
    batchSize: 2,
    enqueueCharge: (data, jobId) => {
      enqueued.push({ data, jobId });
      return Promise.resolve();
    },
  });
  return enqueued;
}

const renewalPayments = (tenantId: string) =>
  Payment.find({ tenantId, origin: 'renewal' }).sort({ renewalAttempt: 1 }).lean();

function eventJob(t: TransaccionProveedor): WompiEventJobData {
  const evento = {
    evento: 'transaction.updated',
    transaccionId: t.id,
    estado: t.estado,
    estadoProveedor: t.estadoProveedor,
    reference: t.reference,
    amountInCents: t.amountInCents,
    currency: t.currency,
    entorno: 'test' as const,
    timestamp: 1_700_000_000,
  };
  return { claveIdempotencia: claveIdempotenciaEvento(evento), evento };
}

beforeEach(async () => {
  await asegurarIndicesBilling();
  resetStub();
  vi.restoreAllMocks();
});

describe('sweepRenewals — HU-BILL-04 (CA 10)', () => {
  it('enqueues only the due candidates, with a jobId without ":"', async () => {
    const due = await renewalReadyTenant(dueValidity());
    const due2 = await renewalReadyTenant(dueValidity());
    const due3 = await renewalReadyTenant(dueValidity()); // forces a second page (batchSize 2)
    await renewalReadyTenant(new Date(Date.now() + 10 * DAY_MS)); // too far
    await renewalReadyTenant(dueValidity(), { autoRenew: false }); // switch off
    const lapsed = await renewalReadyTenant(dueValidity());
    await Subscription.updateOne({ tenantId: lapsed.tenantId }, { $set: { estado: 'vencida' } });
    const past = await renewalReadyTenant(dueValidity());
    await Subscription.updateOne(
      { tenantId: past.tenantId },
      { $set: { vigenciaHasta: new Date(Date.now() - HOUR_MS) } },
    );

    const enqueued = await sweep();
    expect(enqueued.map((e) => e.data.tenantId).sort()).toEqual(
      [due.tenantId, due2.tenantId, due3.tenantId].sort(),
    );
    for (const e of enqueued) {
      expect(e.jobId).not.toContain(':');
      expect(e.jobId).toBe(renewalJobId(e.data.subscriptionId, new Date(e.data.renewalFor), 1));
      expect(e.data.attempt).toBe(1);
    }
  });

  it('the global read projects only _id and tenantId', async () => {
    await renewalReadyTenant(dueValidity());
    const selectSpy = vi.spyOn(mongoose.Query.prototype, 'select');
    await sweep();
    const projections: unknown[] = selectSpy.mock.calls.map((c: unknown[]) => c[0]);
    expect(projections).toContainEqual({ _id: 1, tenantId: 1 });
  });
});

describe('chargeRenewal — HU-BILL-04', () => {
  it('creates the renewal payment with the current plan price and charges the tenant card (CA 11)', async () => {
    const t = await renewalReadyTenant(dueValidity(), { prices: { mensual: '119000' } });
    // The plan price changes after the original purchase: the renewal charges the CURRENT price.
    await Plan.updateOne({ _id: t.planId }, { $set: { 'precios.mensual': '129000', numeroVersion: 2 } });
    const before = Date.now();

    expect(await chargeRenewal(await jobData(t), deps())).toBe('charged');

    const [payment] = await renewalPayments(t.tenantId);
    const sub = await subscriptionOf(t.tenantId);
    const card = await PaymentMethod.findOne({ tenantId: t.tenantId, status: 'active' }).lean();
    expect(payment).toMatchObject({
      estado: 'PENDIENTE',
      origin: 'renewal',
      renewalAttempt: 1,
      periodo: 'mensual',
      planVersion: 2,
      amountInCents: aCentavos('129000'),
    });
    expect(payment?.renewalFor?.toISOString()).toBe(sub.vigenciaHasta.toISOString());
    expect(String(payment?.planId)).toBe(t.planId);
    expect(String(payment?.paymentMethodId)).toBe(String(card?._id));
    expect(String(payment?.intentadoPor)).toBe(t.principalId);
    expect(payment?.precio.totalCop.toString()).toBe('129000.00');
    expect(payment?.fiscalData?.legalName).toBe('Empresa de Prueba SAS');
    expect(payment?.aceptaciones).toBeUndefined();
    const ttl = (payment?.expiraEn.getTime() ?? 0) - before;
    expect(Math.abs(ttl - RENEWAL_PAYMENT_TTL_MINUTES * 60_000)).toBeLessThan(10_000);
    expect(payment?.providerTransactionId).toBe('stub-charge-1'); // PENDING response applied

    expect(stub().chargeCalls).toEqual([
      {
        paymentSourceId: card?.providerPaymentSourceId,
        reference: payment?.reference,
        amountInCents: aCentavos('129000'),
        currency: 'COP',
        customerEmail: 'facturacion@empresa.co',
        recurrent: true,
      },
    ]);
  });

  it('approved by the webhook: vigencia from vigenciaHasta, ultimoPagoId, renewalIssue null, invoice (CA 12)', async () => {
    const t = await renewalReadyTenant(dueValidity());
    const previous = (await subscriptionOf(t.tenantId)).vigenciaHasta;
    await Subscription.updateOne(
      { tenantId: t.tenantId },
      { $set: { renewalIssue: { code: 'price_missing', detectedAt: new Date() } } },
    );
    await chargeRenewal(await jobData(t), deps());
    const [payment] = await renewalPayments(t.tenantId);
    const approved: TransaccionProveedor = {
      id: payment?.providerTransactionId ?? '',
      reference: payment?.reference ?? '',
      estado: 'APROBADO',
      estadoProveedor: 'APPROVED',
      amountInCents: payment?.amountInCents ?? 0,
      currency: 'COP',
      metodo: 'CARD',
      detalle: null,
    };
    stub().sembrarTransaccion(approved);

    expect(await processPaymentEventJob(eventJob(approved))).toBe('aplicado');

    const sub = await subscriptionOf(t.tenantId);
    const expected = new Date(previous);
    expected.setUTCMonth(expected.getUTCMonth() + 1);
    expect(sub.vigenciaHasta.toISOString()).toBe(expected.toISOString());
    expect(String(sub.ultimoPagoId)).toBe(String(payment?._id));
    expect(sub.renewalIssue).toBeNull();
    expect(sub.renovacionAutomatica).toBe(true);
    const invoice = await Invoice.findOne({ tenantId: t.tenantId, paymentId: payment?._id }).lean();
    expect(invoice?.status).toBe('pending_issue');
  });

  it('approved by the synchronous POST response and by the reconciliation (CA 12)', async () => {
    const sync = await renewalReadyTenant(dueValidity());
    stub().setNextChargeOutcome('APPROVED');
    await chargeRenewal(await jobData(sync), deps());
    expect((await renewalPayments(sync.tenantId))[0]?.estado).toBe('APROBADO');
    expect(await Invoice.countDocuments({ tenantId: sync.tenantId })).toBe(1);

    const later = await renewalReadyTenant(dueValidity());
    stub().setNextChargeOutcome('PENDING');
    await chargeRenewal(await jobData(later), deps());
    const [pending] = await renewalPayments(later.tenantId);
    stub().sembrarTransaccion({
      id: pending?.providerTransactionId ?? '',
      reference: pending?.reference ?? '',
      estado: 'APROBADO',
      estadoProveedor: 'APPROVED',
      amountInCents: pending?.amountInCents ?? 0,
      currency: 'COP',
      metodo: 'CARD',
      detalle: null,
    });
    expect(
      await reconcilePendingPayment(later.tenantId, String(pending?._id), { provider: stub(), now: new Date() }),
    ).toBe('applied');
    expect((await renewalPayments(later.tenantId))[0]?.estado).toBe('APROBADO');
    expect(String((await subscriptionOf(later.tenantId)).ultimoPagoId)).toBe(String(pending?._id));
  });

  it('two concurrent charges of the same cycle → one payment, one call (CA 13)', async () => {
    const t = await renewalReadyTenant(dueValidity());
    const data = await jobData(t);
    const outcomes = await Promise.all([chargeRenewal(data, deps()), chargeRenewal(data, deps())]);
    expect(outcomes.filter((o) => o === 'charged')).toHaveLength(1);
    expect(await Payment.countDocuments({ tenantId: t.tenantId, origin: 'renewal' })).toBe(1);
    expect(stub().chargeCalls).toHaveLength(1);
    // And a cycle with a PENDIENTE or APROBADO renewal enqueues nothing else.
    expect(await sweep()).toEqual([]);
  });

  it('a suspended tenant is not charged (CA 14)', async () => {
    const t = await renewalReadyTenant(dueValidity());
    await Tenant.collection.updateOne(
      { _id: new Types.ObjectId(t.tenantId) },
      { $set: { estado: 'suspendido' } },
    );
    expect(await chargeRenewal(await jobData(t), deps())).toBe('suspended');
    expect(await Payment.countDocuments({ tenantId: t.tenantId })).toBe(0);
    expect(stub().chargeCalls).toHaveLength(0);
  });

  it('declined: nothing before 24 h, attempt 2 after; a second decline never makes a third (CA 15)', async () => {
    const t = await renewalReadyTenant(dueValidity());
    stub().setNextChargeOutcome('DECLINED');
    await chargeRenewal(await jobData(t), deps());
    const [first] = await renewalPayments(t.tenantId);
    expect(first?.estado).toBe('RECHAZADO');

    expect(await sweep(new Date(Date.now() + 23 * HOUR_MS))).toEqual([]);
    const later = new Date(Date.now() + 25 * HOUR_MS);
    const enqueued = await sweep(later);
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]?.data.attempt).toBe(2);
    expect(await chargeRenewal(enqueued[0]!.data, deps(later))).toBe('charged');

    const payments = await renewalPayments(t.tenantId);
    expect(payments).toHaveLength(2);
    expect(payments[1]?.renewalAttempt).toBe(2);
    expect(payments[1]?.reference).not.toBe(payments[0]?.reference);
    expect(payments[1]?.estado).toBe('RECHAZADO');

    expect(await sweep(new Date(Date.now() + 50 * HOUR_MS))).toEqual([]);
    expect(stub().chargeCalls).toHaveLength(2);
    expect((await subscriptionOf(t.tenantId)).renovacionAutomatica).toBe(true);
  });

  it('inactive plan / missing price: no payment, no call, renewalIssue with a stable detectedAt (CA 16)', async () => {
    const missing = await renewalReadyTenant(dueValidity(), { prices: { trimestral: '321300' } });
    await Plan.updateOne({ _id: missing.planId }, { $set: { precios: { trimestral: '321300' } } });
    const inactive = await renewalReadyTenant(dueValidity());
    await Plan.updateOne({ _id: inactive.planId }, { $set: { activo: false } });

    expect(await chargeRenewal(await jobData(missing), deps())).toBe('issue');
    expect(await chargeRenewal(await jobData(inactive), deps())).toBe('issue');
    expect(stub().chargeCalls).toHaveLength(0);
    expect(await Payment.countDocuments({ origin: 'renewal' })).toBe(0);

    const first = (await subscriptionOf(missing.tenantId)).renewalIssue;
    expect(first?.code).toBe('price_missing');
    expect((await subscriptionOf(inactive.tenantId)).renewalIssue?.code).toBe('plan_inactive');

    await chargeRenewal(await jobData(missing), deps(new Date(Date.now() + HOUR_MS)));
    expect((await subscriptionOf(missing.tenantId)).renewalIssue?.detectedAt.toISOString()).toBe(
      first?.detectedAt.toISOString(),
    );

    // Price comes back → the charge clears the issue.
    await Plan.updateOne({ _id: missing.planId }, { $set: { 'precios.mensual': '119000' } });
    expect(await chargeRenewal(await jobData(missing), deps())).toBe('charged');
    expect((await subscriptionOf(missing.tenantId)).renewalIssue).toBeNull();
  });

  it('an approved manual payment also clears renewalIssue (CA 16)', async () => {
    const t = await renewalReadyTenant(dueValidity());
    await Subscription.updateOne(
      { tenantId: t.tenantId },
      { $set: { renewalIssue: { code: 'plan_inactive', detectedAt: new Date() } } },
    );
    const manual = await crearPagoPendiente(t.tenantId, dtoPago({ planId: t.planId, periodo: 'mensual' }));
    stub().sembrarTransaccion({
      id: 'manual-tx',
      reference: manual.reference,
      estado: 'APROBADO',
      estadoProveedor: 'APPROVED',
      amountInCents: manual.amountInCents,
      currency: 'COP',
      metodo: 'CARD',
      detalle: null,
    });
    await reconcilePendingPayment(t.tenantId, manual._id, { provider: stub(), now: new Date() });
    expect((await subscriptionOf(t.tenantId)).renewalIssue).toBeNull();
  });

  it('a manual PENDIENTE blocks this pass; a renewal PENDIENTE makes createAttempt 409 (CA 17)', async () => {
    const t = await renewalReadyTenant(dueValidity());
    const manual = await crearPagoPendiente(t.tenantId, dtoPago({ planId: t.planId }));
    expect(await sweep()).toEqual([]);
    expect(await chargeRenewal(await jobData(t), deps())).toBe('blocked_by_pending');
    expect(stub().chargeCalls).toHaveLength(0);

    await Payment.updateOne({ _id: manual._id }, { $set: { estado: 'EXPIRADO', finalizadoEn: new Date() } });
    const enqueued = await sweep();
    expect(enqueued).toHaveLength(1);
    expect(await chargeRenewal(enqueued[0]!.data, deps())).toBe('charged');

    const [renewal] = await renewalPayments(t.tenantId);
    await expect(
      createAttempt(
        t.tenantId,
        { userId: t.principalId, ip: '203.0.113.1' },
        { planId: t.planId, period: 'mensual', acceptances: currentAcceptances() },
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: 'Estamos procesando el cobro automático de tu plan. Espera unos minutos',
    });
    const after = await Payment.findById(renewal?._id).lean();
    expect(after?.estado).toBe('PENDIENTE');
    expect(after?.expiraEn.toISOString()).toBe(renewal?.expiraEn.toISOString());
  });

  it.each(['throw', 'reject'] as const)(
    'a failed POST (%s) leaves the payment PENDIENTE; expired by reconciliation → retry enabled (CA 18)',
    async (outcome) => {
      const t = await renewalReadyTenant(dueValidity());
      stub().setNextChargeOutcome(outcome);
      expect(await chargeRenewal(await jobData(t), deps())).toBe('charge_failed');
      expect(stub().chargeCalls).toHaveLength(1);
      const [payment] = await renewalPayments(t.tenantId);
      expect(payment?.estado).toBe('PENDIENTE');

      const afterTtl = new Date(Date.now() + (RENEWAL_PAYMENT_TTL_MINUTES + 1) * 60_000);
      expect(
        await reconcilePendingPayment(t.tenantId, String(payment?._id), { provider: stub(), now: afterTtl }),
      ).toBe('expired');
      const enqueued = await sweep(new Date(Date.now() + 25 * HOUR_MS));
      expect(enqueued[0]?.data.attempt).toBe(2);
    },
  );

  it('a PENDING charge keeps providerTransactionId; no new attempt; reconciliation never expires it (CA 19)', async () => {
    const t = await renewalReadyTenant(dueValidity());
    await chargeRenewal(await jobData(t), deps());
    const [payment] = await renewalPayments(t.tenantId);
    expect(payment?.providerTransactionId).toBeTruthy();
    expect(await sweep(new Date(Date.now() + 30 * HOUR_MS))).toEqual([]);
    const afterTtl = new Date(Date.now() + 2 * RENEWAL_PAYMENT_TTL_MINUTES * 60_000);
    expect(
      await reconcilePendingPayment(t.tenantId, String(payment?._id), { provider: stub(), now: afterTtl }),
    ).toBe('still_pending');
    expect((await Payment.findById(payment?._id).lean())?.estado).toBe('PENDIENTE');
  });

  it('a stale job (validity changed) charges nothing', async () => {
    const t = await renewalReadyTenant(dueValidity());
    const data = await jobData(t);
    await Subscription.updateOne(
      { tenantId: t.tenantId },
      { $set: { vigenciaHasta: new Date(Date.now() + 2 * DAY_MS) } },
    );
    expect(await chargeRenewal(data, deps())).toBe('stale');
    expect(stub().chargeCalls).toHaveLength(0);
  });
});

describe('getRenewalStatus — HU-BILL-04 (CA 20)', () => {
  it('next charge, amount as string, in progress and card expiry', async () => {
    const validity = new Date(Date.UTC(2031, 0, 10));
    const t = await renewalReadyTenant(validity, { prices: { mensual: '119000.50' } });
    const status = await getRenewalStatus(t.tenantId);
    expect(status).toEqual({
      nextChargeAt: new Date(Date.UTC(2031, 0, 7)).toISOString(),
      nextChargeAmountCop: '119000.50',
      inProgress: false,
      lastFailure: null,
      issue: null,
      // Stub card expires 12/2030, before the next charge.
      cardExpiresBeforeNextCharge: true,
    });
    await PaymentMethod.updateMany({ tenantId: t.tenantId }, { $set: { expMonth: null } });
    expect((await getRenewalStatus(t.tenantId)).cardExpiresBeforeNextCharge).toBe(false);
  });

  it('switch off or no subscription → no next charge', async () => {
    const t = await renewalReadyTenant(dueValidity(), { autoRenew: false });
    expect((await getRenewalStatus(t.tenantId)).nextChargeAt).toBeNull();
    expect(await getRenewalStatus(new Types.ObjectId().toHexString())).toMatchObject({
      nextChargeAt: null,
      inProgress: false,
    });
  });

  it('in progress, last failure with and without retry, and issue', async () => {
    const t = await renewalReadyTenant(dueValidity());
    await chargeRenewal(await jobData(t), deps());
    expect((await getRenewalStatus(t.tenantId)).inProgress).toBe(true);

    await Payment.updateOne(
      { tenantId: t.tenantId, renewalAttempt: 1 },
      { $set: { estado: 'RECHAZADO', finalizadoEn: new Date() } },
    );
    const afterFirst = await getRenewalStatus(t.tenantId);
    expect(afterFirst.inProgress).toBe(false);
    expect(afterFirst.lastFailure?.attempt).toBe(1);
    expect(afterFirst.lastFailure?.retryAt).not.toBeNull();

    stub().setNextChargeOutcome('DECLINED');
    const later = new Date(Date.now() + 25 * HOUR_MS);
    await chargeRenewal(await jobData(t, 2), deps(later));
    const afterSecond = await getRenewalStatus(t.tenantId);
    expect(afterSecond.lastFailure).toMatchObject({ attempt: 2, retryAt: null });

    await Subscription.updateOne(
      { tenantId: t.tenantId },
      { $set: { renewalIssue: { code: 'price_missing', detectedAt: new Date() } } },
    );
    const withIssue = await getRenewalStatus(t.tenantId);
    expect(withIssue.issue).toBe('price_missing');
    expect(withIssue.nextChargeAmountCop).toBeNull();
  });

  it('GET subscription exposes autoRenew + renewal; history carries origin, old payments as checkout', async () => {
    const t = await renewalReadyTenant(dueValidity());
    const old = await crearPagoPendiente(t.tenantId, dtoPago({ planId: t.planId }));
    await Payment.collection.updateOne(
      { _id: new Types.ObjectId(old._id) },
      { $unset: { origin: '' }, $set: { estado: 'EXPIRADO' } },
    );
    await chargeRenewal(await jobData(t), deps());

    const sub = await getTenantSubscription(t.tenantId);
    expect(sub.autoRenew).toBe(true);
    expect(sub.renewal.inProgress).toBe(true);

    const history = await listPayments(t.tenantId, 1, 10);
    expect(history.data.map((p) => p.origin).sort()).toEqual(['checkout', 'renewal']);
  });
});

describe('webhook and logs — HU-BILL-04', () => {
  it('nequi_token.updated is still unsupported (CA 21)', async () => {
    const result = await processPaymentEventJob({
      claveIdempotencia: 'nequi-1',
      evento: {
        evento: 'nequi_token.updated',
        transaccionId: 'x',
        estado: null,
        estadoProveedor: 'APPROVED',
        reference: 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA',
        amountInCents: 1,
        currency: 'COP',
        entorno: 'test',
        timestamp: 1,
      },
    });
    expect(result).toBe('error');
  });

  it('sweep and charge logs carry no e-mail, token or fiscal data (CA 22)', async () => {
    const calls: unknown[] = [];
    for (const level of ['info', 'warn', 'error'] as const) {
      vi.spyOn(logger, level).mockImplementation((...args: unknown[]) => {
        calls.push(args);
      });
    }
    const t = await renewalReadyTenant(dueValidity());
    const other = await renewalReadyTenant(dueValidity(), { card: false });
    await chargeRenewal(await jobData(other), deps());
    stub().setNextChargeOutcome('throw');
    await chargeRenewal(await jobData(t), deps());
    await sweep();
    const dump = JSON.stringify(calls);
    expect(calls.length).toBeGreaterThan(0);
    expect(dump).not.toContain('@');
    expect(dump).not.toContain('900123456');
    expect(dump).not.toContain('tok_test');
    expect(dump).not.toContain('Empresa de Prueba');
  });
});
