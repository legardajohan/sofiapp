import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminRevenuePage } from './AdminRevenuePage.js';
import { getRevenueOverview } from '../../../api/admin-revenue.js';
import type { RevenueOverview, TenantRenewalRow } from '../types/index.js';

vi.mock('../../../api/admin-revenue.js', () => ({ getRevenueOverview: vi.fn() }));
const mockGet = vi.mocked(getRevenueOverview);

function row(name: string, over: Partial<TenantRenewalRow> = {}): TenantRenewalRow {
  return {
    tenantId: `id-${name}`, name, slug: name.toLowerCase(), tenantStatus: 'activo',
    plan: { id: 'p1', name: 'Pro' }, period: 'mensual', validUntil: '2026-12-09T05:00:00.000Z',
    autoRenew: true, renewalIssue: null, ...over,
  };
}

function overview(over: Partial<RevenueOverview> = {}): RevenueOverview {
  return {
    generatedAt: '2026-12-05T15:00:00.000Z',
    month: { label: '2026-12', timeZone: 'America/Bogota', from: '2026-12-01T05:00:00.000Z', to: '2027-01-01T05:00:00.000Z' },
    mrr: { totalCop: '1450000.00', baseCop: '1218487.39', subscriptions: 9, byPeriod: { mensual: 4, trimestral: 2, semestral: 1, anual: 2 } },
    monthCharges: {
      approved: {
        count: 6, amountCop: '2390000.00',
        byOrigin: { checkout: { count: 4, amountCop: '1990000.00' }, renewal: { count: 2, amountCop: '400000.00' } },
      },
      declined: 2, errored: 1,
    },
    manualActivations: { active: 3 },
    subscriptions: { active: 12, expired: 1, noPlan: 1 },
    expiringSoon: { days: 7, withAutoRenew: 1, total: 2, items: [row('Acme'), row('Beta', { autoRenew: false, renewalIssue: 'price_missing' })] },
    expired: { total: 1, items: [row('Gamma', { validUntil: '2026-12-01T05:00:00.000Z' })] },
    noPlan: { total: 0, items: [] },
    pendingInvoices: { count: 3, totalAmountCop: '750000.00', oldestAgeHours: 80, byAge: { under24h: 1, from24hTo72h: 1, over72h: 1 } },
    ...over,
  };
}

function renderPage(): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <AdminRevenuePage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe('AdminRevenuePage', () => {
  it('shows the four indicators', async () => {
    mockGet.mockResolvedValue(overview());
    renderPage();
    expect(await screen.findByText('MRR')).toBeInTheDocument();
    expect(screen.getByText(/1\.450\.000/)).toBeInTheDocument();
    expect(screen.getByText(/Sin IVA/)).toBeInTheDocument();
    expect(screen.getByText(/6 aprobados · 2 rechazados · 1 con error/)).toBeInTheDocument();
    expect(screen.getByText(/Compras 4 · Renovaciones 2/)).toBeInTheDocument();
    expect(screen.getByText(/No suman al MRR/)).toBeInTheDocument();
    expect(screen.getByText('Facturas por emitir')).toBeInTheDocument();
    expect(screen.getByText(/hace 3 días/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Facturas DIAN' })).toHaveAttribute('href', '/admin/invoices');
    expect(screen.getByText('Diciembre de 2026, hora de Colombia')).toBeInTheDocument();
  });

  it('lists tenants with badges and deep links, and switches tabs', async () => {
    mockGet.mockResolvedValue(overview());
    renderPage();
    const link = await screen.findByRole('link', { name: 'Acme' });
    expect(link).toHaveAttribute('href', '/admin/tenants?search=acme&open=id-Acme');
    expect(screen.getByText('Sin precio')).toBeInTheDocument();
    expect(screen.getByText('Encendido')).toBeInTheDocument();
    expect(screen.getByText('Apagado')).toBeInTheDocument();
    expect(screen.getByText('1 de 2 con cobro automático')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Vencidas · 1/ }));
    expect(await screen.findByRole('link', { name: 'Gamma' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Sin plan · 0/ }));
    expect(await screen.findByText('Todas las empresas tienen plan')).toBeInTheDocument();
  });

  it('shows the truncation note when total exceeds items', async () => {
    mockGet.mockResolvedValue(overview({ expiringSoon: { days: 7, withAutoRenew: 0, total: 80, items: [row('Acme')] } }));
    renderPage();
    expect(await screen.findByText('Mostrando 1 de 80')).toBeInTheDocument();
  });

  it('shows the empty invoice message', async () => {
    mockGet.mockResolvedValue(overview({
      pendingInvoices: { count: 0, totalAmountCop: '0.00', oldestAgeHours: null, byAge: { under24h: 0, from24hTo72h: 0, over72h: 0 } },
    }));
    renderPage();
    expect(await screen.findByText('Todas las facturas están emitidas')).toBeInTheDocument();
  });

  it('shows an error with retry that requests again', async () => {
    mockGet.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(overview());
    renderPage();
    const alert = await screen.findByRole('alert');
    await userEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('MRR')).toBeInTheDocument();
  });
});
