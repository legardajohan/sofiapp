import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RequirePrincipal } from '@/components/RequirePrincipal';
import { navGroupsForRole } from '@/components/layout/nav-config';
import { useAuthStore } from '@/stores/authStore';
import { FiscalProfileForm } from './components/FiscalProfileForm.js';
import { validateProfile } from './lib/validate-profile.js';
import { LegalAcceptance } from './components/LegalAcceptance.js';
import { BillingReturnPage } from './pages/BillingReturnPage.js';
import { SubscriptionSummaryCard } from './components/SubscriptionSummaryCard.js';
import { calculateNitCheckDigit, isCheckDigitValid } from './lib/nit-check-digit.js';
import { fetchAttemptStatus } from './api.js';
import { apiUrl } from '../../api/apiClient.js';
import { PaymentHistoryTable } from './components/PaymentHistoryTable.js';
import { allAccepted, useCheckoutStore } from './useCheckoutStore.js';
import type { FiscalProfileForm as ProfileForm, IAttemptStatus, IPaymentHistoryItem, IFiscalProfileState, ISubscription, ITerms } from './types/index.js';

vi.mock('./api.js', () => ({
  fetchAttemptStatus: vi.fn(),
  fetchSubscription: vi.fn(),
  fetchPlans: vi.fn(),
  fetchFiscalProfile: vi.fn(),
  updateFiscalProfile: vi.fn(),
  fetchTerms: vi.fn(),
  createAttempt: vi.fn(),
  fetchPayments: vi.fn(),
}));

const REF = 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA';

const EMPTY_PROFILE: IFiscalProfileState = {
  complete: false,
  profile: {
    documentType: 'NIT',
    documentNumber: '800197268',
    checkDigit: null,
    legalName: '',
    billingEmail: '',
    phone: '',
    address: '',
    state: '',
    city: '',
    taxResponsibilities: ['R-99-PN'],
    updatedAt: null,
  },
};

const TERMS: ITerms = {
  wompi: {
    aceptacion: { token: 'a', urlTerminos: 'https://wompi.test/terminos' },
    datosPersonales: { token: 'b', urlPolitica: 'https://wompi.test/datos' },
  },
  sofiapp: [
    { type: 'terms', title: 'Términos', url: 'https://sofi.test/t', version: '2026-11' },
    { type: 'privacy', title: 'Privacidad', url: 'https://sofi.test/p', version: '2026-11' },
    { type: 'data-policy', title: 'Datos', url: 'https://sofi.test/d', version: '2026-11' },
  ],
};

function attempt(status: IAttemptStatus['status']): IAttemptStatus {
  return {
    reference: REF,
    status,
    period: 'trimestral',
    plan: { id: 'p1', name: 'Plan Pro' },
    totalCop: '321300.00',
    finishedAt: status === 'PENDIENTE' ? null : '2026-11-27T12:00:00.000Z',
    pendingReactivation: false,
  };
}

function withProviders(ui: React.ReactElement, route = '/'): React.ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('nit-check-digit (frontend)', () => {
  it('uses the same rule as the backend', () => {
    expect(calculateNitCheckDigit('800197268')).toBe('4');
    expect(calculateNitCheckDigit('890903938')).toBe('8');
    expect(isCheckDigitValid('800197268', '4')).toBe(true);
    expect(isCheckDigitValid('800197268', '9')).toBe(false);
    expect(calculateNitCheckDigit('abc')).toBeNull();
  });
});

describe('RequirePrincipal and the menu', () => {
  afterEach(() => useAuthStore.setState({ user: null, status: 'unauthenticated' }));

  function mount(): void {
    render(
      withProviders(
        <Routes>
          <Route
            path="/billing"
            element={
              <RequirePrincipal>
                <p>Pantalla de facturación</p>
              </RequirePrincipal>
            }
          />
          <Route path="/" element={<p>Inicio</p>} />
        </Routes>,
        '/billing',
      ),
    );
  }

  it('an admin who is not the principal user is redirected', () => {
    useAuthStore.setState({ user: { sub: '1', rol: 'admin', rolEmpresa: 'administrador', esPrincipal: false } });
    mount();
    expect(screen.getByText('Inicio')).toBeInTheDocument();
    expect(screen.queryByText('Pantalla de facturación')).not.toBeInTheDocument();
  });

  it('the principal user gets in', () => {
    useAuthStore.setState({ user: { sub: '1', rol: 'admin', rolEmpresa: 'administrador', esPrincipal: true } });
    mount();
    expect(screen.getByText('Pantalla de facturación')).toBeInTheDocument();
  });

  it('the "Facturación" menu item only shows for the principal user', () => {
    const labels = (isPrincipal: boolean): string[] =>
      navGroupsForRole('admin', 'administrador', isPrincipal)
        .flatMap((g) => g.items)
        .map((i) => i.label);
    expect(labels(true)).toContain('Facturación');
    expect(labels(false)).not.toContain('Facturación');
    expect(navGroupsForRole('admin', 'administrador').flatMap((g) => g.items.map((i) => i.label))).not.toContain(
      'Facturación',
    );
  });
});

describe('FiscalProfileForm', () => {
  it('validates the check digit inline: missing, wrong and correct', async () => {
    const user = userEvent.setup();
    render(withProviders(<FiscalProfileForm state={EMPTY_PROFILE} saving={false} onSave={vi.fn()} />));

    const digit = screen.getByLabelText('DV');
    await user.click(digit);
    await user.tab();
    expect(screen.getByText('Falta el dígito de verificación')).toBeInTheDocument();

    await user.type(digit, '9');
    expect(screen.getByText('El dígito de verificación no coincide con el NIT')).toBeInTheDocument();

    await user.clear(digit);
    await user.type(digit, '4');
    expect(screen.queryByText(/dígito de verificación/)).not.toBeInTheDocument();
  });

  it('does not submit while there are errors and submits a valid profile', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(withProviders(<FiscalProfileForm state={EMPTY_PROFILE} saving={false} onSave={onSave} />));

    await user.click(screen.getByRole('button', { name: 'Guardar datos' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe la razón social o el nombre')).toBeInTheDocument();

    await user.type(screen.getByLabelText('DV'), '4');
    await user.type(screen.getByLabelText('Razón social o nombre completo'), 'Empresa SAS');
    await user.type(screen.getByLabelText('Correo de facturación'), 'f@empresa.co');
    await user.type(screen.getByLabelText('Teléfono'), '3001234567');
    await user.type(screen.getByLabelText('Dirección'), 'Calle 1 # 2-3');
    await user.type(screen.getByLabelText('Departamento'), 'Antioquia');
    await user.type(screen.getByLabelText('Municipio'), 'Medellín');
    await user.click(screen.getByRole('button', { name: 'Guardar datos' }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      documentType: 'NIT',
      documentNumber: '800197268',
      checkDigit: '4',
    });
  });

  it('a CC carries no check digit', () => {
    const cc: ProfileForm = {
      ...EMPTY_PROFILE.profile,
      documentType: 'CC',
      documentNumber: '1020304050',
      checkDigit: null,
    };
    expect(validateProfile(cc).checkDigit).toBeUndefined();
    expect(validateProfile(cc).documentNumber).toBeUndefined();
  });
});

describe('LegalAcceptance', () => {
  beforeEach(() => useCheckoutStore.getState().reset());

  it('requires all 4 checkboxes', async () => {
    const user = userEvent.setup();
    render(withProviders(<LegalAcceptance terms={TERMS} />));
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(4);

    for (const box of boxes.slice(0, 3)) await user.click(box);
    expect(allAccepted(useCheckoutStore.getState().acceptances)).toBe(false);

    await user.click(boxes[3] as HTMLElement);
    expect(allAccepted(useCheckoutStore.getState().acceptances)).toBe(true);
  });

  it('each acceptance links to its document', () => {
    render(withProviders(<LegalAcceptance terms={TERMS} />));
    expect(screen.getByRole('link', { name: 'Términos y Condiciones' })).toHaveAttribute('href', 'https://sofi.test/t');
    expect(screen.getByRole('link', { name: /términos y condiciones de Wompi/ })).toHaveAttribute(
      'href',
      'https://wompi.test/terminos',
    );
  });
});

describe('BillingReturnPage', () => {
  const mockStatus = vi.mocked(fetchAttemptStatus);

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockStatus.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const mount = (): void => {
    render(withProviders(<BillingReturnPage />, `/settings/billing/return?ref=${REF}`));
  };

  it.each([
    ['APROBADO', 'Tu plan ya está activo.'],
    ['EXPIRADO', 'Pasó el tiempo para completar el pago. Inicia uno nuevo cuando quieras.'],
  ] as const)('%s shows its message', async (status, text) => {
    mockStatus.mockResolvedValue(attempt(status));
    mount();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('APROBADO with pendingReactivation shows the contact note and not the activation line', async () => {
    mockStatus.mockResolvedValue({ ...attempt('APROBADO'), pendingReactivation: true });
    mount();
    expect(
      await screen.findByText('Tu pago fue recibido. Ponte en contacto con SofiApp para la activación de tu cuenta'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Tu plan ya está activo.')).not.toBeInTheDocument();
  });

  it('APROBADO without pendingReactivation does not show the note', async () => {
    mockStatus.mockResolvedValue(attempt('APROBADO'));
    mount();
    await screen.findByText('Tu plan ya está activo.');
    expect(screen.queryByText(/Ponte en contacto con SofiApp/)).not.toBeInTheDocument();
  });

  it.each(['RECHAZADO', 'ERROR'] as const)('%s offers "Intentar de nuevo"', async (status) => {
    mockStatus.mockResolvedValue(attempt(status));
    mount();
    expect(await screen.findByRole('button', { name: 'Intentar de nuevo' })).toBeInTheDocument();
  });

  it('polls every 3 s while pending and stops on a terminal state', async () => {
    mockStatus
      .mockResolvedValueOnce(attempt('PENDIENTE'))
      .mockResolvedValueOnce(attempt('PENDIENTE'))
      .mockResolvedValue(attempt('APROBADO'));
    mount();

    expect(await screen.findByText('Verificando tu pago')).toBeInTheDocument();
    expect(mockStatus).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    expect(mockStatus).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    await waitFor(() => expect(screen.getByText('Tu plan ya está activo.')).toBeInTheDocument());
    const calls = mockStatus.mock.calls.length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(mockStatus).toHaveBeenCalledTimes(calls);
  });

  it('after 2 minutes it says we keep verifying and slows polling to 15 s', async () => {
    mockStatus.mockResolvedValue(attempt('PENDIENTE'));
    mount();
    expect(await screen.findByText('Verificando tu pago')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(121_000);
    });
    expect(screen.getByText('Seguimos verificando tu pago')).toBeInTheDocument();

    const before = mockStatus.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    // At a 15 s pace, 10 s is not enough for another query.
    expect(mockStatus.mock.calls.length).toBeLessThanOrEqual(before + 1);
  });

  it('without a valid reference it queries nothing', () => {
    render(withProviders(<BillingReturnPage />, '/settings/billing/return?ref=garbage'));
    expect(screen.getByText('No encontramos tu pago')).toBeInTheDocument();
    expect(mockStatus).not.toHaveBeenCalled();
  });
});

describe('SubscriptionSummaryCard — HU-BILL-03', () => {
  const sub = (pendingReactivation: boolean): ISubscription => ({
    estado: 'activa',
    planId: 'p1',
    planName: 'Plan Pro',
    periodo: 'trimestral',
    vigenciaDesde: '2026-11-01T12:00:00.000Z',
    vigenciaHasta: '2027-02-01T12:00:00.000Z',
    origen: 'pago',
    pendingReactivation,
  });
  const NOTE = 'Tu pago fue recibido. Ponte en contacto con SofiApp para la activación de tu cuenta';

  it('shows the contact note only with pendingReactivation', () => {
    const { rerender } = render(<SubscriptionSummaryCard subscription={sub(true)} />);
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(screen.getByText(/Vigente hasta el/)).toBeInTheDocument();
    rerender(<SubscriptionSummaryCard subscription={sub(false)} />);
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});

describe('PaymentHistoryTable — invoice column (HU-BILL-07)', () => {
  const item = (reference: string, invoice: IPaymentHistoryItem['invoice']): IPaymentHistoryItem => ({
    reference,
    status: 'APROBADO',
    period: 'trimestral',
    plan: { id: 'p1', name: 'Plan Pro' },
    totalCop: '119000.00',
    method: 'CARD',
    createdAt: '2026-11-20T15:00:00.000Z',
    finishedAt: '2026-11-20T15:01:00.000Z',
    invoice,
  });

  it('shows «En emisión», the number with PDF/XML downloads, and a dash', () => {
    render(
      <PaymentHistoryTable
        loading={false}
        page={1}
        onPage={() => undefined}
        data={{
          page: 1,
          limit: 20,
          total: 3,
          data: [
            item('R1', { id: 'inv1', status: 'pending_issue', number: null, issuedAt: null }),
            item('R2', { id: 'inv2', status: 'issued', number: 'FE-1001', issuedAt: '2026-11-21T10:00:00.000Z' }),
            item('R3', null),
          ],
        }}
      />,
    );
    expect(screen.getByText('En emisión')).toBeInTheDocument();
    expect(screen.getByText('FE-1001')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Descargar PDF/ })).toHaveAttribute(
      'href',
      apiUrl('/billing/invoices/inv2/files/pdf'),
    );
    expect(screen.getByRole('link', { name: /Descargar XML/ })).toHaveAttribute(
      'href',
      apiUrl('/billing/invoices/inv2/files/xml'),
    );
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
