import { createApiError, NETWORK_MESSAGE, TIMEOUT_MESSAGE } from './errors.js';
import { isSubscriptionRequired, type AccessEventListener } from './access-events.js';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface HttpRequest {
  method: HttpMethod;
  /** Relative to the API base, without `/api`: `'/auth/me'`. */
  path: string;
  body?: unknown;
  /** `false`: no session credentials and never a refresh (login, refresh). Default `true`. */
  authenticated?: boolean;
}

/** The single way api-client talks to the API (ADR 0027 D3). */
export interface HttpTransport {
  request<T>(req: HttpRequest): Promise<T>;
}

/** Signal accepted by `FetchLike`: the browser's and React Native's `AbortSignal` both fit. */
export interface AbortSignalLike {
  readonly aborted: boolean;
}

export interface FetchInit {
  method: HttpMethod;
  headers: Record<string, string>;
  body?: string;
  credentials?: 'include' | 'omit' | 'same-origin';
  signal?: AbortSignalLike;
}

export interface ResponseLike {
  readonly status: number;
  text(): Promise<string>;
}

/** The `fetch` of the platform, injected (the web and React Native both have one). */
export type FetchLike = (url: string, init: FetchInit) => Promise<ResponseLike>;

export interface BaseTransportOptions {
  /** API base: the web uses its `API_BASE_URL`, the mobile app its API URL. */
  baseUrl: string;
  fetch: FetchLike;
  onAccessEvent?: AccessEventListener;
  /** Same default as the web's axios client. */
  timeoutMs?: number;
}

export const DEFAULT_TIMEOUT_MS = 10_000;

export interface RawResponse {
  status: number;
  data: unknown;
}

export function buildUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function parseBody(text: string): unknown {
  if (text.length === 0) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/**
 * Sends one request and returns status and parsed body for **any** HTTP status. Throws `ApiError`
 * with `status: 0` only when there is no HTTP answer (network down or timeout).
 */
export async function sendRequest(
  options: BaseTransportOptions,
  req: HttpRequest,
  extra: { headers?: Record<string, string>; credentials?: FetchInit['credentials'] } = {},
): Promise<RawResponse> {
  const headers: Record<string, string> = { Accept: 'application/json', ...extra.headers };
  const init: FetchInit = { method: req.method, headers };
  if (req.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(req.body);
  }
  if (extra.credentials) init.credentials = extra.credentials;

  const controller = new AbortController();
  init.signal = controller.signal;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const res = await options.fetch(buildUrl(options.baseUrl, req.path), init);
    return { status: res.status, data: parseBody(await res.text()) };
  } catch {
    throw createApiError(0, undefined, timedOut ? TIMEOUT_MESSAGE : NETWORK_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

/** Turns a raw answer into the result: 2xx → body; otherwise `ApiError` (and the access event). */
export function settle<T>(options: BaseTransportOptions, res: RawResponse): T {
  if (res.status >= 200 && res.status < 300) return res.data as T;
  if (isSubscriptionRequired(res.status, res.data)) {
    options.onAccessEvent?.({ type: 'access-unavailable', code: 'SUBSCRIPTION_REQUIRED' });
  }
  throw createApiError(res.status, res.data);
}
