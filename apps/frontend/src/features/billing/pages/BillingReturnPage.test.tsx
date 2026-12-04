import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { fetchMe } from '@/features/auth/api';
import { getWhatsAppStatus } from '@/features/channels/api';
import { fetchAttemptStatus } from '../api.js';
import { BillingReturnPage } from './BillingReturnPage.js';
import type { IAttemptStatus } from '../types/index.js';

vi.mock('@/features/auth/api', () => ({ fetchMe: vi.fn(), logout: vi.fn() }));
vi.mock('@/features/channels/api', () => ({ getWhatsAppStatus: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../api.js', () => ({ fetchAttemptStatus: vi.fn() }));

const REF = 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA';

function attempt(status: IAttemptStatus['status'], pendingReactivation = false): IAttemptStatus {
  return {
    reference: REF,
    status,
    period: 'trimestral',
    plan: { id: 'p1', name: 'Plan Pro' },
    totalCop: '321300.00',
    finishedAt: null,
    pendingReactivation,
  };
}

function LocationProbe(): React.ReactElement {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function mount(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/settings/billing/return?ref=${REF}`]}>
        <Routes>
          <Route path="/settings/billing/return" element={<><BillingReturnPage /><LocationProbe /></>} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function http(status: number): AxiosError {
  return new AxiosError('fail', undefined, undefined, undefined, { status, data: {} } as never);
}

const unlocked = { subscriptionRequired: false } as never;
const channel = (activo: boolean): never => ({ activo }) as never;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchMe).mockResolvedValue(unlocked);
  vi.mocked(fetchAttemptStatus).mockResolvedValue(attempt('APROBADO'));
});

describe('BillingReturnPage unlock', () => {
  it.each([
    ['no channel (404)', () => vi.mocked(getWhatsAppStatus).mockRejectedValue(http(404)), '/settings/channels/whatsapp'],
    ['inactive channel', () => vi.mocked(getWhatsAppStatus).mockResolvedValue(channel(false)), '/settings/channels/whatsapp'],
    ['active channel', () => vi.mocked(getWhatsAppStatus).mockResolvedValue(channel(true)), '/inbox'],
    ['channel lookup failure', () => vi.mocked(getWhatsAppStatus).mockRejectedValue(http(500)), '/inbox'],
  ])('approved payment with %s navigates to %s', async (_label, arrange, target) => {
    arrange();
    mount();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(target));
    expect(toast.success).toHaveBeenCalledWith('Tu plan ya está activo');
    expect(fetchMe).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['RECHAZADO', attempt('RECHAZADO')],
    ['PENDIENTE', attempt('PENDIENTE')],
    ['APROBADO with pendingReactivation', attempt('APROBADO', true)],
  ])('%s does not navigate', async (_label, value) => {
    vi.mocked(fetchAttemptStatus).mockResolvedValue(value);
    mount();
    await waitFor(() => expect(fetchAttemptStatus).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/billing/return');
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it('shows an error toast and stays when the session refresh fails', async () => {
    vi.mocked(fetchMe).mockRejectedValue(http(500));
    mount();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No pudimos actualizar tu sesión. Recarga la página.'));
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/billing/return');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('stays when /auth/me still says the subscription is required', async () => {
    vi.mocked(fetchMe).mockResolvedValue({ subscriptionRequired: true } as never);
    mount();
    await waitFor(() => expect(fetchMe).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/billing/return');
    expect(getWhatsAppStatus).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
