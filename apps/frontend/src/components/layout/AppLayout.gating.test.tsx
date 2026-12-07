import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fetchMe } from '@/features/auth/api';
import { AUTH_KEYS } from '@/features/auth/hooks/useSession';
import { notifySubscriptionRequired } from '@/api/subscription-required';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationsRealtime } from '@/features/notifications/hooks/useNotificationsRealtime';
import { useActivityHeartbeat } from '@/features/activity/hooks/useActivityHeartbeat';
import { useOrganizadorRealtime } from '@/features/organizador/hooks/useOrganizadorRealtime';
import { AppLayout } from './AppLayout.js';

vi.mock('@/features/auth/api', () => ({ fetchMe: vi.fn(), logout: vi.fn() }));
vi.mock('@/features/notifications/hooks/useNotificationsRealtime', () => ({ useNotificationsRealtime: vi.fn() }));
vi.mock('@/features/activity/hooks/useActivityHeartbeat', () => ({ useActivityHeartbeat: vi.fn() }));
vi.mock('@/features/organizador/hooks/useOrganizadorRealtime', () => ({ useOrganizadorRealtime: vi.fn() }));
vi.mock('@/features/organizador/components/RecordatoriosStack', () => ({ RecordatoriosStack: () => <p>recordatorios</p> }));
vi.mock('@/features/organizador/components/GestionPendienteDialogs', () => ({ GestionPendienteDialogs: () => null }));
vi.mock('@/features/billing/components/BillingNoticeBanner', () => ({ BillingNoticeBanner: () => <p>billing-banner</p> }));
vi.mock('@/components/layout/SidebarUserBar', () => ({ SidebarUserBar: () => <div>user-bar</div> }));
vi.mock('@/components/layout/SidebarLogo', () => ({ SidebarLogo: () => <div>logo</div> }));

function LocationProbe(): React.ReactElement {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

type Role = 'principal' | 'member' | 'superadmin';

function setUser(role: Role): void {
  useAuthStore.setState({
    status: 'authenticated',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      rol: role === 'superadmin' ? 'superadmin' : 'admin',
      rolEmpresa: role === 'superadmin' ? undefined : 'administrador',
      esPrincipal: role === 'principal',
    },
  } as never);
}

function mount(route: string, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })): QueryClient {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/inbox" element={<p>contenido-inbox</p>} />
            <Route path="/settings/billing" element={<p>contenido-billing</p>} />
            <Route path="/settings/billing/return" element={<p>contenido-return</p>} />
          </Route>
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function session(subscriptionRequired: boolean): never {
  return { sub: 'u1', subscriptionRequired } as never;
}

const sessionHooks = [useNotificationsRealtime, useActivityHeartbeat, useOrganizadorRealtime];

beforeEach(() => {
  vi.resetAllMocks();
  window.matchMedia =
    window.matchMedia ??
    ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false }) as never);
});

describe('AppLayout subscription gating', () => {
  it('redirects a locked principal to the purchase modal URL, but not on billing routes', async () => {
    setUser('principal');
    vi.mocked(fetchMe).mockResolvedValue(session(true));
    mount('/inbox');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/settings/billing?plans=open'));
    expect(screen.getByText('contenido-billing')).toBeInTheDocument();
  });

  it('does not redirect a locked principal on /settings/billing/return', async () => {
    setUser('principal');
    vi.mocked(fetchMe).mockResolvedValue(session(true));
    mount('/settings/billing/return');
    expect(await screen.findByText('contenido-return')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/billing/return');
  });

  it('keeps session effects, banner and reminders unmounted for a locked principal', async () => {
    setUser('principal');
    vi.mocked(fetchMe).mockResolvedValue(session(true));
    mount('/settings/billing');
    await screen.findByText('contenido-billing');
    sessionHooks.forEach((hook) => expect(hook).not.toHaveBeenCalled());
    expect(screen.queryByText('billing-banner')).not.toBeInTheDocument();
    expect(screen.queryByText('recordatorios')).not.toBeInTheDocument();
  });

  it('shows the screen, with no route content or navigation, to a locked non principal', async () => {
    setUser('member');
    vi.mocked(fetchMe).mockResolvedValue(session(true));
    mount('/inbox');
    expect(await screen.findByRole('heading', { name: 'Tu empresa no tiene un plan activo' })).toBeInTheDocument();
    expect(screen.queryByText('contenido-inbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    sessionHooks.forEach((hook) => expect(hook).not.toHaveBeenCalled());
  });

  it('changes nothing with an active plan', async () => {
    setUser('principal');
    vi.mocked(fetchMe).mockResolvedValue(session(false));
    mount('/inbox');
    expect(await screen.findByText('contenido-inbox')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/inbox');
    expect(screen.getByText('billing-banner')).toBeInTheDocument();
    sessionHooks.forEach((hook) => expect(hook).toHaveBeenCalled());
  });

  it('does not ask /auth/me for the superadmin', async () => {
    setUser('superadmin');
    mount('/inbox');
    expect(await screen.findByText('contenido-inbox')).toBeInTheDocument();
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it('shows Loading while the session loads, without redirecting', async () => {
    setUser('principal');
    vi.mocked(fetchMe).mockReturnValue(new Promise(() => {}));
    mount('/inbox');
    expect(screen.queryByText('contenido-inbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/inbox');
  });

  it('does not refetch /auth/me when the cache is seeded', async () => {
    setUser('principal');
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(AUTH_KEYS.me, session(false));
    mount('/inbox', client);
    expect(await screen.findByText('contenido-inbox')).toBeInTheDocument();
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it('locks mid-session after a 402 revalidation', async () => {
    setUser('principal');
    vi.mocked(fetchMe).mockResolvedValue(session(false));
    mount('/inbox');
    await screen.findByText('contenido-inbox');
    vi.mocked(fetchMe).mockResolvedValue(session(true));
    act(() => notifySubscriptionRequired());
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/settings/billing?plans=open'));
  });
});
