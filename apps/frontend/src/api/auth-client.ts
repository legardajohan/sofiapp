import { createAuthApi, createCookieCsrfTransport, type AuthApi, type FetchLike } from '@sofiapp/api-client';
import { useAuthStore } from '../stores/authStore.js';
import { API_BASE_URL } from './apiClient.js';
import { getCookie } from './cookies.js';

// MOB-03: auth and session go through `@sofiapp/api-client`; every other feature still uses the
// axios `apiClient` until it is extracted (MOB-06, MOB-07). Both share base URL, cookies and CSRF.

// The browser's fetch, bound so it is not called with a foreign `this`.
const browserFetch: FetchLike = (url, init) => fetch(url, init as RequestInit);

const transport = createCookieCsrfTransport({
  baseUrl: API_BASE_URL,
  fetch: browserFetch,
  readCsrfToken: () => getCookie('csrfToken'),
  onAccessEvent: (event) => {
    // Same rule as the axios interceptor: only an active session that ends mid-use logs out. A 401
    // while 'idle'/'loading' is the normal /auth/me probe on a cold start without a session.
    if (event.type === 'session-ended' && useAuthStore.getState().status === 'authenticated') {
      useAuthStore.getState().logout();
    }
  },
});

export const authApi: AuthApi = createAuthApi(transport);
