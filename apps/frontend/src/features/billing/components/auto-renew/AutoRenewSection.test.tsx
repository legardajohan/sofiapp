import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosResponse } from 'axios';
import { toast } from 'sonner';
import { AutoRenewSection } from './AutoRenewSection.js';
import { fetchPaymentMethod, removePaymentMethod, savePaymentMethod, setAutoRenew } from '../../api.js';
import { tokenizeCard } from '../../lib/wompi-tokenize.js';
import { useCheckoutStore } from '../../useCheckoutStore.js';
import {
  CARD_VIEW,
  CATALOG,
  EMPTY_RENEWAL,
  LEGAL,
  NO_CARD_VIEW,
  activeSubscription,
} from '../../billing.test-fixtures.js';
import type { ISubscription } from '../../types/index.js';

vi.mock('../../api.js', () => ({
  fetchPaymentMethod: vi.fn(),
  savePaymentMethod: vi.fn(),
  removePaymentMethod: vi.fn(),
  setAutoRenew: vi.fn(),
}));
vi.mock('../../lib/wompi-tokenize.js', () => ({ tokenizeCard: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const TOKEN = 'tok_test_SECRETTOKEN123';

function httpError(status: number, message: string, code?: string): AxiosError {
  const error = new AxiosError(message, code, undefined, undefined, {
    status,
    data: { message },
  } as AxiosResponse);
  return error;
}

let client: QueryClient;

function mount(subscription: ISubscription = activeSubscription(), fiscalComplete = true): void {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AutoRenewSection subscription={subscription} plans={CATALOG} fiscalComplete={fiscalComplete} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv('VITE_WOMPI_PUBLIC_KEY', 'pub_test_x');
  sessionStorage.clear();
  localStorage.clear();
  useCheckoutStore.getState().close();
  vi.mocked(fetchPaymentMethod).mockResolvedValue(NO_CARD_VIEW);
});

async function openAddDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: 'Agregar tarjeta' }));
  return screen.findByRole('dialog');
}

async function acceptAndContinue(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByRole('checkbox'));
  await user.click(within(dialog).getByRole('button', { name: 'Continuar con Wompi' }));
}

describe('saved card summary (CA 2)', () => {
  it('shows brand, last 4 and expiry with a card', async () => {
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    mount();
    expect(await screen.findByText('Visa •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Vence 12/2030')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cambiar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar' })).toBeInTheDocument();
  });

  it('hides the expiry when unknown', async () => {
    vi.mocked(fetchPaymentMethod).mockResolvedValue({
      ...CARD_VIEW,
      card: { ...CARD_VIEW.card!, expMonth: null, expYear: null },
    });
    mount();
    await screen.findByText('Visa •••• 4242');
    expect(screen.queryByText(/Vence/)).not.toBeInTheDocument();
  });

  it('offers to add a card without one', async () => {
    mount();
    expect(await screen.findByText('Aún no tienes una tarjeta guardada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar tarjeta' })).toBeEnabled();
  });
});

describe('consent dialog (CA 3)', () => {
  it('keeps «Continuar con Wompi» disabled until the box is ticked, with no card fields', async () => {
    const user = userEvent.setup();
    mount();
    const dialog = await openAddDialog(user);
    const button = within(dialog).getByRole('button', { name: 'Continuar con Wompi' });
    expect(button).toBeDisabled();
    expect(within(dialog).getByRole('link', { name: 'autorización de cobro recurrente' })).toHaveAttribute(
      'href',
      LEGAL.recurring.url,
    );
    expect(within(dialog).getByRole('link', { name: 'términos' })).toHaveAttribute('href', LEGAL.wompi.termsUrl);
    expect(within(dialog).getByRole('link', { name: 'autorización de datos' })).toHaveAttribute(
      'href',
      LEGAL.wompi.personalDataUrl,
    );
    await user.click(within(dialog).getByRole('checkbox'));
    expect(button).toBeEnabled();
    expect(dialog.querySelectorAll('input')).toHaveLength(0);
    expect(dialog.querySelector('form')).toBeNull();
  });

  it('stays disabled with Wompi terms unavailable and offers to retry', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue({ ...NO_CARD_VIEW, legal: { ...LEGAL, wompi: null } });
    mount();
    const dialog = await openAddDialog(user);
    await user.click(within(dialog).getByRole('checkbox'));
    expect(within(dialog).getByRole('button', { name: 'Continuar con Wompi' })).toBeDisabled();
    expect(within(dialog).getByText('No pudimos cargar los términos de Wompi')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(fetchPaymentMethod).toHaveBeenCalledTimes(2));
  });
});

describe('saving the card (CA 4-6)', () => {
  it('saves with the exact payload, toasts, and leaves no token behind', async () => {
    const user = userEvent.setup();
    vi.mocked(tokenizeCard).mockResolvedValue({ status: 'token', token: TOKEN });
    vi.mocked(savePaymentMethod).mockResolvedValue(CARD_VIEW.card!);
    mount();
    const dialog = await openAddDialog(user);
    await acceptAndContinue(user, dialog);

    await waitFor(() => expect(savePaymentMethod).toHaveBeenCalledTimes(1));
    expect(tokenizeCard).toHaveBeenCalledWith('pub_test_x');
    expect(vi.mocked(savePaymentMethod).mock.calls[0]?.[0]).toEqual({
      cardToken: TOKEN,
      recurringAuthorizationVersion: LEGAL.recurring.version,
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Tarjeta guardada'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(fetchPaymentMethod).toHaveBeenCalledTimes(2));

    const dump = JSON.stringify([
      client.getQueryCache().getAll().map((q) => q.state.data),
      client.getMutationCache().getAll().map((m) => m.state.variables),
    ]);
    expect(dump).not.toContain('tok_');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('tok_');
    expect(JSON.stringify({ ...localStorage })).not.toContain('tok_');
    expect(window.location.href).not.toContain('tok_');
  });

  it('does nothing when the widget closes without a token', async () => {
    const user = userEvent.setup();
    vi.mocked(tokenizeCard).mockResolvedValue({ status: 'closed' });
    mount();
    const dialog = await openAddDialog(user);
    await acceptAndContinue(user, dialog);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(savePaymentMethod).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the backend message on 422 without retrying, and leaves no token', async () => {
    const user = userEvent.setup();
    vi.mocked(tokenizeCard).mockResolvedValue({ status: 'token', token: TOKEN });
    vi.mocked(savePaymentMethod).mockRejectedValue(httpError(422, 'Tu banco pide verificación adicional'));
    mount();
    const dialog = await openAddDialog(user);
    await acceptAndContinue(user, dialog);
    expect(await screen.findByText('Tu banco pide verificación adicional')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Intentar con otra tarjeta' })).toBeInTheDocument();
    expect(tokenizeCard).toHaveBeenCalledTimes(1);
    expect(savePaymentMethod).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(client.getMutationCache().getAll().map((m) => m.state.variables))).not.toContain('tok_');
  });

  it('on a version 409 refetches the documents, unticks the box and explains', async () => {
    const user = userEvent.setup();
    vi.mocked(tokenizeCard).mockResolvedValue({ status: 'token', token: TOKEN });
    vi.mocked(savePaymentMethod).mockRejectedValue(
      httpError(409, 'La autorización de cobro recurrente cambió; acéptala de nuevo'),
    );
    mount();
    const dialog = await openAddDialog(user);
    await acceptAndContinue(user, dialog);
    expect(
      await screen.findByText('La autorización de cobro recurrente cambió; revísala y acéptala de nuevo'),
    ).toBeInTheDocument();
    await waitFor(() => expect(fetchPaymentMethod).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'Intentar con otra tarjeta' }));
    expect(await screen.findByRole('checkbox')).not.toBeChecked();
  });

  it('shows the backend message on 429', async () => {
    const user = userEvent.setup();
    vi.mocked(tokenizeCard).mockResolvedValue({ status: 'token', token: TOKEN });
    vi.mocked(savePaymentMethod).mockRejectedValue(httpError(429, 'Demasiados intentos'));
    mount();
    await acceptAndContinue(user, await openAddDialog(user));
    expect(await screen.findByText('Demasiados intentos')).toBeInTheDocument();
  });

  it('on a client timeout says we do not know and revalidates the card', async () => {
    const user = userEvent.setup();
    vi.mocked(tokenizeCard).mockResolvedValue({ status: 'token', token: TOKEN });
    vi.mocked(savePaymentMethod).mockRejectedValue(new AxiosError('timeout', 'ECONNABORTED'));
    mount();
    await acceptAndContinue(user, await openAddDialog(user));
    expect(await screen.findByText('No sabemos si se guardó tu tarjeta. Revisa en unos segundos')).toBeInTheDocument();
    await waitFor(() => expect(fetchPaymentMethod).toHaveBeenCalledTimes(2));
  });
});

describe('change and remove (CA 7-8)', () => {
  it('«Cambiar» opens the change dialog', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    mount();
    await user.click(await screen.findByRole('button', { name: 'Cambiar' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Cambiar tarjeta')).toBeInTheDocument();
    expect(
      within(dialog).getByText('La nueva tarjeta reemplaza a la actual. El cobro automático sigue como está'),
    ).toBeInTheDocument();
  });

  it('cancelling does not call DELETE; confirming does and toasts', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    vi.mocked(removePaymentMethod).mockResolvedValue(undefined);
    mount();
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    let dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(removePaymentMethod).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    dialog = await screen.findByRole('alertdialog');
    vi.mocked(fetchPaymentMethod).mockResolvedValue(NO_CARD_VIEW);
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar tarjeta' }));
    await waitFor(() => expect(removePaymentMethod).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Tarjeta eliminada. El cobro automático quedó apagado'),
    );
    expect(await screen.findByText('Aún no tienes una tarjeta guardada')).toBeInTheDocument();
  });

  it('on 404 revalidates and shows the backend message', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    vi.mocked(removePaymentMethod).mockRejectedValue(httpError(404, 'No tienes una tarjeta guardada'));
    mount();
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar tarjeta' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No tienes una tarjeta guardada'));
    await waitFor(() => expect(fetchPaymentMethod).toHaveBeenCalledTimes(2));
  });
});

describe('switch (CA 9-10)', () => {
  it('is disabled without a card and explains why on focus', async () => {
    mount();
    const toggle = await screen.findByRole('switch', { name: 'Cobro automático' });
    await screen.findByText('Aún no tienes una tarjeta guardada');
    expect(toggle).toBeDisabled();
    act(() => toggle.parentElement!.focus());
    const tips = await screen.findAllByText('Guarda una tarjeta para activar el cobro automático');
    expect(tips.length).toBeGreaterThan(0);
  });

  it('explains the missing billing data with a card', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    mount(activeSubscription(), false);
    const toggle = await screen.findByRole('switch', { name: 'Cobro automático' });
    expect(toggle).toBeDisabled();
    await user.hover(toggle.parentElement!);
    const tips = await screen.findAllByText('Completa tus datos de facturación para activar el cobro automático');
    expect(tips.length).toBeGreaterThan(0);
  });

  it('turns on with PATCH, disabled while pending, and toasts', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    let resolve!: (s: ISubscription) => void;
    vi.mocked(setAutoRenew).mockReturnValue(new Promise((r) => (resolve = r)));
    mount();
    const toggle = await screen.findByRole('switch', { name: 'Cobro automático' });
    await waitFor(() => expect(toggle).toBeEnabled());
    await user.click(toggle);
    expect(vi.mocked(setAutoRenew).mock.calls[0]?.[0]).toBe(true);
    await waitFor(() => expect(toggle).toBeDisabled());
    resolve(activeSubscription({ autoRenew: true }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Cobro automático activado'));
  });

  it('turns off with { enabled: false } and can always do it', async () => {
    const user = userEvent.setup();
    vi.mocked(setAutoRenew).mockResolvedValue(activeSubscription({ autoRenew: false }));
    mount(activeSubscription({ autoRenew: true }), false);
    const toggle = await screen.findByRole('switch', { name: 'Cobro automático' });
    expect(toggle).toBeEnabled();
    await user.click(toggle);
    expect(vi.mocked(setAutoRenew).mock.calls[0]?.[0]).toBe(false);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Cobro automático desactivado'));
  });

  it('on 409 shows the backend message and revalidates the card', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    vi.mocked(setAutoRenew).mockRejectedValue(httpError(409, 'Falta tu perfil fiscal'));
    mount();
    const toggle = await screen.findByRole('switch', { name: 'Cobro automático' });
    await waitFor(() => expect(toggle).toBeEnabled());
    await user.click(toggle);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Falta tu perfil fiscal'));
    await waitFor(() => expect(fetchPaymentMethod).toHaveBeenCalledTimes(2));
    expect(toggle).not.toBeChecked();
  });
});

describe('next charge and notices (CA 11-13, 15)', () => {
  const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
  const past = new Date(Date.now() - 3_600_000).toISOString();

  it('shows the next charge with date and amount', async () => {
    mount(
      activeSubscription({
        autoRenew: true,
        renewal: { ...EMPTY_RENEWAL, nextChargeAt: future, nextChargeAmountCop: '321300.00' },
      }),
    );
    const line = await screen.findByText(/Próximo cobro:/);
    expect(line.textContent).toMatch(/Próximo cobro: .+ · \$\s321\.300/);
  });

  it('says it is about to charge when the date has passed', async () => {
    mount(activeSubscription({ autoRenew: true, renewal: { ...EMPTY_RENEWAL, nextChargeAt: past } }));
    expect(await screen.findByText('Cobraremos tu renovación en las próximas horas')).toBeInTheDocument();
  });

  it('shows nothing about the next charge with the switch off', async () => {
    mount(activeSubscription({ autoRenew: false, renewal: { ...EMPTY_RENEWAL, nextChargeAt: future } }));
    await screen.findByRole('switch');
    expect(screen.queryByText(/Próximo cobro/)).not.toBeInTheDocument();
  });

  it('failure with retry: «Pagar ahora» opens the purchase modal with the current plan', async () => {
    const user = userEvent.setup();
    mount(
      activeSubscription({
        autoRenew: true,
        renewal: {
          ...EMPTY_RENEWAL,
          lastFailure: { attempt: 1, failedAt: '2026-12-01T10:00:00Z', retryAt: '2026-12-06T15:00:00Z' },
        },
      }),
    );
    expect(await screen.findByText(/Lo intentaremos de nuevo el/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pagar ahora' }));
    expect(useCheckoutStore.getState()).toMatchObject({ open: true, selection: { planId: 'p2', period: 'trimestral' } });
  });

  it('failure without retry asks to pay by hand', async () => {
    mount(
      activeSubscription({
        autoRenew: true,
        renewal: { ...EMPTY_RENEWAL, lastFailure: { attempt: 2, failedAt: '2026-12-01T10:00:00Z', retryAt: null } },
      }),
    );
    expect(await screen.findByText(/Paga a mano antes del .* para no perder el acceso/)).toBeInTheDocument();
  });

  it('hides the failure notice with the switch off', async () => {
    mount(
      activeSubscription({
        autoRenew: false,
        renewal: { ...EMPTY_RENEWAL, lastFailure: { attempt: 2, failedAt: '2026-12-01T10:00:00Z', retryAt: null } },
      }),
    );
    await screen.findByRole('switch');
    expect(screen.queryByText(/No pudimos cobrar tu renovación/)).not.toBeInTheDocument();
  });

  it('issue wins over the failure and «Ver planes» opens the modal without selection', async () => {
    const user = userEvent.setup();
    mount(
      activeSubscription({
        autoRenew: true,
        renewal: {
          ...EMPTY_RENEWAL,
          issue: 'price_missing',
          lastFailure: { attempt: 1, failedAt: '2026-12-01T10:00:00Z', retryAt: null },
        },
      }),
    );
    expect(await screen.findByText(/ya no tiene precio para el periodo Trimestral/)).toBeInTheDocument();
    expect(screen.queryByText(/No pudimos cobrar tu renovación/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver planes' }));
    expect(useCheckoutStore.getState()).toMatchObject({ open: true, selection: null });
  });

  it('plan_inactive shows its own text', async () => {
    mount(activeSubscription({ autoRenew: true, renewal: { ...EMPTY_RENEWAL, issue: 'plan_inactive' } }));
    expect(await screen.findByText(/Tu plan ya no está disponible/)).toBeInTheDocument();
  });

  it('in-progress shows the processing notice', async () => {
    mount(activeSubscription({ autoRenew: true, renewal: { ...EMPTY_RENEWAL, inProgress: true } }));
    expect(await screen.findByText(/Estamos procesando el cobro automático de tu plan/)).toBeInTheDocument();
  });

  it('card-expiring: «Cambiar tarjeta» opens the change dialog', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchPaymentMethod).mockResolvedValue(CARD_VIEW);
    mount(activeSubscription({ renewal: { ...EMPTY_RENEWAL, cardExpiresBeforeNextCharge: true } }));
    await user.click(await screen.findByRole('button', { name: 'Cambiar tarjeta' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Cambiar tarjeta')).toBeInTheDocument();
  });
});

describe('without a public key (CA 17)', () => {
  it('disables add and change and never opens the widget', async () => {
    vi.stubEnv('VITE_WOMPI_PUBLIC_KEY', '');
    mount();
    expect(await screen.findByRole('button', { name: 'Agregar tarjeta' })).toBeDisabled();
    expect(tokenizeCard).not.toHaveBeenCalled();
  });
});
