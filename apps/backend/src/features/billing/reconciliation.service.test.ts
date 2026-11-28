import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Types } from 'mongoose';
import { createScoped } from '../../repositories/base.repository.js';
import { Tenant } from '../tenant/tenant.model.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { processPaymentEventJob } from '../../workers/payment-event.processor.js';
import { claveIdempotenciaEvento } from './wompi-webhook.service.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { createTenantWithPrincipal, stub, transaction } from './billing.test-helpers.js';
import { crearPagoPendiente, transicionarPago } from './payment.service.js';
import { Payment } from './payment.model.js';
import { Subscription } from './subscription.model.js';
import {
  markLapsedSubscriptions,
  reconcilePendingPayments,
} from './reconciliation.service.js';
import type { EventoProveedor } from '../../integrations/payments/payment-provider.interface.js';
import type {
  IPaymentResponse,
  ReconcileDeps,
  WompiEventJobData,
} from './billing.types.js';

const MIN = 60_000;

/** `now` 20 minutes ahead: every payment created in the test is "older than 15 min". */
function deps(over: Partial<ReconcileDeps> = {}): ReconcileDeps {
  return {
    provider: stub(),
    now: new Date(Date.now() + 20 * MIN),
    pendingAfterMinutes: 15,
    batchSize: 100,
    ...over,
  };
}

async function newPayment(
  expiraEn: Date = new Date(Date.now() + 30 * MIN),
): Promise<{ tenantId: string; payment: IPaymentResponse }> {
  const { tenantId } = await createTenantWithPrincipal('prueba');
  const payment = await crearPagoPendiente(tenantId, dtoPago({ expiraEn }));
  return { tenantId, payment };
}

function seed(
  p: IPaymentResponse,
  estado: 'APROBADO' | 'RECHAZADO' | 'ERROR' | 'ANULADO' | 'PENDIENTE',
  providerStatus: string,
  amount = p.amountInCents,
): ReturnType<typeof transaction> {
  const t = transaction(p.reference, amount, estado, providerStatus);
  stub().sembrarTransaccion(t);
  return t;
}

describe('HT-PAY-03 — reconcilePendingPayments', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
    vi.restoreAllMocks();
  });

  it('PENDIENTE + APPROVED → APROBADO via conciliacion and subscription active', async () => {
    const { tenantId, payment } = await newPayment();
    seed(payment, 'APROBADO', 'APPROVED');

    const summary = await reconcilePendingPayments(deps());

    expect(summary).toMatchObject({ checked: 1, applied: 1, failed: 0 });
    const saved = await Payment.findById(payment._id).lean();
    expect(saved?.estado).toBe('APROBADO');
    expect(saved?.origenTransicion).toBe('conciliacion');
    const sub = await Subscription.findOne({ tenantId }).lean();
    expect(sub?.estado).toBe('activa');
    expect(sub?.ultimoPagoId?.toString()).toBe(payment._id);
  });

  it.each([
    ['RECHAZADO', 'DECLINED'],
    ['ERROR', 'ERROR'],
    ['ANULADO', 'VOIDED'],
  ] as const)('%s from Wompi closes the payment and leaves the subscription alone', async (estado, providerStatus) => {
    const { tenantId, payment } = await newPayment();
    seed(payment, estado, providerStatus);

    await reconcilePendingPayments(deps());

    const saved = await Payment.findById(payment._id).lean();
    expect(saved?.estado).toBe(estado);
    expect(saved?.origenTransicion).toBe('conciliacion');
    expect(await Subscription.countDocuments({ tenantId })).toBe(0);
  });

  it('no transaction and expiraEn passed → EXPIRADO', async () => {
    const { tenantId, payment } = await newPayment(new Date(Date.now() + 10 * MIN));

    const summary = await reconcilePendingPayments(deps());

    expect(summary.expired).toBe(1);
    const saved = await Payment.findById(payment._id).lean();
    expect(saved?.estado).toBe('EXPIRADO');
    expect(saved?.origenTransicion).toBe('conciliacion');
    expect(saved?.finalizadoEn).toBeInstanceOf(Date);
    expect(await Subscription.countDocuments({ tenantId })).toBe(0);
  });

  it('no transaction, older than X min, expiraEn in the future → stays PENDIENTE', async () => {
    const { payment } = await newPayment();

    const summary = await reconcilePendingPayments(deps());

    expect(summary).toMatchObject({ checked: 1, stillPending: 1 });
    expect((await Payment.findById(payment._id).lean())?.estado).toBe('PENDIENTE');
  });

  it('PSE PENDING with expiraEn passed is not expired and gains provider data', async () => {
    const { payment } = await newPayment(new Date(Date.now() + 10 * MIN));
    const t = transaction(payment.reference, payment.amountInCents, 'PENDIENTE', 'PENDING', 'tx-pse');
    stub().sembrarTransaccion({ ...t, metodo: 'PSE' });

    const summary = await reconcilePendingPayments(deps());

    expect(summary.stillPending).toBe(1);
    const saved = await Payment.findById(payment._id).lean();
    expect(saved?.estado).toBe('PENDIENTE');
    expect(saved?.providerTransactionId).toBe('tx-pse');
    expect(saved?.metodo).toBe('PSE');
  });

  it('young payment with future expiraEn is not a candidate nor queried', async () => {
    const { payment } = await newPayment();
    const spy = vi.spyOn(stub(), 'buscarPorReferencia');

    const summary = await reconcilePendingPayments(deps({ now: new Date() }));

    expect(summary.checked).toBe(0);
    expect(spy).not.toHaveBeenCalled();
    expect((await Payment.findById(payment._id).lean())?.estado).toBe('PENDIENTE');
  });

  it('expired expiraEn is a candidate even when younger than X min', async () => {
    const { payment } = await newPayment(new Date(Date.now() - 1000));

    const summary = await reconcilePendingPayments(deps({ now: new Date() }));

    expect(summary.expired).toBe(1);
    expect((await Payment.findById(payment._id).lean())?.estado).toBe('EXPIRADO');
  });

  it('amount mismatch stays PENDIENTE (unchanged) and is not expired', async () => {
    const { payment } = await newPayment(new Date(Date.now() + 10 * MIN));
    seed(payment, 'APROBADO', 'APPROVED', 100);

    const summary = await reconcilePendingPayments(deps());

    expect(summary.unchanged).toBe(1);
    expect((await Payment.findById(payment._id).lean())?.estado).toBe('PENDIENTE');
  });

  it('sweep and webhook job on the same APPROVED: one APROBADO, one period', async () => {
    const { tenantId, payment } = await newPayment();
    const t = seed(payment, 'APROBADO', 'APPROVED');
    const evento: EventoProveedor = {
      evento: 'transaction.updated',
      transaccionId: t.id,
      estado: t.estado,
      estadoProveedor: t.estadoProveedor,
      reference: t.reference,
      amountInCents: t.amountInCents,
      currency: t.currency,
      entorno: 'test',
      timestamp: 1_700_000_000,
    };
    const job: WompiEventJobData = { claveIdempotencia: claveIdempotenciaEvento(evento), evento };

    await Promise.all([reconcilePendingPayments(deps()), processPaymentEventJob(job)]);

    expect((await Payment.findById(payment._id).lean())?.estado).toBe('APROBADO');
    expect(await Subscription.countDocuments({ tenantId })).toBe(1);
    const sub = await Subscription.findOne({ tenantId }).lean();
    const from = sub?.vigenciaDesde as Date;
    const expected = new Date(from);
    expected.setUTCMonth(expected.getUTCMonth() + 3);
    expect(sub?.vigenciaHasta?.toISOString()).toBe(expected.toISOString());
    expect(sub?.ultimoPagoId?.toString()).toBe(payment._id);
  });

  it('webhook applied first → sweep skips; sweep expired → later transition does not overwrite', async () => {
    const first = await newPayment();
    seed(first.payment, 'APROBADO', 'APPROVED');
    await transicionarPago(first.tenantId, first.payment._id, 'APROBADO', { origen: 'webhook' });
    // The payment is already terminal: it is not even a candidate anymore.
    expect((await reconcilePendingPayments(deps())).checked).toBe(0);

    const second = await newPayment(new Date(Date.now() + 10 * MIN));
    await reconcilePendingPayments(deps());
    const late = await transicionarPago(second.tenantId, second.payment._id, 'APROBADO', {
      origen: 'webhook',
    });
    expect(late.resultado).toBe('rechazada');
    expect((await Payment.findById(second.payment._id).lean())?.estado).toBe('EXPIRADO');
  });

  it('a provider failure does not cut the batch; the next sweep recovers it', async () => {
    const a = await newPayment();
    const b = await newPayment();
    const c = await newPayment();
    [a, b, c].forEach((x) => seed(x.payment, 'APROBADO', 'APPROVED'));
    const real = stub().buscarPorReferencia.bind(stub());
    const spy = vi
      .spyOn(stub(), 'buscarPorReferencia')
      .mockImplementation(async (ref) => {
        if (ref === b.payment.reference) throw new AppError('Pasarela no disponible', 504);
        return real(ref);
      });
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);

    const summary = await reconcilePendingPayments(deps());

    expect(summary).toMatchObject({ checked: 3, applied: 2, failed: 1 });
    expect((await Payment.findById(a.payment._id).lean())?.estado).toBe('APROBADO');
    expect((await Payment.findById(b.payment._id).lean())?.estado).toBe('PENDIENTE');
    expect((await Payment.findById(c.payment._id).lean())?.estado).toBe('APROBADO');
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).toContain(b.tenantId);
    expect(logged).toContain(b.payment._id);

    spy.mockRestore();
    const second = await reconcilePendingPayments(deps());
    expect(second.applied).toBe(1);
    expect((await Payment.findById(b.payment._id).lean())?.estado).toBe('APROBADO');
  });

  it('an aborted activation leaves the payment PENDIENTE, counts as failed and does not throw', async () => {
    const ghost = new Types.ObjectId().toHexString(); // no Tenant document: activation aborts
    const payment = await crearPagoPendiente(ghost, dtoPago());
    seed(payment, 'APROBADO', 'APPROVED');
    vi.spyOn(logger, 'warn').mockImplementation(() => logger);

    const summary = await reconcilePendingPayments(deps());

    expect(summary).toMatchObject({ checked: 1, failed: 1, applied: 0 });
    expect((await Payment.findById(payment._id).lean())?.estado).toBe('PENDIENTE');
  });

  it('pages by _id: every candidate is queried exactly once with a small batch size', async () => {
    const items = [];
    for (let i = 0; i < 5; i += 1) items.push(await newPayment());
    const spy = vi.spyOn(stub(), 'buscarPorReferencia');

    const summary = await reconcilePendingPayments(deps({ batchSize: 2 }));

    expect(summary).toMatchObject({ checked: 5, stillPending: 5 });
    expect(spy).toHaveBeenCalledTimes(5);
    const refs = spy.mock.calls.map((c) => c[0]).sort();
    expect(refs).toEqual(items.map((i) => i.payment.reference).sort());
  });
});

describe('HT-PAY-03 — markLapsedSubscriptions', () => {
  const NOW = new Date('2026-11-28T12:00:00.000Z');
  const PAST = new Date('2026-11-01T00:00:00.000Z');
  const FUTURE = new Date('2027-01-01T00:00:00.000Z');

  beforeEach(async () => {
    await asegurarIndicesBilling();
    vi.restoreAllMocks();
  });

  async function subscriptionOf(
    status: 'prueba' | 'activo' | 'suspendido',
    data: Record<string, unknown>,
  ): Promise<string> {
    const { tenantId } = await createTenantWithPrincipal(status);
    await createScoped(Subscription, tenantId, data);
    return tenantId;
  }

  it('activa with passed validity → vencida keeping every field; tenant untouched', async () => {
    const planId = new Types.ObjectId();
    const paymentId = new Types.ObjectId();
    const ids: string[] = [];
    for (const status of ['prueba', 'activo', 'suspendido'] as const) {
      ids.push(
        await subscriptionOf(status, {
          estado: 'activa',
          planId,
          planVersion: 3,
          periodo: 'trimestral',
          vigenciaDesde: new Date('2026-08-01T00:00:00.000Z'),
          vigenciaHasta: PAST,
          origen: 'pago',
          ultimoPagoId: paymentId,
        }),
      );
    }

    const summary = await markLapsedSubscriptions({ now: NOW, batchSize: 100 });

    expect(summary).toMatchObject({ checked: 3, lapsed: 3, failed: 0 });
    for (const [i, status] of (['prueba', 'activo', 'suspendido'] as const).entries()) {
      const sub = await Subscription.findOne({ tenantId: ids[i] }).lean();
      expect(sub).toMatchObject({ estado: 'vencida', planVersion: 3, periodo: 'trimestral', origen: 'pago' });
      expect(sub?.planId?.toString()).toBe(planId.toHexString());
      expect(sub?.ultimoPagoId?.toString()).toBe(paymentId.toHexString());
      expect(sub?.vigenciaHasta).toEqual(PAST);
      expect((await Tenant.findById(ids[i]).lean())?.estado).toBe(status);
    }
  });

  it('future activa, sin_plan and already vencida do not change', async () => {
    await subscriptionOf('activo', { estado: 'activa', vigenciaHasta: FUTURE });
    await subscriptionOf('activo', { estado: 'sin_plan' });
    await subscriptionOf('activo', { estado: 'vencida', vigenciaHasta: PAST });

    const summary = await markLapsedSubscriptions({ now: NOW, batchSize: 100 });

    expect(summary).toMatchObject({ checked: 0, lapsed: 0 });
    expect(await Subscription.countDocuments({ estado: 'activa' })).toBe(1);
    expect(await Subscription.countDocuments({ estado: 'sin_plan' })).toBe(1);
    expect(await Subscription.countDocuments({ estado: 'vencida' })).toBe(1);
  });

  it('validity extended between the global read and the write: stays activa', async () => {
    const tenantId = await subscriptionOf('activo', { estado: 'activa', vigenciaHasta: PAST });
    const realFind = Subscription.find.bind(Subscription);
    vi.spyOn(Subscription, 'find').mockImplementation(((...args: Parameters<typeof realFind>) => {
      const query = realFind(...args);
      const exec = query.exec.bind(query);
      query.exec = (async () => {
        const result = await exec();
        await Subscription.collection.updateOne(
          { tenantId: new Types.ObjectId(tenantId) },
          { $set: { vigenciaHasta: FUTURE } },
        );
        return result;
      }) as typeof query.exec;
      return query;
    }) as never);

    const summary = await markLapsedSubscriptions({ now: NOW, batchSize: 100 });

    expect(summary).toMatchObject({ checked: 1, lapsed: 0 });
    const sub = await Subscription.findOne({ tenantId }).lean();
    expect(sub?.estado).toBe('activa');
    expect(sub?.vigenciaHasta).toEqual(FUTURE);
  });

  it('sweep first, then an approved payment: activa again from now', async () => {
    const { tenantId, payment } = await newPayment();
    await createScoped(Subscription, tenantId, { estado: 'activa', vigenciaHasta: PAST });
    await markLapsedSubscriptions({ now: new Date(), batchSize: 100 });
    expect((await Subscription.findOne({ tenantId }).lean())?.estado).toBe('vencida');
    seed(payment, 'APROBADO', 'APPROVED');

    await reconcilePendingPayments(deps());

    const sub = await Subscription.findOne({ tenantId }).lean();
    expect(sub?.estado).toBe('activa');
    expect((sub?.vigenciaHasta as Date).getTime()).toBeGreaterThan(Date.now());
  });
});
