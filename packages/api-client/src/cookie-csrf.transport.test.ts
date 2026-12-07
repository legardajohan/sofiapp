import { describe, it, expect, vi } from 'vitest';
import { createCookieCsrfTransport } from './cookie-csrf.transport.js';
import { apiErrorMessage, isApiError } from './errors.js';
import { fakeFetch } from './test-helpers.js';
import type { AccessEvent } from './access-events.js';

// MOB-03 (CA-2, CA-4): the web transport behaves like the axios client it replaces.

function setup(responder: Parameters<typeof fakeFetch>[0], csrf: string | null = 'csrf-1') {
  const { fetch, calls } = fakeFetch(responder);
  const events: AccessEvent[] = [];
  const transport = createCookieCsrfTransport({
    baseUrl: '/api/',
    fetch,
    readCsrfToken: () => csrf,
    onAccessEvent: (e) => events.push(e),
  });
  return { transport, calls, events };
}

describe('CookieCsrfTransport', () => {
  it('sends cookies always and X-CSRF-Token only on mutating requests', async () => {
    const { transport, calls } = setup(() => ({ status: 200, body: { ok: true } }));
    await transport.request({ method: 'GET', path: '/auth/me' });
    await transport.request({ method: 'PATCH', path: '/auth/me/password', body: { a: 1 } });

    expect(calls[0]?.url).toBe('/api/auth/me');
    expect(calls[0]?.init.credentials).toBe('include');
    expect(calls[0]?.init.headers['X-CSRF-Token']).toBeUndefined();
    expect(calls[1]?.init.headers['X-CSRF-Token']).toBe('csrf-1');
    expect(calls[1]?.init.body).toBe(JSON.stringify({ a: 1 }));
  });

  it('without the CSRF cookie it sends no header', async () => {
    const { transport, calls } = setup(() => ({ status: 204 }), null);
    await expect(transport.request({ method: 'POST', path: '/auth/logout' })).resolves.toBeUndefined();
    expect(calls[0]?.init.headers['X-CSRF-Token']).toBeUndefined();
  });

  it('a 401 on an authenticated request emits session-ended; on login it does not', async () => {
    const { transport, events } = setup(() => ({ status: 401, body: { message: 'Sesión revocada.' } }));
    await expect(transport.request({ method: 'GET', path: '/auth/me' })).rejects.toSatisfy(isApiError);
    expect(events).toEqual([{ type: 'session-ended', reason: 'revoked' }]);

    await expect(
      transport.request({ method: 'POST', path: '/auth/login', body: {}, authenticated: false }),
    ).rejects.toThrow('Sesión revocada.');
    expect(events).toHaveLength(1);
  });

  it('402 SUBSCRIPTION_REQUIRED emits access-unavailable', async () => {
    const { transport, events } = setup(() => ({ status: 402, body: { code: 'SUBSCRIPTION_REQUIRED', message: 'x' } }));
    const error: unknown = await transport.request({ method: 'GET', path: '/auth/me' }).catch((e: unknown) => e);
    expect(isApiError(error) && error.code).toBe('SUBSCRIPTION_REQUIRED');
    expect(events).toEqual([{ type: 'access-unavailable', code: 'SUBSCRIPTION_REQUIRED' }]);
  });

  it("errors carry the API message; without one the caller's fallback is used", async () => {
    const { transport } = setup(() => ({ status: 401, body: { message: 'Credenciales inválidas.' } }));
    const error = await transport.request({ method: 'POST', path: '/auth/login', authenticated: false }).catch((e: unknown) => e);
    expect(apiErrorMessage(error, 'fallback')).toBe('Credenciales inválidas.');

    const network = createCookieCsrfTransport({
      baseUrl: '/api',
      fetch: () => Promise.reject(new Error('offline')),
      readCsrfToken: () => null,
    });
    const offline = await network.request({ method: 'GET', path: '/auth/me' }).catch((e: unknown) => e);
    expect(isApiError(offline) && offline.status).toBe(0);
    expect(apiErrorMessage(offline, 'fallback')).toBe('fallback');
  });

  it('aborts after the timeout', async () => {
    vi.useFakeTimers();
    const transport = createCookieCsrfTransport({
      baseUrl: '/api',
      timeoutMs: 50,
      readCsrfToken: () => null,
      fetch: (_url, init) =>
        new Promise((_resolve, reject) => {
          const check = setInterval(() => {
            if (init.signal?.aborted) {
              clearInterval(check);
              reject(new Error('aborted'));
            }
          }, 10);
        }),
    });
    const pending = transport.request({ method: 'GET', path: '/slow' }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(100);
    const error = await pending;
    vi.useRealTimers();
    expect(isApiError(error) && error.status).toBe(0);
    expect((error as Error).message).toMatch(/tardó demasiado/);
  });
});
