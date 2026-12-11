import { describe, it, expect } from 'vitest';
import type { IMobileTokens } from '@sofiapp/shared/auth';
import { createBearerTransport, type TokenStore } from './bearer.transport.js';
import { isApiError } from './errors.js';
import { fakeFetch, type FetchCall } from './test-helpers.js';
import type { AccessEvent } from './access-events.js';

// MOB-03 (CA-3, CA-4): Bearer transport with single-flight refresh.

function memoryStore(access: string | null, refresh: string | null): TokenStore & { cleared: number; saved: IMobileTokens[] } {
  let accessToken = access;
  let refreshToken = refresh;
  const store = {
    cleared: 0,
    saved: [] as IMobileTokens[],
    getAccessToken: () => accessToken,
    getRefreshToken: async () => refreshToken,
    setTokens: async (t: IMobileTokens) => {
      store.saved.push(t);
      accessToken = t.accessToken;
      refreshToken = t.refreshToken;
    },
    clear: async () => {
      store.cleared += 1;
      accessToken = null;
      refreshToken = null;
    },
  };
  return store;
}

const NEW_TOKENS: IMobileTokens = { accessToken: 'access-2', refreshToken: 'refresh-2', accessTokenExpiresIn: 900 };

function auth(call: FetchCall): string | undefined {
  return call.init.headers['Authorization'];
}

function isRefresh(call: FetchCall): boolean {
  return call.url.endsWith('/auth/mobile/refresh');
}

/** Protected routes accept only `access-2`; the refresh answers with `refreshStatus`. */
function api(refreshStatus = 200, refreshDelayMs = 20) {
  return fakeFetch(async (call) => {
    if (isRefresh(call)) {
      await new Promise((r) => setTimeout(r, refreshDelayMs));
      return refreshStatus === 200
        ? { status: 200, body: NEW_TOKENS }
        : { status: refreshStatus, body: { message: 'Sesión inválida o expirada.' } };
    }
    return auth(call) === 'Bearer access-2'
      ? { status: 200, body: { path: call.url } }
      : { status: 401, body: { message: 'Token inválido o expirado.' } };
  });
}

function transportFor(fetch: ReturnType<typeof fakeFetch>['fetch'], store: TokenStore) {
  const events: AccessEvent[] = [];
  const transport = createBearerTransport({
    baseUrl: 'https://api.test/api',
    fetch,
    tokenStore: store,
    onAccessEvent: (e) => events.push(e),
  });
  return { transport, events };
}

describe('BearerTransport', () => {
  it('sends the access token as Bearer and never cookies', async () => {
    const { fetch, calls } = api();
    const { transport } = transportFor(fetch, memoryStore('access-2', 'refresh-1'));
    await transport.request({ method: 'GET', path: '/auth/me' });
    expect(auth(calls[0]!)).toBe('Bearer access-2');
    expect(calls[0]?.init.credentials).toBeUndefined();
  });

  it('three simultaneous 401s → one refresh, the new pair stored, three retries', async () => {
    const { fetch, calls } = api();
    const store = memoryStore('access-1', 'refresh-1');
    const { transport } = transportFor(fetch, store);

    const results = await Promise.all([
      transport.request<{ path: string }>({ method: 'GET', path: '/a' }),
      transport.request<{ path: string }>({ method: 'GET', path: '/b' }),
      transport.request<{ path: string }>({ method: 'GET', path: '/c' }),
    ]);

    expect(results.map((r) => r.path)).toEqual(['https://api.test/api/a', 'https://api.test/api/b', 'https://api.test/api/c']);
    expect(calls.filter(isRefresh)).toHaveLength(1);
    expect(JSON.parse(String(calls.find(isRefresh)?.init.body))).toEqual({ refreshToken: 'refresh-1' });
    expect(store.saved).toEqual([NEW_TOKENS]);
  });

  it('a request that starts during the refresh waits for the new token', async () => {
    const { fetch, calls } = api(200, 50);
    const { transport } = transportFor(fetch, memoryStore('access-1', 'refresh-1'));

    const first = transport.request({ method: 'GET', path: '/a' });
    await new Promise((r) => setTimeout(r, 10));
    const late = transport.request({ method: 'GET', path: '/late' });
    await Promise.all([first, late]);

    const lateCalls = calls.filter((c) => c.url.endsWith('/late'));
    expect(lateCalls).toHaveLength(1);
    expect(auth(lateCalls[0]!)).toBe('Bearer access-2');
  });

  it('a failed refresh clears the tokens, emits session-ended and rejects every pending request', async () => {
    const { fetch, calls } = api(401);
    const store = memoryStore('access-1', 'refresh-1');
    const { transport, events } = transportFor(fetch, store);

    const results = await Promise.allSettled([
      transport.request({ method: 'GET', path: '/a' }),
      transport.request({ method: 'GET', path: '/b' }),
    ]);

    expect(results.every((r) => r.status === 'rejected' && isApiError(r.reason) && r.reason.status === 401)).toBe(true);
    expect(calls.filter(isRefresh)).toHaveLength(1);
    expect(store.getAccessToken()).toBeNull();
    expect(events[0]).toEqual({ type: 'session-ended', reason: 'expired' });
  });

  it('a refresh refused with SESSION_REVOKED ends the session as revoked (MOB-05 D6)', async () => {
    const { fetch } = fakeFetch((call) =>
      isRefresh(call)
        ? { status: 401, body: { message: 'Sesión inválida o expirada.', code: 'SESSION_REVOKED' } }
        : { status: 401, body: { message: 'Token inválido o expirado.' } },
    );
    const store = memoryStore(null, 'refresh-1');
    const { transport, events } = transportFor(fetch, store);

    await expect(transport.request({ method: 'GET', path: '/auth/me' })).rejects.toMatchObject({ status: 401 });
    expect(events[0]).toEqual({ type: 'session-ended', reason: 'revoked' });
    expect(store.cleared).toBe(1);
  });

  it('a revoked access token (code on the 401) ends the session as revoked', async () => {
    const { fetch } = fakeFetch((call) =>
      isRefresh(call)
        ? { status: 401, body: { message: 'Sesión inválida o expirada.' } }
        : { status: 401, body: { message: 'Sesión revocada.', code: 'SESSION_REVOKED' } },
    );
    const { transport, events } = transportFor(fetch, memoryStore('access-1', 'refresh-1'));

    await expect(transport.request({ method: 'GET', path: '/a' })).rejects.toMatchObject({ status: 401 });
    expect(events[0]).toEqual({ type: 'session-ended', reason: 'revoked' });
  });

  it('a 5xx on the refresh keeps the tokens', async () => {
    const { fetch } = api(503);
    const store = memoryStore('access-1', 'refresh-1');
    const { transport, events } = transportFor(fetch, store);

    const error = await transport.request({ method: 'GET', path: '/a' }).catch((e: unknown) => e);
    expect(isApiError(error) && error.status).toBe(503);
    expect(store.cleared).toBe(0);
    expect(events).toEqual([]);
  });

  it('retries only once: a 401 with the new token ends the session without a second refresh', async () => {
    const { fetch, calls } = fakeFetch((call) =>
      isRefresh(call) ? { status: 200, body: NEW_TOKENS } : { status: 401, body: { message: 'Sesión revocada.' } },
    );
    const store = memoryStore('access-1', 'refresh-1');
    const { transport, events } = transportFor(fetch, store);

    await expect(transport.request({ method: 'GET', path: '/a' })).rejects.toSatisfy(isApiError);
    expect(calls.filter(isRefresh)).toHaveLength(1);
    expect(calls.filter((c) => c.url.endsWith('/a'))).toHaveLength(2);
    expect(store.cleared).toBe(1);
    expect(events).toEqual([{ type: 'session-ended', reason: 'revoked' }]);
  });

  it('login and unauthenticated calls never trigger a refresh nor carry the Bearer', async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 401, body: { message: 'Credenciales inválidas.' } }));
    const { transport, events } = transportFor(fetch, memoryStore('access-1', 'refresh-1'));

    await expect(
      transport.request({ method: 'POST', path: '/auth/mobile/login', body: {}, authenticated: false }),
    ).rejects.toThrow('Credenciales inválidas.');
    expect(calls).toHaveLength(1);
    expect(auth(calls[0]!)).toBeUndefined();
    expect(events).toEqual([]);
  });

  it('without a refresh token the session ends at the first 401', async () => {
    const { fetch, calls } = api();
    const { transport, events } = transportFor(fetch, memoryStore('access-1', null));
    await expect(transport.request({ method: 'GET', path: '/a' })).rejects.toSatisfy(isApiError);
    expect(calls.filter(isRefresh)).toHaveLength(0);
    expect(events).toEqual([{ type: 'session-ended', reason: 'expired' }]);
  });

  it('402 SUBSCRIPTION_REQUIRED emits access-unavailable and does not refresh', async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 402, body: { code: 'SUBSCRIPTION_REQUIRED' } }));
    const { transport, events } = transportFor(fetch, memoryStore('access-1', 'refresh-1'));
    await expect(transport.request({ method: 'GET', path: '/a' })).rejects.toSatisfy(isApiError);
    expect(calls.filter(isRefresh)).toHaveLength(0);
    expect(events).toEqual([{ type: 'access-unavailable', code: 'SUBSCRIPTION_REQUIRED' }]);
  });
});

describe('BearerTransport.refreshAccessToken (MOB-06 D7)', () => {
  it('renews once for simultaneous callers and returns the new access token', async () => {
    const { fetch, calls } = api();
    const store = memoryStore('access-1', 'refresh-1');
    const { transport } = transportFor(fetch, store);

    const tokens = await Promise.all([
      transport.refreshAccessToken(),
      transport.refreshAccessToken(),
      transport.request({ method: 'GET', path: '/a' }).then(() => 'request'),
    ]);

    expect(tokens).toEqual(['access-2', 'access-2', 'request']);
    expect(calls.filter(isRefresh)).toHaveLength(1);
  });

  it('a refused refresh ends the session and returns null', async () => {
    const { fetch } = api(401);
    const store = memoryStore('access-1', 'refresh-1');
    const { transport, events } = transportFor(fetch, store);

    expect(await transport.refreshAccessToken()).toBeNull();
    expect(store.cleared).toBe(1);
    expect(events).toEqual([{ type: 'session-ended', reason: 'expired' }]);
  });

  it('a 5xx on the refresh rejects and keeps the tokens', async () => {
    const { fetch } = api(503);
    const store = memoryStore('access-1', 'refresh-1');
    const { transport, events } = transportFor(fetch, store);

    await expect(transport.refreshAccessToken()).rejects.toSatisfy(isApiError);
    expect(store.cleared).toBe(0);
    expect(events).toEqual([]);
  });
});
