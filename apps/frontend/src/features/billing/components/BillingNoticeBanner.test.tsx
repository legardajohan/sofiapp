import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BillingNoticeBanner } from './BillingNoticeBanner.js';
import { BillingPage } from '../pages/BillingPage.js';
import {
  fetchFiscalProfile,
  fetchPaymentMethod,
  fetchPayments,
  fetchPlans,
  fetchSubscription,
  fetchTerms,
} from '../api.js';
import { useCheckoutStore } from '../useCheckoutStore.js';
import { useAuthStore } from '@/stores/authStore';
import { fetchMe } from '@/features/auth/api';
import { CATALOG, COMPLETE_PROFILE, NO_CARD_VIEW, NO_PLAN, PAYMENTS, TERMS, activeSubscription } from '../billing.test-fixtures.js';

vi.mock('@/features/auth/api', () => ({ fetchMe: vi.fn(), logout: vi.fn() }));

vi.mock('../api.js', () => ({
  fetchAttemptStatus: vi.fn(),
  fetchSubscription: vi.fn(),
  fetchPlans: vi.fn(),
  fetchFiscalProfile: vi.fn(),
  updateFiscalProfile: vi.fn(),
  fetchTerms: vi.fn(),
  createAttempt: vi.fn(),
  fetchPayments: vi.fn(),
  fetchPaymentMethod: vi.fn(),
  savePaymentMethod: vi.fn(),
  removePaymentMethod: vi.fn(),
  setAutoRenew: vi.fn(),
}));

function LocationProbe(): React.ReactElement {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function Shell(): React.ReactElement {
  return (
    <>
      <BillingNoticeBanner />
      <LocationProbe />
    </>
  );
}

function mount(route = '/inbox'): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/settings/billing" element={<><Shell /><BillingPage /></>} />
          <Route path="/settings/billing/return" element={<Shell />} />
          <Route path="*" element={<Shell />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function setUser(overrides: { rol?: 'admin' | 'superadmin'; esPrincipal?: boolean; sub?: string } = {}): void {
  useAuthStore.setState({
    status: 'authenticated',
    user: {
      sub: overrides.sub ?? 'u1',
      nombre: 'Ana',
      rol: overrides.rol ?? 'admin',
      rolEmpresa: 'administrador',
      esPrincipal: overrides.esPrincipal ?? true,
    },
  } as never);
}

const region = (): HTMLElement | null => screen.queryByRole('region', { name: 'Aviso de facturación' });

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  useCheckoutStore.getState().close();
  setUser();
  vi.mocked(fetchPlans).mockResolvedValue(CATALOG);
  vi.mocked(fetchFiscalProfile).mockResolvedValue(COMPLETE_PROFILE);
  vi.mocked(fetchTerms).mockResolvedValue(TERMS);
  vi.mocked(fetchPaymentMethod).mockResolvedValue(NO_CARD_VIEW);
  vi.mocked(fetchPayments).mockResolvedValue(PAYMENTS);
  vi.mocked(fetchSubscription).mockResolvedValue(NO_PLAN);
  vi.mocked(fetchMe).mockResolvedValue({ subscriptionRequired: false } as never);
});

describe('BillingNoticeBanner', () => {
  it('shows the no-plan notice with the CTA (CA 1)', async () => {
    mount();
    expect(await screen.findByText(/Aún no tienes un plan/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/settings/billing?plans=open');
  });

  it('shows the expired notice with the plan name (CA 2)', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(
      activeSubscription({ estado: 'vencida', planName: 'Pro', daysRemaining: 0 }),
    );
    mount();
    expect(await screen.findByText(/Tu plan Pro venció el/)).toBeInTheDocument();
  });

  it.each([
    [7, 'Quedan 7 días'],
    [1, 'Queda 1 día'],
    [0, 'Vence hoy'],
  ])('shows the expiring notice with %i days left (CA 3)', async (days, text) => {
    vi.mocked(fetchSubscription).mockResolvedValue(activeSubscription({ daysRemaining: days }));
    mount();
    expect(await screen.findByText(new RegExp(`vence el .*${text}`))).toBeInTheDocument();
  });

  it('shows nothing with 8 days left (CA 4)', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(activeSubscription({ daysRemaining: 8 }));
    mount();
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalled());
    expect(region()).toBeNull();
  });

  it.each([
    ['non-principal admin', { esPrincipal: false }],
    ['superadmin', { rol: 'superadmin' as const, esPrincipal: false }],
  ])('does not render nor fetch for a %s (CA 5)', async (_label, overrides) => {
    setUser(overrides);
    mount();
    await new Promise((r) => setTimeout(r, 20));
    expect(region()).toBeNull();
    expect(fetchSubscription).not.toHaveBeenCalled();
  });

  it('opens the purchase modal at step 1 from the CTA (CA 6)', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('link', { name: 'Ver planes' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Elige tu plan');
  });

  it('stays hidden after dismissing, until the kind or user changes (CA 7)', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Ocultar aviso' }));
    expect(region()).toBeNull();
    expect(sessionStorage.getItem('sofiapp.billingNotice.dismissed')).toBe('u1:no-plan');

    document.body.innerHTML = '';
    mount();
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalledTimes(2));
    expect(region()).toBeNull();

    document.body.innerHTML = '';
    vi.mocked(fetchSubscription).mockResolvedValue(activeSubscription({ estado: 'vencida', daysRemaining: 0 }));
    mount();
    expect(await screen.findByText(/venció el/)).toBeInTheDocument();

    document.body.innerHTML = '';
    sessionStorage.setItem('sofiapp.billingNotice.dismissed', 'u1:no-plan');
    vi.mocked(fetchSubscription).mockResolvedValue(NO_PLAN);
    setUser({ sub: 'u2' });
    mount();
    expect(await screen.findByText(/Aún no tienes un plan/)).toBeInTheDocument();
  });

  it.each(['/settings/billing', '/settings/billing/return'])('is hidden on %s (CA 8)', async (route) => {
    mount(route);
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalled());
    expect(region()).toBeNull();
  });

  it('paints nothing and does not toast while loading or on error (CA 9)', async () => {
    vi.mocked(fetchSubscription).mockRejectedValue(new Error('boom'));
    mount();
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalled());
    expect(region()).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is hidden while the tenant is locked (HU-BILL-11 CA 13)', async () => {
    vi.mocked(fetchMe).mockResolvedValue({ subscriptionRequired: true } as never);
    mount();
    await waitFor(() => expect(fetchMe).toHaveBeenCalled());
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(region()).toBeNull();
  });

  it('is a non-modal region (CA 10)', async () => {
    mount();
    expect(await screen.findByRole('region', { name: 'Aviso de facturación' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
