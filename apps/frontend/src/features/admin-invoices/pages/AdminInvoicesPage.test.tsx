import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminInvoicesPage } from './AdminInvoicesPage.js';
import { fetchInvoiceDetail, fetchPendingInvoices, issueInvoice } from '../../../api/admin-invoices.js';
import type { IAdminInvoiceDetail, IPaginatedAdminInvoices } from '../types/index.js';

vi.mock('../../../api/admin-invoices.js', () => ({
  fetchPendingInvoices: vi.fn(),
  fetchInvoiceDetail: vi.fn(),
  issueInvoice: vi.fn(),
}));

const mockList = vi.mocked(fetchPendingInvoices);
const mockDetail = vi.mocked(fetchInvoiceDetail);
const mockIssue = vi.mocked(issueInvoice);

const LIST: IPaginatedAdminInvoices = {
  page: 1,
  limit: 20,
  total: 1,
  data: [
    {
      id: 'inv1',
      tenantId: 't1',
      tenantName: 'Acme SAS',
      buyerLegalName: 'Acme Legal SAS',
      totalAmount: '99900.00',
      createdAt: '2026-11-20T15:00:00.000Z',
      ageHours: 72,
    },
  ],
};

const DETAIL: IAdminInvoiceDetail = {
  id: 'inv1',
  tenantId: 't1',
  tenantName: 'Acme SAS',
  status: 'pending_issue',
  buyer: {
    documentType: 'NIT',
    documentNumber: '900123456',
    checkDigit: '7',
    legalName: 'Acme Legal SAS',
    billingEmail: 'facturacion@acme.co',
    phone: '3001234567',
    address: 'Calle 1 # 2-3',
    state: 'Antioquia',
    city: 'Medellín',
    taxResponsibilities: ['O-13'],
  },
  buyerMissing: false,
  issuer: { legalName: 'SofiApp', nit: null, checkDigit: null, address: null, city: null, email: null },
  issuerIncomplete: true,
  concept: 'Suscripción SofiApp — Plan Pro — Trimestral',
  period: 'trimestral',
  planId: 'p1',
  planVersion: 1,
  paymentReference: 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA',
  paidAt: '2026-11-20T15:00:00.000Z',
  currency: 'COP',
  vatRatePct: '19',
  baseAmount: '83949.58',
  vatAmount: '15950.42',
  totalAmount: '99900.00',
  number: null,
  cufe: null,
  issuedAt: null,
  issuedBy: null,
  createdAt: '2026-11-20T15:00:00.000Z',
  ageHours: 72,
};

const CUFE = 'a'.repeat(96);

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AdminInvoicesPage />
    </QueryClientProvider>,
  );
}

function pdf(size = 10, name = 'f.pdf', type = 'application/pdf'): File {
  return new File([new Uint8Array(size)], name, { type });
}
function xml(): File {
  return new File(['<a/>'], 'f.xml', { type: 'text/xml' });
}

async function openDetail(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /emitir/i }));
  await screen.findByText('Concepto y montos');
}

describe('AdminInvoicesPage (HU-BILL-07)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockList.mockResolvedValue(LIST);
    mockDetail.mockResolvedValue(DETAIL);
  });

  it('lists the pending invoices with a readable age', async () => {
    renderPage();
    expect(await screen.findByText('Acme SAS')).toBeInTheDocument();
    expect(screen.getByText('Acme Legal SAS')).toBeInTheDocument();
    expect(screen.getByText('hace 3 días')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    mockList.mockResolvedValue({ ...LIST, data: [], total: 0 });
    renderPage();
    expect(await screen.findByText('No hay facturas por emitir.')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    mockList.mockRejectedValue(new Error('boom'));
    renderPage();
    expect(await screen.findByText(/No se pudieron cargar/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('copies the raw value, not the formatted one', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    renderPage();
    await openDetail(user);
    await user.click(screen.getByRole('button', { name: 'Copiar Base gravable' }));
    expect(write).toHaveBeenCalledWith('83949.58');
  });

  it('warns when the buyer is missing', async () => {
    mockDetail.mockResolvedValue({ ...DETAIL, buyer: null, buyerMissing: true });
    const user = userEvent.setup();
    renderPage();
    await openDetail(user);
    expect(screen.getByText(/confírmalos con la empresa/)).toBeInTheDocument();
  });

  it('keeps the button disabled until the four fields are valid', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDetail(user);
    const submit = screen.getByRole('button', { name: 'Registrar factura' });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText('Número de factura'), 'fe 1001');
    await user.type(screen.getByLabelText('CUFE'), CUFE);
    await user.upload(screen.getByLabelText('Archivo PDF'), pdf());
    expect(submit).toBeDisabled();
    await user.upload(screen.getByLabelText('Archivo XML'), xml());
    expect(submit).toBeEnabled();
  });

  it('flags a file over 5 MB', async () => {
    const user = userEvent.setup();
    renderPage();
    await openDetail(user);
    await user.upload(screen.getByLabelText('Archivo PDF'), pdf(5 * 1024 * 1024 + 1));
    expect(await screen.findByText(/Pesa más de 5 MB/)).toBeInTheDocument();
  });

  it('flags a wrong extension', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderPage();
    await openDetail(user);
    await user.upload(
      screen.getByLabelText('Archivo XML'),
      new File(['x'], 'f.txt', { type: 'text/plain' }),
    );
    expect(await screen.findByText(/El archivo debe ser un XML/)).toBeInTheDocument();
  });

  it('submits the form data and closes the panel', async () => {
    mockIssue.mockResolvedValue({ ...DETAIL, status: 'issued' });
    const user = userEvent.setup();
    renderPage();
    await openDetail(user);
    await user.type(screen.getByLabelText('Número de factura'), 'fe 1001');
    await user.type(screen.getByLabelText('CUFE'), CUFE.toUpperCase());
    await user.upload(screen.getByLabelText('Archivo PDF'), pdf());
    await user.upload(screen.getByLabelText('Archivo XML'), xml());
    await user.click(screen.getByRole('button', { name: 'Registrar factura' }));

    await waitFor(() => expect(mockIssue).toHaveBeenCalledTimes(1));
    const [tenantId, invoiceId, payload] = mockIssue.mock.calls[0]!;
    expect([tenantId, invoiceId]).toEqual(['t1', 'inv1']);
    expect(payload).toMatchObject({ number: 'FE1001', cufe: CUFE });
    expect(payload.pdf).toBeInstanceOf(File);
    await waitFor(() => expect(screen.queryByText('Concepto y montos')).toBeNull());
  });

  it('shows the backend error and keeps the panel open', async () => {
    mockIssue.mockRejectedValue(
      Object.assign(new Error('x'), {
        isAxiosError: true,
        response: { data: { message: 'Ese número o CUFE ya está registrado en otra factura.' } },
      }),
    );
    const user = userEvent.setup();
    renderPage();
    await openDetail(user);
    await user.type(screen.getByLabelText('Número de factura'), 'FE1');
    await user.type(screen.getByLabelText('CUFE'), CUFE);
    await user.upload(screen.getByLabelText('Archivo PDF'), pdf());
    await user.upload(screen.getByLabelText('Archivo XML'), xml());
    await user.click(screen.getByRole('button', { name: 'Registrar factura' }));
    expect(await screen.findByText(/ya está registrado/)).toBeInTheDocument();
    expect(screen.getByText('Concepto y montos')).toBeInTheDocument();
  });
});
