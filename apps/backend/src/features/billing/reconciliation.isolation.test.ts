import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Types } from 'mongoose';
import * as repository from '../../repositories/base.repository.js';
import { createScoped } from '../../repositories/base.repository.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { createTenantWithPrincipal, stub, transaction } from './billing.test-helpers.js';
import { crearPagoPendiente } from './payment.service.js';
import { Payment } from './payment.model.js';
import { Subscription } from './subscription.model.js';
import { markLapsedSubscriptions, reconcilePendingPayments } from './reconciliation.service.js';
import type { ReconcileDeps } from './billing.types.js';

const MIN = 60_000;

function deps(over: Partial<ReconcileDeps> = {}): ReconcileDeps {
  return {
    provider: stub(),
    now: new Date(Date.now() + 20 * MIN),
    pendingAfterMinutes: 15,
    batchSize: 100,
    ...over,
  };
}

/** Records the rows each global `find().exec()` returns, to assert the projection. */
function captureRows(model: typeof Payment | typeof Subscription, sink: unknown[][]): void {
  const realFind = (model.find as (...a: unknown[]) => { exec: () => Promise<unknown[]> }).bind(
    model,
  );
  vi.spyOn(model, 'find').mockImplementation(((...args: unknown[]) => {
    const query = realFind(...args);
    const exec = query.exec.bind(query);
    query.exec = async () => {
      const rows = await exec();
      sink.push(rows);
      return rows;
    };
    return query;
  }) as never);
}

describe('HT-PAY-03 — reconciliation isolation (tenants A and B)', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
    vi.restoreAllMocks();
  });

  it('approving the pending payment of A creates nothing for B and leaves B intact', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    const paymentA = await crearPagoPendiente(a.tenantId, dtoPago());
    const paymentB = await crearPagoPendiente(b.tenantId, dtoPago());
    stub().sembrarTransaccion(
      transaction(paymentA.reference, paymentA.amountInCents, 'APROBADO', 'APPROVED'),
    );
    // Make only A a candidate: B's payment is "young" with a future expiry.
    await Payment.collection.updateOne(
      { _id: new Types.ObjectId(paymentA._id) },
      { $set: { createdAt: new Date(Date.now() - 60 * MIN) } },
    );
    const beforeB = await Payment.findById(paymentB._id).lean();

    const summary = await reconcilePendingPayments(deps({ now: new Date() }));

    expect(summary.checked).toBe(1);
    expect((await Payment.findById(paymentA._id).lean())?.estado).toBe('APROBADO');
    expect(await Subscription.countDocuments({ tenantId: a.tenantId })).toBe(1);
    expect(await Subscription.countDocuments({ tenantId: b.tenantId })).toBe(0);
    expect(await Payment.findById(paymentB._id).lean()).toEqual(beforeB);
  });

  it('lapsing the subscription of A does not touch the one of B', async () => {
    const a = await createTenantWithPrincipal('activo');
    const b = await createTenantWithPrincipal('activo');
    await createScoped(Subscription, a.tenantId, {
      estado: 'activa',
      vigenciaHasta: new Date('2026-01-01T00:00:00Z'),
    });
    await createScoped(Subscription, b.tenantId, {
      estado: 'activa',
      vigenciaHasta: new Date('2099-01-01T00:00:00Z'),
    });

    await markLapsedSubscriptions({ now: new Date(), batchSize: 100 });

    expect((await Subscription.findOne({ tenantId: a.tenantId }).lean())?.estado).toBe('vencida');
    expect((await Subscription.findOne({ tenantId: b.tenantId }).lean())?.estado).toBe('activa');
  });

  it('both global reads return only { _id, tenantId }', async () => {
    const a = await createTenantWithPrincipal('activo');
    await crearPagoPendiente(a.tenantId, dtoPago());
    await createScoped(Subscription, a.tenantId, {
      estado: 'activa',
      vigenciaHasta: new Date('2026-01-01T00:00:00Z'),
    });
    const sink: unknown[][] = [];
    captureRows(Payment, sink);
    captureRows(Subscription, sink);

    await reconcilePendingPayments(deps());
    await markLapsedSubscriptions({ now: new Date(), batchSize: 100 });

    const rows = sink.flat() as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(['_id', 'tenantId']);
  });

  it('every write of the sweep uses the tenantId of its own row', async () => {
    const a = await createTenantWithPrincipal('activo');
    const b = await createTenantWithPrincipal('activo');
    const past = new Date('2026-01-01T00:00:00Z');
    await createScoped(Subscription, a.tenantId, { estado: 'activa', vigenciaHasta: past });
    await createScoped(Subscription, b.tenantId, { estado: 'activa', vigenciaHasta: past });
    const spy = vi.spyOn(repository, 'findOneAndUpdateScoped');

    await markLapsedSubscriptions({ now: new Date(), batchSize: 100 });

    expect(spy.mock.calls.map((c) => String(c[1])).sort()).toEqual([a.tenantId, b.tenantId].sort());
    for (const call of spy.mock.calls) {
      const filter = call[2] as { _id: Types.ObjectId };
      const owner = await Subscription.findById(filter._id).lean();
      expect(String(owner?.tenantId)).toBe(String(call[1]));
    }
  });
});
