import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosResponse } from 'axios';
import { PurchaseDialog } from './PurchaseDialog.js';
import { createAttempt, fetchFiscalProfile, fetchPlans, fetchSubscription, fetchTerms, updateFiscalProfile } from '../../api.js';
import { openCheckout } from '../../lib/wompi-widget.js';
import { useCheckoutStore } from '../../useCheckoutStore.js';
import {
  CATALOG,
  COMPLETE_PROFILE,
  INCOMPLETE_PROFILE,
  NO_PLAN,
  TERMS,
  activeSubscription,
} from '../../billing.test-fixtures.js';
import type { ICheckoutData, ISubscription } from '../../types/index.js';

vi.mock('../../api.js', () => ({
  fetchSubscription: vi.fn(),
  fetchPlans: vi.fn(),
  fetchFiscalProfile: vi.fn(),
  updateFiscalProfile: vi.fn(),
  fetchTerms: vi.fn(),
  createAttempt: vi.fn(),
  fetchPayments: vi.fn(),
  fetchAttemptStatus: vi.fn(),
}));
vi.mock('../../lib/wompi-widget.js', () => ({ openCheckout: vi.fn() }));

const CHECKOUT: ICheckoutData = {
  publicKey: 'pub',
  currency: 'COP',
  amountInCents: 32_130_000,
  reference: 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA',
  expirationTime: '2026-12-01T00:00:00.000Z',
  signatureIntegrity: 'sig',
  redirectUrl: 'https://app.test/return',
};

function httpError(status: number, message: string): AxiosError {
  const error = new AxiosError(message);
  error.response = { status, data: { message } } as AxiosResponse;
  return error;
}

function mount(subscription: ISubscription = NO_PLAN): QueryClient {
  vi.mocked(fetchSubscription).mockResolvedValue(subscription);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PurchaseDialog />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  vi.resetAllMocks();
  useCheckoutStore.getState().close();
  vi.mocked(fetchPlans).mockResolvedValue(CATALOG);
  vi.mocked(fetchFiscalProfile).mockResolvedValue(COMPLETE_PROFILE);
  vi.mocked(fetchTerms).mockResolvedValue(TERMS);
  vi.mocked(openCheckout).mockResolvedValue(undefined);
});

async function goToReview(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  const dialog = await screen.findByRole('dialog');
  await user.click(await within(dialog).findByRole('radio', { name: 'Plan p2' }));
  await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));
  await user.click(await within(dialog).findByRole('button', { name: 'Continuar' }));
  await within(dialog).findByText('Total a pagar');
  return dialog;
}

describe('PurchaseDialog — step 1 (CA 13)', () => {
  it('marks the current step and blocks «Continuar» without a selection', async () => {
    mount();
    useCheckoutStore.getState().openPurchase();
    const dialog = await screen.findByRole('dialog');
    const steps = within(dialog).getByRole('list', { name: 'Pasos de la compra' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    expect(within(steps).getByRole('listitem', { current: 'step' })).toHaveTextContent('Plan');
    expect(within(dialog).getByRole('button', { name: 'Continuar' })).toBeDisabled();
    for (const radio of await within(dialog).findAllByRole('radio')) expect(radio).toBeEnabled();
  });

  it('with a tier 2 plan in force, tier 1 is disabled with the reason and tiers 2 and 3 are not', async () => {
    mount(activeSubscription());
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalled());
    useCheckoutStore.getState().openPurchase();
    const dialog = await screen.findByRole('dialog');
    const tier1 = await within(dialog).findByRole('radio', { name: 'Plan p1' });
    expect(tier1).toBeDisabled();
    expect(within(dialog).getByText('Contáctanos para bajar de plan')).toBeInTheDocument();
    expect(tier1).toHaveAccessibleDescription(/Contáctanos para bajar de plan/);
    expect(within(dialog).getByRole('radio', { name: 'Plan p2' })).toBeEnabled();
    expect(within(dialog).getByRole('radio', { name: 'Plan p3' })).toBeEnabled();
  });

  it('opens with the plan and period chosen when renewing', async () => {
    mount(activeSubscription());
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalled());
    useCheckoutStore.getState().openPurchase({ planId: 'p2', period: 'trimestral' });
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('radio', { name: 'Plan p2' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });
});

describe('PurchaseDialog — step 2 (CA 14)', () => {
  it('a complete profile is a summary without a form', async () => {
    const user = userEvent.setup();
    mount();
    useCheckoutStore.getState().openPurchase({ planId: 'p2', period: 'trimestral' });
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    expect(await within(dialog).findByText('Empresa SAS')).toBeInTheDocument();
    expect(dialog.querySelector('form')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    expect(await within(dialog).findByText('Total a pagar')).toBeInTheDocument();
  });

  it('an incomplete profile shows the simplified form and advances to step 3 on save', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchFiscalProfile).mockResolvedValue(INCOMPLETE_PROFILE);
    vi.mocked(updateFiscalProfile).mockResolvedValue(COMPLETE_PROFILE);
    mount();
    useCheckoutStore.getState().openPurchase({ planId: 'p2', period: 'trimestral' });
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));

    expect(await within(dialog).findByLabelText('Razón social o nombre completo')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('DV')).not.toBeInTheDocument();
    expect(document.getElementById('fiscal-check-digit')).toHaveTextContent('DV 4');
    expect(within(dialog).getByRole('button', { name: 'Opciones avanzadas' })).toHaveAttribute('aria-expanded', 'false');

    await user.type(within(dialog).getByLabelText('Razón social o nombre completo'), 'Empresa SAS');
    await user.type(within(dialog).getByLabelText('Correo de facturación'), 'f@empresa.co');
    await user.type(within(dialog).getByLabelText('Teléfono'), '3001234567');
    await user.type(within(dialog).getByLabelText('Dirección'), 'Calle 1 # 2-3');
    await user.type(within(dialog).getByLabelText('Departamento'), 'Antioquia');
    await user.type(within(dialog).getByLabelText('Municipio'), 'Medellín');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar y continuar' }));

    await waitFor(() => expect(updateFiscalProfile).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateFiscalProfile).mock.calls[0]?.[0]).toMatchObject({
      checkDigit: '4',
      taxResponsibilities: ['R-99-PN'],
    });
    expect(await within(dialog).findByText('Total a pagar')).toBeInTheDocument();
  });
});

describe('PurchaseDialog — step 3 (CA 15)', () => {
  it('has exactly two checkboxes; «Pagar» needs both and sends the two versions, then opens the widget', async () => {
    const user = userEvent.setup();
    vi.mocked(createAttempt).mockResolvedValue(CHECKOUT);
    mount();
    useCheckoutStore.getState().openPurchase();
    const dialog = await goToReview(user);

    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2);
    expect(within(dialog).queryByText(/términos y condiciones de Wompi/i)).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Tu plan queda vigente desde que se apruebe el pago/)).toBeInTheDocument();
    const pay = within(dialog).getByRole('button', { name: 'Pagar' });
    expect(pay).toBeDisabled();
    await user.click(within(dialog).getAllByRole('checkbox')[0] as HTMLElement);
    expect(pay).toBeDisabled();
    await user.click(within(dialog).getAllByRole('checkbox')[1] as HTMLElement);
    expect(pay).toBeEnabled();

    await user.click(pay);
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createAttempt).mock.calls[0]?.[0]).toEqual({
      planId: 'p2',
      period: 'mensual',
      acceptances: { sofiTermsVersion: '2026-11', dataPolicyVersion: '2026-11' },
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('with a plan in force the validity line says the months are added', async () => {
    const user = userEvent.setup();
    mount(activeSubscription());
    await waitFor(() => expect(fetchSubscription).toHaveBeenCalled());
    useCheckoutStore.getState().openPurchase({ planId: 'p2', period: 'trimestral' });
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: 'Continuar' }));
    await user.click(await within(dialog).findByRole('button', { name: 'Continuar' }));
    expect(await within(dialog).findByText(/se suman a tu vigencia actual \(hasta el/)).toBeInTheDocument();
  });
});

describe('PurchaseDialog — payment errors (CA 16)', () => {
  it('a terms conflict resets the checkboxes and keeps the modal open', async () => {
    const user = userEvent.setup();
    vi.mocked(createAttempt).mockRejectedValue(httpError(409, 'Los términos cambiaron; acéptalos de nuevo'));
    const client = mount();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    useCheckoutStore.getState().openPurchase();
    const dialog = await goToReview(user);
    for (const box of within(dialog).getAllByRole('checkbox')) await user.click(box);
    await user.click(within(dialog).getByRole('button', { name: 'Pagar' }));

    expect(await within(dialog).findByText('Los términos cambiaron; acéptalos de nuevo')).toBeInTheDocument();
    for (const box of within(dialog).getAllByRole('checkbox')) expect(box).not.toBeChecked();
    expect(invalidate).toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it.each([
    [409, 'Para bajar de plan, contáctanos'],
    [429, 'Demasiados intentos, espera un momento'],
  ])('a %i shows its message and keeps the checkboxes', async (status, message) => {
    const user = userEvent.setup();
    vi.mocked(createAttempt).mockRejectedValue(httpError(status, message));
    mount();
    useCheckoutStore.getState().openPurchase();
    const dialog = await goToReview(user);
    for (const box of within(dialog).getAllByRole('checkbox')) await user.click(box);
    await user.click(within(dialog).getByRole('button', { name: 'Pagar' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    for (const box of within(dialog).getAllByRole('checkbox')) expect(box).toBeChecked();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(openCheckout).not.toHaveBeenCalled();
  });
});
