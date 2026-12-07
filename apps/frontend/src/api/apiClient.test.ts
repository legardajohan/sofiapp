import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import { onResponseError } from './apiClient.js';
import { setSubscriptionRequiredHandler } from './subscription-required.js';
import { useAuthStore } from '../stores/authStore.js';

function http(status: number, data: unknown): AxiosError {
  return new AxiosError('fail', undefined, undefined, undefined, { status, data } as never);
}

const handler = vi.fn();
const logout = vi.fn();

beforeEach(() => {
  handler.mockReset();
  logout.mockReset();
  setSubscriptionRequiredHandler(handler);
  useAuthStore.setState({ status: 'authenticated', logout } as never);
});
afterEach(() => setSubscriptionRequiredHandler(null));

describe('onResponseError', () => {
  it('notifies on 402 SUBSCRIPTION_REQUIRED, never logs out and rejects with the original error', async () => {
    const error = http(402, { code: 'SUBSCRIPTION_REQUIRED' });
    await expect(onResponseError(error)).rejects.toBe(error);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
  });

  it('ignores a 402 without the code', async () => {
    const error = http(402, { code: 'OTHER' });
    await expect(onResponseError(error)).rejects.toBe(error);
    expect(handler).not.toHaveBeenCalled();
  });

  it('logs out on a 401 with an authenticated session', async () => {
    const error = http(401, {});
    await expect(onResponseError(error)).rejects.toBe(error);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(handler).not.toHaveBeenCalled();
  });
});
