// `@sofiapp/api-client` (MOB-03, ADR 0027 D2-D3): API functions over an injectable transport.
// No DOM, no React Native, no billing.
export type {
  HttpTransport,
  HttpRequest,
  HttpMethod,
  FetchLike,
  FetchInit,
  ResponseLike,
  AbortSignalLike,
  BaseTransportOptions,
} from './transport.js';
export { DEFAULT_TIMEOUT_MS } from './transport.js';
export { createCookieCsrfTransport } from './cookie-csrf.transport.js';
export type { CookieCsrfTransportOptions } from './cookie-csrf.transport.js';
export { createBearerTransport } from './bearer.transport.js';
export type { BearerTransportOptions, TokenStore } from './bearer.transport.js';
export type { AccessEvent, AccessEventListener } from './access-events.js';
export { isApiError, apiErrorMessage, createApiError } from './errors.js';
export type { ApiError } from './errors.js';
export { createAuthApi } from './auth.api.js';
export type { AuthApi } from './auth.api.js';
export { createAccountApi } from './account.api.js';
export type { AccountApi } from './account.api.js';
export { createAppConfigApi } from './app-config.api.js';
export type { AppConfigApi } from './app-config.api.js';
