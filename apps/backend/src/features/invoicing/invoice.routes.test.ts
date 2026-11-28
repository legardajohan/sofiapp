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
  plainAdminToken,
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

async function issuedInvoiceFor(tenantId: string): Promise<string> {
  const inv = await createPendingInvoiceFor(tenantId);
  await double.storage.guardar({ key: 'k/pdf', contenido: PDF_BYTES, mimeType: 'application/pdf' });
  await double.storage.guardar({ key: 'k/xml', contenido: XML_BYTES, mimeType: 'application/xml' });
  await Invoice.collection.updateOne(
    { _id: inv._id },
    {
      $set: {
        status: 'issued',
        number: 'FE-1',
        cufe: VALID_CUFE,
        pdfKey: 'k/pdf',
        xmlKey: 'k/xml',
        issuedAt: new Date(),
      },
    },
  );
  double.guardar.mockClear();
  return inv._id.toString();
}

describe('HU-BILL-07 — GET /api/billing/invoices/:invoiceId/files/:kind', () => {
  it('redirects (302) to a 300 s signed URL for an issued invoice', async () => {
    const t = await createTenantWithPrincipal('activo');
    const id = await issuedInvoiceFor(t.tenantId);
    const r = await request(app).get(`/api/billing/invoices/${id}/files/pdf`).set(cookie(t.token));
    expect(r.status).toBe(302);
    expect(r.headers['location']).toBe('https://spaces.test/k/pdf?ttl=300');
    expect(double.urlFirmada).toHaveBeenCalledWith('k/pdf', 300);
    const xml = await request(app).get(`/api/billing/invoices/${id}/files/xml`).set(cookie(t.token));
    expect(xml.headers['location']).toBe('https://spaces.test/k/xml?ttl=300');
  });

  it('streams the file as an attachment when the driver cannot sign (local)', async () => {
    const local = makeStorageDouble(false);
    local.objects.set('k/pdf', PDF_BYTES);
    setMediaStorageForTests(local.storage);
    const t = await createTenantWithPrincipal('activo');
    const inv = await createPendingInvoiceFor(t.tenantId);
    await Invoice.collection.updateOne(
      { _id: inv._id },
      { $set: { status: 'issued', number: 'FE-9', cufe: 'd'.repeat(96), pdfKey: 'k/pdf', xmlKey: 'k/xml' } },
    );
    const r = await request(app)
      .get(`/api/billing/invoices/${inv._id}/files/pdf`)
      .set(cookie(t.token))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('application/pdf');
    expect(r.headers['content-disposition']).toBe('attachment; filename="factura-FE-9.pdf"');
    expect((r.body as Buffer).equals(PDF_BYTES)).toBe(true);
  });

  it('409 while the invoice is still pending_issue', async () => {
    const t = await createTenantWithPrincipal('activo');
    const inv = await createPendingInvoiceFor(t.tenantId);
    const r = await request(app).get(`/api/billing/invoices/${inv._id}/files/pdf`).set(cookie(t.token));
    expect(r.status).toBe(409);
    expect(r.body.message).toBe('La factura aún no se ha emitido.');
    expect(double.urlFirmada).not.toHaveBeenCalled();
  });

  it('400 for an unknown kind, 401 without a token', async () => {
    const t = await createTenantWithPrincipal('activo');
    const id = await issuedInvoiceFor(t.tenantId);
    expect(
      (await request(app).get(`/api/billing/invoices/${id}/files/docx`).set(cookie(t.token))).status,
    ).toBe(400);
    expect((await request(app).get(`/api/billing/invoices/${id}/files/pdf`)).status).toBe(401);
  });

  it('403 for a non-principal admin and for a superadmin', async () => {
    const t = await createTenantWithPrincipal('activo');
    const id = await issuedInvoiceFor(t.tenantId);
    const plain = await request(app)
      .get(`/api/billing/invoices/${id}/files/pdf`)
      .set(cookie(plainAdminToken(t.tenantId)));
    const sa = await request(app)
      .get(`/api/billing/invoices/${id}/files/pdf`)
      .set(cookie(superadminToken()));
    expect(plain.status).toBe(403);
    expect(sa.status).toBe(403);
  });
});

describe('HU-BILL-07 — GET /api/billing/payments carries the invoice summary', () => {
  it('shows issued and pending invoices without CUFE or keys, and null when there is none', async () => {
    const t = await createTenantWithPrincipal('activo');
    const id = await issuedInvoiceFor(t.tenantId);
    await createPendingInvoiceFor(t.tenantId);

    const r = await request(app).get('/api/billing/payments').set(cookie(t.token));
    expect(r.status).toBe(200);
    const items = r.body.data as { invoice: { id: string; status: string; number: string | null } | null }[];
    expect(items).toHaveLength(2);
    const byStatus = Object.fromEntries(items.map((i) => [i.invoice?.status ?? 'none', i.invoice]));
    expect(byStatus['issued']).toMatchObject({ id, number: 'FE-1' });
    expect(byStatus['pending_issue']).toMatchObject({ number: null, issuedAt: null });
    const raw = JSON.stringify(r.body);
    expect(raw).not.toContain(VALID_CUFE);
    expect(raw).not.toContain('k/pdf');
  });

  it('invoice is null for a payment without invoice and 403 for a non-principal admin', async () => {
    const t = await createTenantWithPrincipal('activo');
    const { crearPagoPendiente } = await import('../billing/payment.service.js');
    const { dtoPago } = await import('../billing/billing.fixtures.js');
    await crearPagoPendiente(t.tenantId, dtoPago());
    const r = await request(app).get('/api/billing/payments').set(cookie(t.token));
    expect(r.body.data[0].invoice).toBeNull();
    const plain = await request(app)
      .get('/api/billing/payments')
      .set(cookie(plainAdminToken(t.tenantId)));
    expect(plain.status).toBe(403);
  });
});
