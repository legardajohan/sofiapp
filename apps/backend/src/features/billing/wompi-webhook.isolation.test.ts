import { describe, it, expect, beforeEach } from 'vitest';
import { crearTenant } from '../pendiente/pendiente.fixtures.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import { crearPagoPendiente, obtenerPago } from './payment.service.js';
import { claveIdempotenciaEvento } from './wompi-webhook.service.js';
import { processPaymentEventJob } from '../../workers/payment-event.processor.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { StubPaymentProvider } from '../../integrations/payments/stub-payment.provider.js';
import type { EventoProveedor } from '../../integrations/payments/payment-provider.interface.js';

describe('HT-PAY-02 — aislamiento multi-tenant del webhook', () => {
  beforeEach(async () => {
    await asegurarIndicesBilling();
  });

  it('un evento con la referencia de A solo modifica el pago de A', async () => {
    const a = (await crearTenant('A')).toHexString();
    const b = (await crearTenant('B')).toHexString();
    const pagoA = await crearPagoPendiente(a, dtoPago());
    const pagoB = await crearPagoPendiente(b, dtoPago());
    expect(pagoA.amountInCents).toBe(pagoB.amountInCents);

    const tx = {
      id: 'tx-A',
      reference: pagoA.reference,
      estado: 'APROBADO' as const,
      estadoProveedor: 'APPROVED',
      amountInCents: pagoB.amountInCents,
      currency: 'COP',
      metodo: 'CARD',
      detalle: null,
    };
    (getPaymentProvider() as StubPaymentProvider).sembrarTransaccion(tx);
    const evento: EventoProveedor = {
      evento: 'transaction.updated',
      transaccionId: tx.id,
      estado: tx.estado,
      estadoProveedor: tx.estadoProveedor,
      reference: tx.reference,
      amountInCents: tx.amountInCents,
      currency: 'COP',
      entorno: 'test',
      timestamp: 1_700_000_000,
    };
    await processPaymentEventJob({ claveIdempotencia: claveIdempotenciaEvento(evento), evento });

    expect((await obtenerPago(a, pagoA._id)).estado).toBe('APROBADO');
    const intacto = await obtenerPago(b, pagoB._id);
    expect(intacto.estado).toBe('PENDIENTE');
    expect(intacto.metodo).toBeNull();
    // Y A no puede leer el pago de B.
    await expect(obtenerPago(a, pagoB._id)).rejects.toMatchObject({ statusCode: 404 });
  });
});
