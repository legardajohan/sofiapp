import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Types } from 'mongoose';
import { Tenant } from '../tenant/tenant.model.js';
import { Invoice } from '../invoicing/invoice.model.js';
import { logger } from '../../utils/logger.js';
import {
  setInvoiceProviderForTests,
} from '../../integrations/invoicing/invoice-provider.factory.js';
import type { IInvoiceProvider } from '../../integrations/invoicing/invoice-provider.interface.js';
import { asegurarIndicesBilling, dtoPago } from './billing.fixtures.js';
import {
  createPayablePlan,
  createTenantWithPrincipal,
  validProfile,
} from './billing.test-helpers.js';
import { crearPagoPendiente, obtenerPago } from './payment.service.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import { Subscription } from './subscription.model.js';
import { activateSubscriptionManually } from './subscription.service.js';
import type { OrigenTransicion, IPaymentResponse } from './billing.types.js';
import type { TransaccionProveedor } from '../../integrations/payments/payment-provider.interface.js';

function txDe(p: IPaymentResponse, over: Partial<TransaccionProveedor> = {}): TransaccionProveedor {
  return {
    id: 'tx-inv',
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

describe('HU-BILL-07 — invoice creation on approved payments', () => {
  let tenant: string;
  let pago: IPaymentResponse;
  const requestIssue = vi.fn<IInvoiceProvider['requestIssue']>();

  beforeEach(async () => {
    await asegurarIndicesBilling();
    await Invoice.deleteMany({});
    vi.restoreAllMocks();
    requestIssue.mockReset();
    requestIssue.mockResolvedValue('manual_required');
    setInvoiceProviderForTests({ kind: 'manual', acceptsManualIssue: true, requestIssue });
    tenant = (await createTenantWithPrincipal('prueba')).tenantId;
    const planId = await createPayablePlan('Pro');
    pago = await crearPagoPendiente(
      tenant,
      dtoPago({ planId, precioTotalCop: '99900.00', fiscalData: validProfile() }),
    );
  });

  afterEach(() => setInvoiceProviderForTests(null));

  it.each(['webhook', 'consulta', 'conciliacion'] as OrigenTransicion[])(
    'APROBADO via %s creates one pending_issue invoice and asks the provider once',
    async (origen) => {
      await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), origen);
      const invoices = await Invoice.find({ tenantId: tenant }).lean();
      expect(invoices).toHaveLength(1);
      const inv = invoices[0]!;
      expect(inv).toMatchObject({
        status: 'pending_issue',
        provider: 'manual',
        paymentReference: pago.reference,
        period: 'trimestral',
        vatRatePct: '19',
        number: null,
        cufe: null,
        pdfKey: null,
        xmlKey: null,
        issuedAt: null,
        issuedBy: null,
        concept: 'Suscripción SofiApp — Plan Pro — Trimestral',
      });
      expect(inv.paymentId.toString()).toBe(pago._id);
      expect(inv.baseAmount.toString()).toBe('83949.58');
      expect(inv.vatAmount.toString()).toBe('15950.42');
      expect(inv.totalAmount.toString()).toBe('99900.00');
      expect(inv.buyer?.legalName).toBe('Empresa de Prueba SAS');
      expect(inv.issuer.legalName).toBe('SofiApp');
      expect(inv.paidAt).toBeInstanceOf(Date);
      expect(requestIssue).toHaveBeenCalledTimes(1);
      expect(requestIssue).toHaveBeenCalledWith({
        tenantId: tenant,
        invoiceId: inv._id.toString(),
      });
    },
  );

  it('the same event twice and two concurrent applications leave a single invoice', async () => {
    await Promise.all([
      aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook'),
      aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'consulta'),
    ]);
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    expect(await Invoice.countDocuments({ tenantId: tenant })).toBe(1);
    expect(requestIssue).toHaveBeenCalledTimes(1);
  });

  it('a payment without fiscal data creates the invoice with buyer null and activates anyway', async () => {
    const other = (await createTenantWithPrincipal('prueba')).tenantId;
    const noFiscal = await crearPagoPendiente(other, dtoPago());
    await aplicarTransaccionProveedor(other, noFiscal._id, txDe(noFiscal), 'webhook');
    const inv = await Invoice.findOne({ tenantId: other }).lean();
    expect(inv?.buyer).toBeNull();
    expect((await Subscription.findOne({ tenantId: other }).lean())?.estado).toBe('activa');
  });

  it('a provider failure after the commit does not change the payment result', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    requestIssue.mockRejectedValue(new Error('provider down'));
    const r = await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    expect(r).toEqual({ resultado: 'aplicado', estadoPago: 'APROBADO' });
    expect(await Invoice.countDocuments({ tenantId: tenant })).toBe(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'billing: invoice issue request failed',
      expect.objectContaining({ tenantId: tenant }),
    );
  });

  it('a failure creating the invoice aborts the transaction; a retry activates and invoices', async () => {
    setInvoiceProviderForTests({
      get kind(): 'manual' {
        throw new Error('simulated invoice failure');
      },
      acceptsManualIssue: true,
      requestIssue,
    });
    await expect(
      aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook'),
    ).rejects.toThrow('simulated invoice failure');
    expect((await obtenerPago(tenant, pago._id)).estado).toBe('PENDIENTE');
    expect(await Subscription.countDocuments({ tenantId: tenant })).toBe(0);
    expect(await Invoice.countDocuments({ tenantId: tenant })).toBe(0);

    setInvoiceProviderForTests({ kind: 'manual', acceptsManualIssue: true, requestIssue });
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago), 'webhook');
    expect(await Invoice.countDocuments({ tenantId: tenant })).toBe(1);
    expect((await obtenerPago(tenant, pago._id)).estado).toBe('APROBADO');
  });

  it.each([
    ['RECHAZADO', 'DECLINED'],
    ['ERROR', 'ERROR'],
    ['ANULADO', 'VOIDED'],
    ['EXPIRADO', 'EXPIRED'],
    ['PENDIENTE', 'PENDING'],
  ] as const)('%s creates no invoice', async (estado, estadoProveedor) => {
    await aplicarTransaccionProveedor(tenant, pago._id, txDe(pago, { estado, estadoProveedor }), 'webhook');
    expect(await Invoice.countDocuments({})).toBe(0);
    expect(requestIssue).not.toHaveBeenCalled();
  });

  it('a manual activation never invoices', async () => {
    const other = (await createTenantWithPrincipal('prueba')).tenantId;
    const planId = await createPayablePlan();
    await activateSubscriptionManually(other, planId, 'mensual', new Types.ObjectId().toHexString());
    expect(await Invoice.countDocuments({})).toBe(0);
    expect(await Tenant.countDocuments({ _id: other })).toBe(1);
  });
});
