import { describe, it, expect, beforeEach, vi } from 'vitest';
import { crearTenant } from '../features/pendiente/pendiente.fixtures.js';
import { asegurarIndicesBilling, dtoPago } from '../features/billing/billing.fixtures.js';
import { crearPagoPendiente, obtenerPago } from '../features/billing/payment.service.js';
import { PaymentEvent } from '../features/billing/payment-event.model.js';
import { claveIdempotenciaEvento } from '../features/billing/wompi-webhook.service.js';
import { getPaymentProvider } from '../integrations/payments/payment-provider.factory.js';
import type { StubPaymentProvider } from '../integrations/payments/stub-payment.provider.js';
import type {
  EventoProveedor,
  TransaccionProveedor,
} from '../integrations/payments/payment-provider.interface.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { processPaymentEventJob } from './payment-event.processor.js';
import type { IPaymentResponse, WompiEventJobData } from '../features/billing/billing.types.js';

const stub = (): StubPaymentProvider => getPaymentProvider() as StubPaymentProvider;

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

function jobDe(t: TransaccionProveedor, over: Partial<EventoProveedor> = {}): WompiEventJobData {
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
    ...over,
  };
  return { claveIdempotencia: claveIdempotenciaEvento(evento), evento };
}

describe('HT-PAY-02 — processPaymentEventJob', () => {
  let tenant: string;
  let pago: IPaymentResponse;

  beforeEach(async () => {
    await asegurarIndicesBilling();
    tenant = (await crearTenant('Acme')).toHexString();
    pago = await crearPagoPendiente(tenant, dtoPago());
    vi.restoreAllMocks();
  });

  it('aprobado: mueve el pago y deja el evento procesado', async () => {
    const t = txDe(pago);
    stub().sembrarTransaccion(t);
    expect(await processPaymentEventJob(jobDe(t))).toBe('aplicado');
    const g = await obtenerPago(tenant, pago._id);
    expect(g.estado).toBe('APROBADO');
    const ev = await PaymentEvent.findOne({}).lean();
    expect(ev?.procesadoEn).not.toBeNull();
    expect(ev?.resultado).toBe('aplicado');
    expect(ev?.tenantId?.toString()).toBe(tenant);
  });

  it('el mismo job dos veces → un documento y una transición', async () => {
    const t = txDe(pago);
    stub().sembrarTransaccion(t);
    const job = jobDe(t);
    expect(await processPaymentEventJob(job)).toBe('aplicado');
    expect(await processPaymentEventJob(job)).toBe('aplicado');
    expect(await PaymentEvent.countDocuments({})).toBe(1);
  });

  it('el evento dice APPROVED y la API DECLINED → requiere_revision, sin transición', async () => {
    const real = txDe(pago, { estado: 'RECHAZADO', estadoProveedor: 'DECLINED' });
    stub().sembrarTransaccion(real);
    const r = await processPaymentEventJob(
      jobDe(real, { estado: 'APROBADO', estadoProveedor: 'APPROVED' }),
    );
    expect(r).toBe('requiere_revision');
    expect((await obtenerPago(tenant, pago._id)).estado).toBe('PENDIENTE');
  });

  it('referencia inexistente y de formato inválido → referencia_desconocida', async () => {
    const a = txDe(pago, { id: 'tx-a', reference: 'SOFI-ZZZZZZZZZZZZZZZZZZZZZZZZ' });
    const b = txDe(pago, { id: 'tx-b', reference: 'basura' });
    expect(await processPaymentEventJob(jobDe(a))).toBe('referencia_desconocida');
    expect(await processPaymentEventJob(jobDe(b))).toBe('referencia_desconocida');
  });

  it('API con 504: lanza, el evento queda sin procesar; el reintento aplica una vez', async () => {
    const t = txDe(pago);
    const job = jobDe(t);
    const consulta = vi
      .spyOn(stub(), 'consultarTransaccion')
      .mockRejectedValueOnce(new AppError('Pasarela no disponible', 504));
    stub().sembrarTransaccion(t);

    await expect(processPaymentEventJob(job)).rejects.toMatchObject({ statusCode: 504 });
    const ev = await PaymentEvent.findOne({}).lean();
    expect(ev?.procesadoEn).toBeNull();

    expect(await processPaymentEventJob(job)).toBe('aplicado');
    expect(consulta).toHaveBeenCalledTimes(2);
    expect(await PaymentEvent.countDocuments({})).toBe(1);
    expect((await PaymentEvent.findOne({}).lean())?.procesadoEn).not.toBeNull();
  });

  it('evento distinto de transaction.updated → error', async () => {
    const t = txDe(pago);
    expect(await processPaymentEventJob(jobDe(t, { evento: 'nequi_token.updated' }))).toBe('error');
    expect((await obtenerPago(tenant, pago._id)).estado).toBe('PENDIENTE');
  });

  it('el logger nunca recibe checksum, customer_email ni el body', async () => {
    const espias = [
      vi.spyOn(logger, 'info'),
      vi.spyOn(logger, 'warn'),
      vi.spyOn(logger, 'error'),
    ].map((s) => s.mockImplementation(() => logger));
    const t = txDe(pago);
    stub().sembrarTransaccion(t);
    await processPaymentEventJob(jobDe(t));
    await processPaymentEventJob(jobDe(t, { evento: 'otro', transaccionId: 'tx-9' }));
    const { checksum } = stub().construirEventoFirmado(t);
    const volcado = JSON.stringify(espias.flatMap((s) => s.mock.calls));
    expect(volcado).not.toContain(checksum);
    expect(volcado).not.toContain('customer_email');
    expect(volcado).not.toContain('signature');
  });
});
