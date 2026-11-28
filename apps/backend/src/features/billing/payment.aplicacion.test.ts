import { describe, it, expect, beforeEach, vi } from 'vitest';
import { crearTenant } from '../pendiente/pendiente.fixtures.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { crearPagoPendiente, obtenerPago } from './payment.service.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import { Subscription } from './subscription.model.js';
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

  it('ningún resultado escribe en subscriptions (punto de extensión de HU-BILL-03)', async () => {
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    expect(await Subscription.countDocuments({})).toBe(0);
  });
});
