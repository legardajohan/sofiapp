import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isApiError } from '@sofiapp/api-client';
import { authApi } from './auth-client.js';
import { setSubscriptionRequiredHandler } from './subscription-required.js';
import { useAuthStore } from '../stores/authStore.js';

// MOB-03 + ADR 0025 §6: auth and session through api-client react like the axios client.

function answer(status: number, body: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ status, text: async () => JSON.stringify(body) }),
  );
}

const handler = vi.fn();
const logout = vi.fn();

beforeEach(() => {
  handler.mockReset();
  logout.mockReset();
  setSubscriptionRequiredHandler(handler);
  useAuthStore.setState({ status: 'authenticated', logout } as never);
});
afterEach(() => {
  setSubscriptionRequiredHandler(null);
  vi.unstubAllGlobals();
});

describe('authApi (web transport)', () => {
  it('notifies on 402 SUBSCRIPTION_REQUIRED and never logs out', async () => {
    answer(402, { code: 'SUBSCRIPTION_REQUIRED', message: 'Tu empresa no tiene un plan activo.' });
    await expect(authApi.changeOwnPassword({ actual: 'a', nueva: 'bbbbbbbb' })).rejects.toSatisfy(isApiError);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
  });

  it('logs out on a 401 with an authenticated session', async () => {
    answer(401, { message: 'Sesión revocada.' });
    await expect(authApi.me()).rejects.toSatisfy(isApiError);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(handler).not.toHaveBeenCalled();
  });

  it('does not log out on the cold-start /auth/me probe', async () => {
    useAuthStore.setState({ status: 'loading', logout } as never);
    answer(401, {});
    await expect(authApi.me()).rejects.toSatisfy(isApiError);
    expect(logout).not.toHaveBeenCalled();
  });
});
