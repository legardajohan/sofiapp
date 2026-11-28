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
  SUPERADMIN_ID,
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

const sa = (): Record<string, string | string[]> => cookie(superadminToken());

function issueRequest(
  tenantId: string,
  invoiceId: string,
  opts: { number?: string; cufe?: string; pdf?: Buffer | null; xml?: Buffer | null } = {},
): request.Test {
  const req = request(app)
    .post(`/api/admin/invoices/${tenantId}/${invoiceId}/issue`)
    .set(sa())
    .field('number', opts.number ?? 'fe-1001')
    .field('cufe', opts.cufe ?? VALID_CUFE.toUpperCase());
  if (opts.pdf !== null) {
    req.attach('pdf', opts.pdf ?? PDF_BYTES, { filename: 'f.pdf', contentType: 'application/pdf' });
  }
  if (opts.xml !== null) {
    req.attach('xml', opts.xml ?? XML_BYTES, { filename: 'f.xml', contentType: 'application/xml' });
  }
  return req;
}

describe('HU-BILL-07 — GET /api/admin/invoices', () => {
  it('401 without a token and 403 for a company admin', async () => {
    expect((await request(app).get('/api/admin/invoices')).status).toBe(401);
    const t = await createTenantWithPrincipal('activo');
    const r = await request(app).get('/api/admin/invoices').set(cookie(plainAdminToken(t.tenantId)));
    expect(r.status).toBe(403);
  });

  it('lists only pending_issue, oldest first, with age and minimal data', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    const older = await createPendingInvoiceFor(a.tenantId);
    const newer = await createPendingInvoiceFor(b.tenantId);
    await Invoice.collection.updateOne(
      { _id: older._id },
      { $set: { createdAt: new Date(Date.now() - 50 * 3_600_000) } },
    );
    const issued = await createPendingInvoiceFor((await createTenantWithPrincipal('prueba')).tenantId);
    await Invoice.collection.updateOne({ _id: issued._id }, { $set: { status: 'issued' } });

    const r = await request(app).get('/api/admin/invoices').set(sa());
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(2);
    expect(r.body.data.map((i: { id: string }) => i.id)).toEqual([
      older._id.toString(),
      newer._id.toString(),
    ]);
    expect(r.body.data[0]).toMatchObject({
      tenantId: a.tenantId,
      buyerLegalName: 'Empresa de Prueba SAS',
      totalAmount: '119000.00',
      ageHours: 50,
    });
    const serialized = JSON.stringify(r.body);
    expect(serialized).not.toContain('facturacion@empresa.co');
    expect(serialized).not.toContain('900123456');
    expect(serialized).not.toContain('3001234567');
  });

  it('paginates and rejects limit over 100', async () => {
    for (let i = 0; i < 3; i += 1) {
      await createPendingInvoiceFor((await createTenantWithPrincipal('prueba')).tenantId);
    }
    const page = await request(app).get('/api/admin/invoices?page=2&limit=2').set(sa());
    expect(page.body.data).toHaveLength(1);
    expect(page.body).toMatchObject({ page: 2, limit: 2, total: 3 });
    expect((await request(app).get('/api/admin/invoices?limit=101').set(sa())).status).toBe(400);
  });
});

describe('HU-BILL-07 — GET /api/admin/invoices/:tenantId/:invoiceId', () => {
  it('returns every field to copy, with strings for money and no storage keys', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    const r = await request(app).get(`/api/admin/invoices/${t.tenantId}/${inv._id}`).set(sa());
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      id: inv._id.toString(),
      status: 'pending_issue',
      baseAmount: '100000.00',
      vatAmount: '19000.00',
      totalAmount: '119000.00',
      vatRatePct: '19',
      buyerMissing: false,
      issuerIncomplete: true,
      currency: 'COP',
    });
    expect(r.body.tenantName).toContain('Empresa-');
    expect(r.body.buyer.legalName).toBe('Empresa de Prueba SAS');
    expect(r.body).not.toHaveProperty('pdfKey');
    expect(r.body).not.toHaveProperty('xmlKey');
  });

  it('flags a missing buyer', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId, { fiscalData: null });
    const r = await request(app).get(`/api/admin/invoices/${t.tenantId}/${inv._id}`).set(sa());
    expect(r.body).toMatchObject({ buyer: null, buyerMissing: true });
  });

  it('404 when the invoice belongs to another tenant, 400 for malformed ids', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(b.tenantId);
    const r = await request(app).get(`/api/admin/invoices/${a.tenantId}/${inv._id}`).set(sa());
    expect(r.status).toBe(404);
    expect(r.body.message).toBe('Factura no encontrada.');
    expect((await request(app).get('/api/admin/invoices/x/y').set(sa())).status).toBe(400);
  });
});

describe('HU-BILL-07 — POST /api/admin/invoices/:tenantId/:invoiceId/issue', () => {
  it('issues the invoice: normalised number, lowercase CUFE, private keys, issuedBy = sub', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    const r = await issueRequest(t.tenantId, inv._id.toString(), { number: ' fe 1001 ' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      status: 'issued',
      number: 'FE1001',
      cufe: VALID_CUFE,
      issuedBy: SUPERADMIN_ID,
    });
    expect(r.body).not.toHaveProperty('pdfKey');
    const saved = await Invoice.findById(inv._id).lean();
    const prefix = `${t.tenantId}/invoices/${inv._id}/`;
    expect(saved?.pdfKey?.startsWith(prefix)).toBe(true);
    expect(saved?.pdfKey?.endsWith('.pdf')).toBe(true);
    expect(saved?.xmlKey?.endsWith('.xml')).toBe(true);
    expect(double.objects.size).toBe(2);
    expect(saved?.issuedAt).toBeInstanceOf(Date);
  });

  it('409 when issued twice and nothing is uploaded the second time', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    await issueRequest(t.tenantId, inv._id.toString());
    const before = await Invoice.findById(inv._id).lean();
    double.guardar.mockClear();
    const r = await issueRequest(t.tenantId, inv._id.toString(), { number: 'FE-2', cufe: 'b'.repeat(96) });
    expect(r.status).toBe(409);
    expect(r.body.message).toBe('La factura ya fue emitida.');
    expect(double.guardar).not.toHaveBeenCalled();
    expect(await Invoice.findById(inv._id).lean()).toEqual(before);
  });

  it('two simultaneous emissions: one wins and the loser files are deleted', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    const [x, y] = await Promise.all([
      issueRequest(t.tenantId, inv._id.toString(), { number: 'FE-A', cufe: 'a'.repeat(96) }),
      issueRequest(t.tenantId, inv._id.toString(), { number: 'FE-B', cufe: 'b'.repeat(96) }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect(double.objects.size).toBe(2);
    const saved = await Invoice.findById(inv._id).lean();
    expect([...double.objects.keys()].sort()).toEqual([saved?.pdfKey, saved?.xmlKey].sort());
  });

  it('400 when a file is missing, with nothing uploaded', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    expect((await issueRequest(t.tenantId, inv._id.toString(), { pdf: null })).status).toBe(400);
    expect((await issueRequest(t.tenantId, inv._id.toString(), { xml: null })).status).toBe(400);
    expect(double.guardar).not.toHaveBeenCalled();
  });

  it('400 with two files in one field or an unknown file field', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    const two = await issueRequest(t.tenantId, inv._id.toString()).attach('pdf', PDF_BYTES, {
      filename: 'g.pdf',
      contentType: 'application/pdf',
    });
    expect(two.status).toBe(400);
    const extra = await issueRequest(t.tenantId, inv._id.toString()).attach('other', PDF_BYTES, {
      filename: 'o.pdf',
      contentType: 'application/pdf',
    });
    expect(extra.status).toBe(400);
    expect(double.guardar).not.toHaveBeenCalled();
  });

  it('413 over 5 MB and 415 for wrong content', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    const big = Buffer.alloc(5 * 1024 * 1024 + 10, 0x20);
    big.write('%PDF-');
    expect((await issueRequest(t.tenantId, inv._id.toString(), { pdf: big })).status).toBe(413);
    expect(
      (await issueRequest(t.tenantId, inv._id.toString(), { pdf: Buffer.from('not a pdf') })).status,
    ).toBe(415);
    expect(
      (await issueRequest(t.tenantId, inv._id.toString(), { xml: Buffer.from('plain') })).status,
    ).toBe(415);
    expect(double.guardar).not.toHaveBeenCalled();
    expect((await Invoice.findById(inv._id).lean())?.status).toBe('pending_issue');
  });

  it('409 for a repeated number or CUFE and the new files are deleted', async () => {
    const a = await createTenantWithPrincipal('prueba');
    const b = await createTenantWithPrincipal('prueba');
    const first = await createPendingInvoiceFor(a.tenantId);
    const second = await createPendingInvoiceFor(b.tenantId);
    await issueRequest(a.tenantId, first._id.toString());
    const sameNumber = await issueRequest(b.tenantId, second._id.toString(), {
      number: 'FE-1001',
      cufe: 'c'.repeat(96),
    });
    expect(sameNumber.status).toBe(409);
    expect(sameNumber.body.message).toBe('Ese número o CUFE ya está registrado en otra factura.');
    const sameCufe = await issueRequest(b.tenantId, second._id.toString(), { number: 'FE-77' });
    expect(sameCufe.status).toBe(409);
    expect(double.objects.size).toBe(2);
    expect((await Invoice.findById(second._id).lean())?.status).toBe('pending_issue');
  });

  it('400 for malformed number, CUFE or an extra body key; 403 for a company admin', async () => {
    const t = await createTenantWithPrincipal('prueba');
    const inv = await createPendingInvoiceFor(t.tenantId);
    const id = inv._id.toString();
    expect((await issueRequest(t.tenantId, id, { number: 'bad number!' })).status).toBe(400);
    expect((await issueRequest(t.tenantId, id, { cufe: 'xyz' })).status).toBe(400);
    expect((await issueRequest(t.tenantId, id).field('extra', 'x')).status).toBe(400);
    const forbidden = await request(app)
      .post(`/api/admin/invoices/${t.tenantId}/${id}/issue`)
      .set(cookie(plainAdminToken(t.tenantId)));
    expect(forbidden.status).toBe(403);
  });
});
