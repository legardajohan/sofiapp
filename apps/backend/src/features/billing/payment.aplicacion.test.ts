import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Types } from 'mongoose';
import { crearTenant } from '../pendiente/pendiente.fixtures.js';
import { Tenant } from '../tenant/tenant.model.js';
import { createTenantWithPrincipal } from './billing.test-helpers.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { crearPagoPendiente, obtenerPago } from './payment.service.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import { Subscription } from './subscription.model.js';
import { addCalendarMonthsUtc } from './subscription.validity.js';
import { logger } from '../../utils/logger.js';
import type { TransaccionProveedor } from '../../integrations/payments/payment-provider.interface.js';
import type { IPaymentResponse } from './billing.types.js';

function txDe(p: IPaymentResponse, over: Partial<TransaccionProveedor> = {}): TransaccionProveedor {
  return {
    id: 'tx-1',
    reference: p.reference,
    estado: 'APROBADO',
    estadoProveedor: 'APPROVED',
    amountInCents: p.amountInCents,
    currency: 'COP',
    metodo: 'CARD',
    detalle: null,
    ...over,
  };
}

describe('HT-PAY-02 — aplicarTransaccionProveedor', () => {
  let tenant: string;
  let pago: IPaymentResponse;

  beforeEach(async () => {
    await asegurarIndicesBilling();
    tenant = (await crearTenant('Acme')).toHexString();
    pago = await crearPagoPendiente(tenant, dtoPago());
    vi.restoreAllMocks();
  });

  it.each([
    ['APROBADO', 'APPROVED'],
    ['RECHAZADO', 'DECLINED'],
    ['ANULADO', 'VOIDED'],
    ['ERROR', 'ERROR'],
  ] as const)('PENDIENTE → %s', async (estado, estadoProveedor) => {
    const r = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { estado, estadoProveedor }),
      'webhook',
    );
    expect(r).toEqual({ resultado: 'aplicado', estadoPago: estado });
    const guardado = await obtenerPago(tenant, pago._id);
    expect(guardado.estado).toBe(estado);
    expect(guardado.metodo).toBe('CARD');
  });

  it('monto distinto o moneda distinta → monto_no_coincide y el pago intacto', async () => {
    const a = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { amountInCents: 100 }),
      'webhook',
    );
    const b = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { currency: 'USD' }),
      'webhook',
    );
    expect(a.resultado).toBe('monto_no_coincide');
    expect(b.resultado).toBe('monto_no_coincide');
    expect((await obtenerPago(tenant, pago._id)).estado).toBe('PENDIENTE');
  });

  it('referencia distinta → monto_no_coincide', async () => {
    const r = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { reference: 'SOFI-BBBBBBBBBBBBBBBBBBBBBBBB' }),
      'webhook',
    );
    expect(r.resultado).toBe('monto_no_coincide');
  });

  it('PENDIENTE de Wompi → sin_cambio, y completa providerTransactionId y metodo', async () => {
    const r = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { estado: 'PENDIENTE', estadoProveedor: 'PENDING', metodo: 'PSE' }),
      'webhook',
    );
    expect(r).toEqual({ resultado: 'sin_cambio', estadoPago: 'PENDIENTE' });
    const guardado = await obtenerPago(tenant, pago._id);
    expect(guardado.estado).toBe('PENDIENTE');
    expect(guardado.metodo).toBe('PSE');
  });

  it('ANULADO sobre APROBADO → requiere_revision + logger.error, sin mover el pago', async () => {
    const err = vi.spyOn(logger, 'error').mockImplementation(() => logger);
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    const r = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { estado: 'ANULADO', estadoProveedor: 'VOIDED' }),
      'webhook',
    );
    expect(r).toEqual({ resultado: 'requiere_revision', estadoPago: 'APROBADO' });
    expect(err).toHaveBeenCalled();
  });

  it('el mismo terminal otra vez → sin_cambio; otro terminal distinto → rechazado_transicion', async () => {
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    expect((await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook')).resultado).toBe(
      'sin_cambio',
    );
    const r = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { estado: 'RECHAZADO', estadoProveedor: 'DECLINED' }),
      'webhook',
    );
    expect(r.resultado).toBe('rechazado_transicion');
  });

  it('estado desconocido (null) → error, sin transición', async () => {
    const r = await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { estado: null, estadoProveedor: 'RARO' }),
      'webhook',
    );
    expect(r.resultado).toBe('error');
    expect((await obtenerPago(tenant, pago._id)).estado).toBe('PENDIENTE');
  });

  it.each([
    ['RECHAZADO', 'DECLINED'],
    ['ERROR', 'ERROR'],
    ['EXPIRADO', 'EXPIRED'],
    ['PENDIENTE', 'PENDING'],
  ] as const)('%s does not activate anything (HU-BILL-03)', async (estado, estadoProveedor) => {
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago, { estado, estadoProveedor }), 'webhook');
    expect(await Subscription.countDocuments({})).toBe(0);
  });

  it('ANULADO over APROBADO does not touch the subscription (HU-BILL-03)', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => logger);
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    const before = await Subscription.findOne({}).lean();
    await aplicarTransaccionProveedor(
      tenant,
      pago._id,
      txDe(pago, { estado: 'ANULADO', estadoProveedor: 'VOIDED' }),
      'webhook',
    );
    expect(await Subscription.findOne({}).lean()).toEqual(before);
  });
});

describe('HU-BILL-03 — activation on APROBADO', () => {
  let tenant: string;
  let pago: IPaymentResponse;

  beforeEach(async () => {
    await asegurarIndicesBilling();
    tenant = (await createTenantWithPrincipal('prueba')).tenantId;
    pago = await crearPagoPendiente(tenant, dtoPago());
    vi.restoreAllMocks();
  });

  it('APROBADO activates the subscription in the same step', async () => {
    const r = await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    expect(r).toEqual({ resultado: 'aplicado', estadoPago: 'APROBADO' });
    const sub = await Subscription.findOne({ tenantId: tenant }).lean();
    expect(sub).toMatchObject({ estado: 'activa', origen: 'pago', periodo: 'trimestral' });
    expect(sub?.ultimoPagoId?.toString()).toBe(pago._id);
    expect((await Tenant.findById(tenant).lean())?.estado).toBe('activo');
  });

  it('the same event twice sums a single period', async () => {
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    const first = await Subscription.findOne({ tenantId: tenant }).lean();
    const again = await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'consulta');
    expect(again.resultado).toBe('sin_cambio');
    expect((await Subscription.findOne({ tenantId: tenant }).lean())?.vigenciaHasta).toEqual(
      first?.vigenciaHasta,
    );
  });

  it('webhook and polling at the same time: one period, payment APROBADO once', async () => {
    const results = await Promise.all([
      aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook'),
      aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'consulta'),
    ]);
    expect(results.map((r) => r.resultado).sort()).toEqual(['aplicado', 'sin_cambio']);
    expect(await Subscription.countDocuments({ tenantId: tenant })).toBe(1);
    const sub = await Subscription.findOne({ tenantId: tenant }).lean();
    // Same clamping as production (D3), so the expectation does not depend on today's day-of-month.
    expect(sub?.vigenciaHasta).toEqual(addCalendarMonthsUtc(sub?.vigenciaDesde ?? new Date(0), 3));
    expect((await obtenerPago(tenant, pago._id)).estado).toBe('APROBADO');
  });

  it('a failure in the activation rolls the transition back; a retry activates', async () => {
    // A tenant id without a Tenant document makes the tenant write fail inside the transaction.
    const ghost = new Types.ObjectId().toHexString();
    const ghostPayment = await crearPagoPendiente(ghost, dtoPago());
    await expect(
      aplicarTransaccionProveedor(ghost, ghostPayment._id, txDe(ghostPayment), 'webhook'),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect((await obtenerPago(ghost, ghostPayment._id)).estado).toBe('PENDIENTE');
    expect(await Subscription.countDocuments({ tenantId: ghost })).toBe(0);

    await Tenant.collection.insertOne({
      _id: new Types.ObjectId(ghost),
      nombre: 'Ghost',
      slug: 'ghost-' + ghost,
      contacto: { email: 'g@g.com', telefono: '3000000000' },
      estado: 'prueba',
    });
    const r = await aplicarTransaccionProveedor(ghost, ghostPayment._id, txDe(ghostPayment), 'webhook');
    expect(r.resultado).toBe('aplicado');
    expect(await Subscription.countDocuments({ tenantId: ghost })).toBe(1);
  });

  it('a suspended tenant that pays stays suspended with the subscription active', async () => {
    const suspended = (await createTenantWithPrincipal('suspendido')).tenantId;
    const p = await crearPagoPendiente(suspended, dtoPago());
    await aplicarTransaccionProveedor(suspended, p._id, txDe(p), 'webhook');
    expect((await Tenant.findById(suspended).lean())?.estado).toBe('suspendido');
    expect((await Subscription.findOne({ tenantId: suspended }).lean())?.estado).toBe('activa');
  });
});
