import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fetchMe, logout as logoutRequest } from '@/features/auth/api';
import { useAuthStore } from '@/stores/authStore';
import { SubscriptionRequiredScreen } from './SubscriptionRequiredScreen.js';

vi.mock('@/features/auth/api', () => ({ fetchMe: vi.fn(), logout: vi.fn() }));

const storeLogout = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  useAuthStore.setState({
    status: 'authenticated',
    user: { sub: 'u1', nombre: 'Ana', rol: 'admin', esPrincipal: false },
    logout: storeLogout,
  } as never);
  vi.mocked(fetchMe).mockResolvedValue({ subscriptionRequired: true } as never);
});

function mount(): void {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SubscriptionRequiredScreen />
    </QueryClientProvider>,
  );
}

describe('SubscriptionRequiredScreen', () => {
  it('explains the block and who is signed in', async () => {
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Tu empresa no tiene un plan activo' })).toBeInTheDocument();
    expect(screen.getByText(/Contacta a tu administrador/)).toBeInTheDocument();
    expect(screen.getByText('Sesión iniciada como Ana')).toBeInTheDocument();
    await waitFor(() => expect(fetchMe).toHaveBeenCalled());
  });

  it('logs out on the server and locally', async () => {
    vi.mocked(logoutRequest).mockResolvedValue(undefined);
    mount();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => expect(storeLogout).toHaveBeenCalled());
    expect(logoutRequest).toHaveBeenCalledTimes(1);
  });

  it('asks /auth/me again on "Comprobar de nuevo"', async () => {
    mount();
    await waitFor(() => expect(fetchMe).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole('button', { name: 'Comprobar de nuevo' }));
    await waitFor(() => expect(fetchMe).toHaveBeenCalledTimes(2));
  });
});
