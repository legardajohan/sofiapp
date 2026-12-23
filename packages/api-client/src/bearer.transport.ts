import type { IMobileTokens } from '@sofiapp/shared/auth';
import { sessionEndedReason } from './access-events.js';
import { createApiError } from './errors.js';
import {
  sendRequest,
  settle,
  type BaseTransportOptions,
  type HttpRequest,
  type HttpTransport,
  type RawResponse,
} from './transport.js';

/**
 * Where the mobile app keeps its tokens (ADR 0027 D3): the access token in memory, the refresh
 * token in the secure store. Injected, so this package never touches a platform API.
 */
export interface TokenStore {
  getAccessToken(): string | null;
  getRefreshToken(): Promise<string | null>;
  setTokens(tokens: IMobileTokens): Promise<void>;
  clear(): Promise<void>;
}

export interface BearerTransportOptions extends BaseTransportOptions {
  tokenStore: TokenStore;
}

/** The mobile transport, plus a way to renew the access token outside a request (MOB-06 D7). */
export interface BearerTransport extends HttpTransport {
  /**
   * Renews the session now, sharing the single in-flight refresh with any failing request. Returns
   * the new access token, or `null` when the API refused the refresh: the session is over and the
   * `session-ended` event was already emitted. Network trouble or a 5xx rejects and keeps the tokens.
   */
  refreshAccessToken(): Promise<string | null>;
}

const REFRESH_PATH = '/auth/mobile/refresh';

type RefreshOutcome = { ok: true } | { ok: false; status: number; data: unknown };

/**
 * Mobile transport (MOB-03). Adds `Authorization: Bearer`. On a 401 it renews the session **once**
 * for every request that failed at the same time (MOB-01 has no grace window: two refreshes with the
 * same token revoke the whole family), stores the new pair and retries each request once.
 */
export function createBearerTransport(options: BearerTransportOptions): BearerTransport {
  const { tokenStore } = options;
  let refreshing: Promise<RefreshOutcome> | null = null;

  async function endSession(...answers: unknown[]): Promise<void> {
    await tokenStore.clear();
    options.onAccessEvent?.({ type: 'session-ended', reason: sessionEndedReason(...answers) });
  }

  async function doRefresh(): Promise<RefreshOutcome> {
    const refreshToken = await tokenStore.getRefreshToken();
    if (!refreshToken) return { ok: false, status: 401, data: undefined };
    const res = await sendRequest(options, {
      method: 'POST',
      path: REFRESH_PATH,
      body: { refreshToken },
      authenticated: false,
    });
    if (res.status >= 200 && res.status < 300) {
      await tokenStore.setTokens(res.data as IMobileTokens);
      return { ok: true };
    }
    return { ok: false, status: res.status, data: res.data };
  }

  /** Single flight: every caller during a refresh shares the same promise. */
  function refreshOnce(): Promise<RefreshOutcome> {
    if (!refreshing) {
      refreshing = doRefresh().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  function send(req: HttpRequest): Promise<RawResponse> {
    const headers: Record<string, string> = {};
    const access = req.authenticated === false ? null : tokenStore.getAccessToken();
    if (access) headers['Authorization'] = `Bearer ${access}`;
    return sendRequest(options, req, { headers });
  }

  return {
    async refreshAccessToken(): Promise<string | null> {
      const outcome = await refreshOnce();
      if (outcome.ok) return tokenStore.getAccessToken();
      if (outcome.status === 401 || outcome.status === 400) {
        await endSession(outcome.data);
        return null;
      }
      throw createApiError(outcome.status, outcome.data);
    },

    async request<T>(req: HttpRequest): Promise<T> {
      if (req.authenticated === false) return settle<T>(options, await send(req));

      // A request that starts while the session is being renewed waits for the new token.
      if (refreshing) await refreshing.catch(() => undefined);

      const first = await send(req);
      if (first.status !== 401) return settle<T>(options, first);

      // Network trouble during the refresh rejects without ending the session: the tokens stay.
      const outcome = await refreshOnce();
      if (!outcome.ok) {
        // Only the API's refusal ends the session; a 5xx keeps the tokens for a later retry.
        if (outcome.status === 401 || outcome.status === 400) {
          // The refresh says whether the session was revoked (MOB-05 D6).
          await endSession(first.data, outcome.data);
          throw createApiError(401, first.data);
        }
        return settle<T>(options, { status: outcome.status, data: outcome.data });
      }

      // One retry only: a 401 with a brand-new token means the session is gone.
      const retry = await send(req);
      if (retry.status === 401) {
        await endSession(retry.data);
        throw createApiError(401, retry.data);
      }
      return settle<T>(options, retry);
    },
  };
}
