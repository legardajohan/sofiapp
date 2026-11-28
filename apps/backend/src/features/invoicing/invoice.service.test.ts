import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { setInvoiceProviderForTests } from '../../integrations/invoicing/invoice-provider.factory.js';
import { setMediaStorageForTests } from '../../integrations/storage/index.js';
import { logger } from '../../utils/logger.js';
import { asegurarIndicesBilling, dtoPago } from '../billing/billing.fixtures.js';
import { createPayablePlan, createTenantWithPrincipal, validProfile } from '../billing/billing.test-helpers.js';
import { Payment } from '../billing/payment.model.js';
import { crearPagoPendiente } from '../billing/payment.service.js';
import { Invoice } from './invoice.model.js';
import {
  createPendingInvoice,
  getInvoiceFileAccess,
  requestInvoiceIssue,
} from './invoice.service.js';
import { createPendingInvoiceFor, makeStorageDouble } from './invoice.test-helpers.js';

/** Runs `createPendingInvoice` inside a real transaction, like the activation does. */
async function inTransaction(tenantId: string, paymentId: string): Promise<{ created: boolean; invoiceId: string }> {
  const session = await mongoose.startSession();
  try {
    let result: { created: boolean; invoiceId: string } | undefined;
    await session.withTransaction(async () => {
      result = await createPendingInvoice(tenantId, paymentId, { session });
    });
    return result as { created: boolean; invoiceId: string };
  } finally {
    await session.endSession();
  }
}

async function approvedPayment(tenantId: string, fiscal = true): Promise<string> {
  const planId = await createPayablePlan('Pro');
  const p = await crearPagoPendiente(
    tenantId,
    dtoPago({ planId, ...(fiscal ? { fiscalData: validProfile() } : {}) }),
  );
  await Payment.collection.updateOne(
    { _id: new Types.ObjectId(p._id) },
    { $set: { estado: 'APROBADO', finalizadoEn: new Date('2026-11-20T10:00:00Z') } },
  );
  return p._id;
}

beforeEach(async () => {
  await asegurarIndicesBilling();
  await Invoice.deleteMany({});
  vi.restoreAllMocks();
});
afterEach(() => {
  setInvoiceProviderForTests(null);
  setMediaStorageForTests(null);
});

describe('HU-BILL-07 — createPendingInvoice', () => {
  it('creates the invoice with the frozen snapshot of the payment', async () => {
    const t = (await createTenantWithPrincipal('prueba')).tenantId;
    const paymentId = await approvedPayment(t);
    const r = await inTransaction(t, paymentId);
    expect(r.created).toBe(true);
    const inv = await Invoice.findById(r.invoiceId).lean();
    expect(inv).toMatchObject({
      status: 'pending_issue',
      provider: 'manual',
      period: 'trimestral',
      vatRatePct: '19',
      concept: 'Suscripción SofiApp — Plan Pro — Trimestral',
    });
    expect(inv?.tenantId.toString()).toBe(t);
    expect(inv?.paidAt.toISOString()).toBe('2026-11-20T10:00:00.000Z');
    expect(inv?.buyer?.documentNumber).toBe('900123456');
    expect(inv?.totalAmount.toString()).toBe('119000.00');
  });

  it('a second call returns created: false and leaves an issued invoice untouched', async () => {
    const t = (await createTenantWithPrincipal('prueba')).tenantId;
    const paymentId = await approvedPayment(t);
    const first = await inTransaction(t, paymentId);
    await Invoice.collection.updateOne(
      { _id: new Types.ObjectId(first.invoiceId) },
      { $set: { status: 'issued', number: 'FE-1' } },
    );
    const second = await inTransaction(t, paymentId);
    expect(second).toEqual({ created: false, invoiceId: first.invoiceId });
    expect(await Invoice.countDocuments({})).toBe(1);
    expect((await Invoice.findById(first.invoiceId).lean())?.status).toBe('issued');
  });

  it('stores buyer null for a payment without fiscal data', async () => {
    const t = (await createTenantWithPrincipal('prueba')).tenantId;
    const r = await inTransaction(t, await approvedPayment(t, false));
    expect((await Invoice.findById(r.invoiceId).lean())?.buyer).toBeNull();
  });

  it('409 for a payment that is not approved', async () => {
    const t = (await createTenantWithPrincipal('prueba')).tenantId;
    const p = await crearPagoPendiente(t, dtoPago());
    await expect(inTransaction(t, p._id)).rejects.toMatchObject({ statusCode: 409 });
    expect(await Invoice.countDocuments({})).toBe(0);
  });

  it('404 for a payment of another tenant, writing nothing', async () => {
    const a = (await createTenantWithPrincipal('prueba')).tenantId;
    const b = (await createTenantWithPrincipal('prueba')).tenantId;
    const paymentId = await approvedPayment(b);
    await expect(inTransaction(a, paymentId)).rejects.toMatchObject({ statusCode: 404 });
    expect(await Invoice.countDocuments({})).toBe(0);
  });
});

describe('HU-BILL-07 — requestInvoiceIssue', () => {
  it('does not throw when the provider fails and warns with ids only', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    setInvoiceProviderForTests({
      kind: 'manual',
      acceptsManualIssue: true,
      requestIssue: () => Promise.reject(new Error('boom: secret detail')),
    });
    await expect(requestInvoiceIssue('t1', 'i1')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('billing: invoice issue request failed', {
      tenantId: 't1',
      invoiceId: 'i1',
    });
  });
});

describe('HU-BILL-07 — getInvoiceFileAccess', () => {
  async function issued(tenantId: string): Promise<string> {
    const inv = await createPendingInvoiceFor(tenantId);
    await Invoice.collection.updateOne(
      { _id: inv._id },
      { $set: { status: 'issued', number: 'FE-5', cufe: 'e'.repeat(96), pdfKey: 'x/pdf', xmlKey: 'x/xml' } },
    );
    return inv._id.toString();
  }

  it('409 when pending, redirect with TTL 300 when signed, stream with file name when not', async () => {
    const t = (await createTenantWithPrincipal('prueba')).tenantId;
    const pending = await createPendingInvoiceFor(t);
    await expect(getInvoiceFileAccess(t, pending._id.toString(), 'pdf')).rejects.toMatchObject({
      statusCode: 409,
    });

    const id = await issued(t);
    const signed = makeStorageDouble(true);
    setMediaStorageForTests(signed.storage);
    expect(await getInvoiceFileAccess(t, id, 'pdf')).toEqual({
      mode: 'redirect',
      url: 'https://spaces.test/x/pdf?ttl=300',
    });

    const local = makeStorageDouble(false);
    local.objects.set('x/xml', Buffer.from('<a/>'));
    setMediaStorageForTests(local.storage);
    const access = await getInvoiceFileAccess(t, id, 'xml');
    expect(access).toMatchObject({ mode: 'stream', fileName: 'factura-FE-5.xml', sizeBytes: 4 });
  });

  it('logs only ids and the kind, never the signed URL', async () => {
    const t = (await createTenantWithPrincipal('prueba')).tenantId;
    const id = await issued(t);
    setMediaStorageForTests(makeStorageDouble(true).storage);
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await getInvoiceFileAccess(t, id, 'pdf');
    expect(JSON.stringify(info.mock.calls)).not.toContain('spaces.test');
  });
});
