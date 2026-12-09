import { sessionEndedReason } from './access-events.js';
import { sendRequest, settle, type BaseTransportOptions, type HttpRequest, type HttpTransport } from './transport.js';

export interface CookieCsrfTransportOptions extends BaseTransportOptions {
  /** Reads the readable `csrfToken` cookie (double submit). The web implements it with `document.cookie`. */
  readCsrfToken: () => string | null;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Web transport (MOB-03, ADR 0002): the session JWT travels in an httpOnly cookie the browser sends
 * by itself, and mutating requests repeat the CSRF cookie in `X-CSRF-Token`. Same behavior as the
 * web's axios client.
 */
export function createCookieCsrfTransport(options: CookieCsrfTransportOptions): HttpTransport {
  return {
    async request<T>(req: HttpRequest): Promise<T> {
      const headers: Record<string, string> = {};
      if (MUTATING.has(req.method)) {
        const csrf = options.readCsrfToken();
        if (csrf) headers['X-CSRF-Token'] = csrf;
      }
      const res = await sendRequest(options, req, { headers, credentials: 'include' });
      // The app decides what a 401 means for it (the web only logs out an active session).
      if (res.status === 401 && req.authenticated !== false) {
        options.onAccessEvent?.({ type: 'session-ended', reason: sessionEndedReason(res.data) });
      }
      return settle<T>(options, res);
    },
  };
}
