import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BillingPage } from './BillingPage.js';
import {
  fetchFiscalProfile,
  fetchPaymentMethod,
  fetchPayments,
  fetchPlans,
  fetchSubscription,
  fetchTerms,
  updateFiscalProfile,
} from '../api.js';
import { useCheckoutStore } from '../useCheckoutStore.js';
import {
  CARD_VIEW,
  CATALOG,
  COMPLETE_PROFILE,
  EMPTY_RENEWAL,
  NO_CARD_VIEW,
  NO_PLAN,
  PAYMENTS,
  PLAN_1,
  PLAN_2,
  TERMS,
  activeSubscription,
} from '../billing.test-fixtures.js';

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

function mount(route = '/settings/billing'): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route
            path="/settings/billing"
            element={
              <>
                <BillingPage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  useCheckoutStore.getState().close();
  vi.mocked(fetchPlans).mockResolvedValue(CATALOG);
  vi.mocked(fetchFiscalProfile).mockResolvedValue(COMPLETE_PROFILE);
  vi.mocked(fetchTerms).mockResolvedValue(TERMS);
  vi.mocked(fetchPayments).mockResolvedValue(PAYMENTS);
  vi.mocked(fetchSubscription).mockResolvedValue(activeSubscription());
  vi.mocked(fetchPaymentMethod).mockResolvedValue(NO_CARD_VIEW);
});

describe('BillingPage — with a current plan (CA 10)', () => {
  it('shows the contracted plan card, validity, days left and actions, with no form controls', async () => {
    mount();
    expect(await screen.findByRole('heading', { name: 'Plan p2' })).toBeInTheDocument();
    expect(screen.getByText('Recomendado')).toBeInTheDocument();
    expect(screen.getByText('Activa')).toBeInTheDocument();
    expect(screen.getByText(/Vigente del/)).toBeInTheDocument();
    expect(screen.getByText('Quedan 80 días')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Renovar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mejorar plan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(await screen.findByText('FE-1001')).toBeInTheDocument();

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(document.querySelector('form')).toBeNull();
  });

  it.each([
    [1, 'Queda 1 día'],
    [0, 'Vence hoy'],
  ])('days left %i reads «%s»', async (days, text) => {
    vi.mocked(fetchSubscription).mockResolvedValue(activeSubscription({ daysRemaining: days }));
    mount();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('asks to complete the billing data when the profile is incomplete', async () => {
    vi.mocked(fetchFiscalProfile).mockResolvedValue({ ...COMPLETE_PROFILE, complete: false });
    mount();
    expect(await screen.findByText('Completa tus datos de facturación antes de tu próximo pago.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Completar' })).toBeInTheDocument();
  });
});

describe('BillingPage — without plan or expired (CA 11)', () => {
  it('sin_plan shows the empty state and «Ver planes»', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(NO_PLAN);
    vi.mocked(fetchPayments).mockResolvedValue({ ...PAYMENTS, total: 0, data: [] });
    mount();
    expect(await screen.findByText('Aún no tienes un plan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver planes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Renovar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mejorar plan' })).not.toBeInTheDocument();
  });

  it('vencida shows when the plan expired', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(
      activeSubscription({ estado: 'vencida', daysRemaining: null, vigenciaHasta: '2026-10-01T12:00:00.000Z' }),
    );
    mount();
    expect(await screen.findByText(/Tu plan Plan p2 venció el/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver planes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Renovar' })).not.toBeInTheDocument();
  });

  it('shows the suspension note with pendingReactivation', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(activeSubscription({ pendingReactivation: true }));
    mount();
    expect(await screen.findByText(/Ponte en contacto con SofiApp/)).toBeInTheDocument();
  });
});

describe('BillingPage — buttons depend on the catalog (CA 12)', () => {
  it('hides «Mejorar plan» when no higher tier exists', async () => {
    vi.mocked(fetchPlans).mockResolvedValue([PLAN_1, PLAN_2]);
    mount();
    await screen.findByRole('button', { name: 'Renovar' });
    expect(screen.queryByRole('button', { name: 'Mejorar plan' })).not.toBeInTheDocument();
  });

  it('hides «Renovar» when the contracted plan is not payable', async () => {
    vi.mocked(fetchPlans).mockResolvedValue([PLAN_1]);
    mount();
    await screen.findByRole('heading', { name: 'Plan p2' });
    expect(screen.queryByRole('button', { name: 'Renovar' })).not.toBeInTheDocument();
  });
});

describe('BillingPage — modal and URL (CA 17)', () => {
  it('?plans=open opens the modal at step 1 and closing it removes the parameter', async () => {
    const user = userEvent.setup();
    mount('/settings/billing?plans=open');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Elige tu plan')).toBeInTheDocument();
    expect(within(dialog).getByRole('listitem', { current: 'step' })).toHaveTextContent('Plan');

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/settings\/billing$/);
  });

  it('«Editar» opens only the billing data step and closes on save', async () => {
    const user = userEvent.setup();
    vi.mocked(updateFiscalProfile).mockResolvedValue(COMPLETE_PROFILE);
    mount();
    await user.click(await screen.findByRole('button', { name: 'Editar' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('list', { name: 'Pasos de la compra' })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Razón social o nombre completo')).toHaveValue('Empresa SAS');

    await user.click(within(dialog).getByRole('button', { name: 'Guardar datos' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(updateFiscalProfile).toHaveBeenCalledTimes(1);
  });

  it('«Renovar» opens the modal with the current plan and period chosen', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Renovar' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('radio', { name: 'Plan p2' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });
});

describe('BillingPage — auto-renew section (HU-BILL-12 CA 1, 14)', () => {
  it('shows the section with an active subscription', async () => {
    mount();
    expect(await screen.findByRole('region', { name: 'Cobro automático' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Cobro automático' })).toBeInTheDocument();
  });

  it('hides the section without an active subscription and without a card', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(NO_PLAN);
    mount();
    await screen.findByText('Aún no tienes un plan');
    await waitFor(() => expect(fetchPaymentMethod).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: 'Cobro automático' })).not.toBeInTheDocument();
  });

  it('shows only the card, without the switch, when expired but a card is saved', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(
      activeSubscription({ estado: 'vencida', daysRemaining: null, vigenciaHasta: '2026-10-01T12:00:00.000Z' }),
    );
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    mount();
    const region = await screen.findByRole('region', { name: 'Cobro automático' });
    expect(await within(region).findByText(/Visa •••• 4242/)).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Cambiar' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Eliminar' })).toBeInTheDocument();
    expect(within(region).queryByRole('switch')).not.toBeInTheDocument();
  });

  it('disables «Renovar» and «Mejorar plan» while a charge is in progress', async () => {
    vi.mocked(fetchSubscription).mockResolvedValue(
      activeSubscription({ autoRenew: true, renewal: { ...EMPTY_RENEWAL, inProgress: true } }),
    );
    mount();
    expect(await screen.findByRole('button', { name: 'Renovar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mejorar plan' })).toBeDisabled();
  });
});
