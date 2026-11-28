import { describe, it, expect, beforeEach, vi } from 'vitest';
import { env } from '../config/env.js';
import { createScoped } from '../repositories/base.repository.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { asegurarIndicesBilling, dtoPago } from '../features/billing/billing.fixtures.js';
import {
  createTenantWithPrincipal,
  stub,
  transaction,
} from '../features/billing/billing.test-helpers.js';
import { crearPagoPendiente } from '../features/billing/payment.service.js';
import { Payment } from '../features/billing/payment.model.js';
import { Subscription } from '../features/billing/subscription.model.js';
import { processPaymentsReconcileJob } from './payments-reconcile.processor.js';

const MIN = 60_000;

describe('HT-PAY-03 — processPaymentsReconcileJob', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
    vi.restoreAllMocks();
  });

  it('uses env defaults and the configured provider when called without overrides', async () => {
    const { tenantId } = await createTenantWithPrincipal('prueba');
    const payment = await crearPagoPendiente(tenantId, dtoPago());
    const spy = vi.spyOn(stub(), 'buscarPorReferencia');

    // Created just now: younger than the configured age, so it is not queried.
    const summary = await processPaymentsReconcileJob();

    expect(env.PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES).toBe(15);
    expect(summary.pending.checked).toBe(0);
    expect(spy).not.toHaveBeenCalled();
    expect((await Payment.findById(payment._id).lean())?.estado).toBe('PENDIENTE');
  });

  it('step 1 before step 2: an approved payment in the same pass does not leave it vencida', async () => {
    const { tenantId } = await createTenantWithPrincipal('activo');
    const payment = await crearPagoPendiente(tenantId, dtoPago());
    await createScoped(Subscription, tenantId, {
      estado: 'activa',
      vigenciaHasta: new Date('2026-01-01T00:00:00Z'),
    });
    stub().sembrarTransaccion(
      transaction(payment.reference, payment.amountInCents, 'APROBADO', 'APPROVED'),
    );

    const summary = await processPaymentsReconcileJob({ now: new Date(Date.now() + 20 * MIN) });

    expect(summary.pending.applied).toBe(1);
    expect(summary.subscriptions.lapsed).toBe(0);
    expect((await Subscription.findOne({ tenantId }).lean())?.estado).toBe('activa');
  });

  it('a per-item failure does not throw; the summary reflects it and logs only ids', async () => {
    const { tenantId } = await createTenantWithPrincipal('prueba');
    const payment = await crearPagoPendiente(tenantId, dtoPago());
    vi.spyOn(stub(), 'buscarPorReferencia').mockRejectedValue(new AppError('Pasarela caída', 504));
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
    const info = vi.spyOn(logger, 'info').mockImplementation(() => logger);

    const summary = await processPaymentsReconcileJob({ now: new Date(Date.now() + 20 * MIN) });

    expect(summary.pending.failed).toBe(1);
    const meta = warn.mock.calls[0]?.[1] as Record<string, string>;
    expect(Object.keys(meta).sort()).toEqual(['paymentId', 'reason', 'tenantId']);
    expect(meta['paymentId']).toBe(payment._id);
    const summaryLog = info.mock.calls.find((c) => c[0] === 'payments-reconcile: sweep finished');
    expect(Object.values(summaryLog?.[1] as object).every((v) => typeof v === 'number')).toBe(true);
  });
});
