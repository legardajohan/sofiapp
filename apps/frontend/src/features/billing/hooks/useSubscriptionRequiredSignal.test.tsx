import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { notifySubscriptionRequired } from '@/api/subscription-required';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionRequiredSignal } from './useSubscriptionRequiredSignal.js';

type InvalidateSpy = MockInstance<QueryClient['invalidateQueries']>;

function setup(esPrincipal: boolean): { spy: InvalidateSpy; unmount: () => void } {
  useAuthStore.setState({ status: 'authenticated', user: { sub: 'u', rol: 'admin', esPrincipal } } as never);
  const client = new QueryClient();
  const spy = vi.spyOn(client, 'invalidateQueries');
  const { unmount } = renderHook(() => useSubscriptionRequiredSignal(), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  return { spy, unmount };
}

const keys = (spy: InvalidateSpy): unknown[] =>
  spy.mock.calls.map((c) => (c[0] as { queryKey: unknown }).queryKey);

beforeEach(() => vi.restoreAllMocks());

describe('useSubscriptionRequiredSignal', () => {
  it('invalidates session and subscription for the principal', () => {
    const { spy } = setup(true);
    notifySubscriptionRequired();
    expect(keys(spy)).toEqual([['auth', 'me'], ['billing', 'subscription']]);
  });

  it('invalidates only the session for a non principal', () => {
    const { spy } = setup(false);
    notifySubscriptionRequired();
    expect(keys(spy)).toEqual([['auth', 'me']]);
  });

  it('stops reacting after unmount', () => {
    const { spy, unmount } = setup(true);
    unmount();
    notifySubscriptionRequired();
    expect(spy).not.toHaveBeenCalled();
  });
});
