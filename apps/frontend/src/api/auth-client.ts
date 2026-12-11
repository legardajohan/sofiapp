import {
  createAuthApi,
  createCookieCsrfTransport,
  createXhrUpload,
  type AuthApi,
  type FetchLike,
  type XhrLike,
} from '@sofiapp/api-client';
import { useAuthStore } from '../stores/authStore.js';
import { API_BASE_URL } from './apiClient.js';
import { getCookie } from './cookies.js';
import { notifySubscriptionRequired } from './subscription-required.js';

// MOB-03: auth and session go through `@sofiapp/api-client`; MOB-06 adds the inbox reads
// (`inbox-client.ts`). The rest still uses the axios `apiClient` until it is extracted (MOB-07).
// Both share base URL, cookies and CSRF.

// The browser's fetch, bound so it is not called with a foreign `this`.
const browserFetch: FetchLike = (url, init) => fetch(url, init as RequestInit);

/** The web's transport over the session cookie + CSRF; shared by every extracted feature. */
export const webTransport = createCookieCsrfTransport({
  baseUrl: API_BASE_URL,
  fetch: browserFetch,
  readCsrfToken: () => getCookie('csrfToken'),
  // MOB-07: uploads report their progress (the composer's bar); `fetch` cannot, XHR can.
  upload: createXhrUpload(() => new XMLHttpRequest() as unknown as XhrLike),
  onAccessEvent: (event) => {
    // Same rule as the axios interceptor: only an active session that ends mid-use logs out. A 401
    // while 'idle'/'loading' is the normal /auth/me probe on a cold start without a session.
    if (event.type === 'session-ended' && useAuthStore.getState().status === 'authenticated') {
      useAuthStore.getState().logout();
    }
    // Same as the axios client: a 402 SUBSCRIPTION_REQUIRED only asks the layout to revalidate the
    // session and billing (ADR 0025 §6); it never logs out.
    if (event.type === 'access-unavailable') notifySubscriptionRequired();
  },
});

export const authApi: AuthApi = createAuthApi(webTransport);
