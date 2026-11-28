import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { setMediaStorageForTests } from '../../integrations/storage/index.js';
import { asegurarIndicesBilling } from '../billing/billing.fixtures.js';
import { cookie, createTenantWithPrincipal } from '../billing/billing.test-helpers.js';
import { Invoice } from './invoice.model.js';
import {
  createPendingInvoiceFor,
  makeStorageDouble,
  PDF_BYTES,
  superadminToken,
  VALID_CUFE,
  XML_BYTES,
  type IStorageDouble,
} from './invoice.test-helpers.js';

let double: IStorageDouble;

beforeEach(async () => {
  await asegurarIndicesBilling();
  await Invoice.deleteMany({});
  double = makeStorageDouble(true);
  setMediaStorageForTests(double.storage);
});
afterEach(() => setMediaStorageForTests(null));

describe('HU-BILL-07 — multi-tenant isolation of invoices', () => {
  it('approving the payment of A creates an invoice only in A', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    await createPendingInvoiceFor(a.tenantId);
    expect(await Invoice.countDocuments({ tenantId: a.tenantId })).toBe(1);
    expect(await Invoice.countDocuments({ tenantId: b.tenantId })).toBe(0);
  });

  it('the history of A never includes the invoice of B', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    await createPendingInvoiceFor(a.tenantId);
    const invB = await createPendingInvoiceFor(b.tenantId);
    const r = await request(app).get('/api/billing/payments').set(cookie(a.token));
    const ids = (r.body.data as { invoice: { id: string } | null }[]).map((i) => i.invoice?.id);
    expect(ids).toHaveLength(1);
    expect(ids).not.toContain(invB._id.toString());
  });

  it('downloading with the invoiceId of B as A is a 404 and never touches the storage', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    const invB = await createPendingInvoiceFor(b.tenantId);
    await Invoice.collection.updateOne(
      { _id: invB._id },
      { $set: { status: 'issued', number: 'FE-B', cufe: VALID_CUFE, pdfKey: 'b/pdf', xmlKey: 'b/xml' } },
    );
    const r = await request(app)
      .get(`/api/billing/invoices/${invB._id}/files/pdf`)
      .set(cookie(a.token));
    expect(r.status).toBe(404);
    expect(double.urlFirmada).not.toHaveBeenCalled();
    expect(double.leer).not.toHaveBeenCalled();
  });

  it('superadmin detail and issue with tenantId = A and the invoiceId of B are 404 without writes', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    const invB = await createPendingInvoiceFor(b.tenantId);
    const sa = cookie(superadminToken());

    const detail = await request(app).get(`/api/admin/invoices/${a.tenantId}/${invB._id}`).set(sa);
    expect(detail.status).toBe(404);

    const issue = await request(app)
      .post(`/api/admin/invoices/${a.tenantId}/${invB._id}/issue`)
      .set(sa)
      .field('number', 'FE-1')
      .field('cufe', VALID_CUFE)
      .attach('pdf', PDF_BYTES, { filename: 'f.pdf', contentType: 'application/pdf' })
      .attach('xml', XML_BYTES, { filename: 'f.xml', contentType: 'application/xml' });
    expect(issue.status).toBe(404);
    expect(double.guardar).not.toHaveBeenCalled();
    expect((await Invoice.findById(invB._id).lean())?.status).toBe('pending_issue');
  });
});
