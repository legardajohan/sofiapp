import type { AiConsentRequest, IAiConsentStatus, IDeletionRequest } from '@sofiapp/shared/account';
import type { HttpTransport } from './transport.js';

export interface AccountApi {
  /** Latest AI disclosure accepted by the caller and the current version (MOB-05 D4). */
  getAiConsent(): Promise<IAiConsentStatus>;
  acceptAiConsent(dto: AiConsentRequest): Promise<IAiConsentStatus>;
  /** The caller's pending deletion request, or null. */
  getDeletionRequest(): Promise<IDeletionRequest | null>;
  /** Idempotent: returns the pending request if there is one already. */
  requestDeletion(): Promise<IDeletionRequest>;
}

/** The caller's own account (MOB-05). User and tenant always come from the token. */
export function createAccountApi(transport: HttpTransport): AccountApi {
  return {
    getAiConsent: () => transport.request<IAiConsentStatus>({ method: 'GET', path: '/account/ai-consent' }),
    acceptAiConsent: (dto) =>
      transport.request<IAiConsentStatus>({ method: 'POST', path: '/account/ai-consent', body: dto }),
    getDeletionRequest: () =>
      transport.request<IDeletionRequest | null>({ method: 'GET', path: '/account/deletion-request' }),
    requestDeletion: () => transport.request<IDeletionRequest>({ method: 'POST', path: '/account/deletion-request' }),
  };
}
