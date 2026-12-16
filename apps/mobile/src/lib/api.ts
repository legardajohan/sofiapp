import {
  createCatalogApi,
  createLeadsApi,
  createAccountApi,
  createActivityApi,
  createAppConfigApi,
  createAuthApi,
  createBearerTransport,
  createContactsApi,
  createConversationActionsApi,
  createDevicesApi,
  createInboxApi,
  createNotificationsApi,
  createCampaignsApi,
  createOrganizerApi,
  createReportsApi,
  createUsersApi,
  createMessageReportsApi,
  createSendWindowApi,
  createXhrUpload,
  type AccessEvent,
  type BearerTransport,
  type FetchLike,
  type XhrLike,
} from '@sofiapp/api-client';
import { deviceTimeZone } from '@sofiapp/core';
import { getApiUrl } from '@/config/env';
import { queryClient } from '@/lib/query-client';
import { secureTokenStore } from '@/session/secure-token-store';
import { useSessionStore } from '@/session/session.store';

// The single HTTP client of the app (apps/mobile/CLAUDE.md §5.1): no loose `fetch` in screens.

/**
 * What the transport reports about access (ADR 0027 D7, MOB-05 D6). A revoked session, a deactivated
 * user and a company that is not enabled all look the same: the access-unavailable screen. Only a
 * plain expired session goes back to the login.
 */
export function handleAccessEvent(event: AccessEvent): void {
  const session = useSessionStore.getState();
  // MOB-10 D8: while the password change swaps the tokens, a 401 of a request that left with the old
  // token is expected; the new session is already on its way.
  if (session.rotatingSession) return;
  if (event.type === 'access-unavailable' || event.reason === 'revoked') {
    session.setStatus('access-unavailable');
    return;
  }
  queryClient.clear();
  session.signedOut();
}

export const transport: BearerTransport = createBearerTransport({
  baseUrl: getApiUrl(),
  // The transport passes a real `AbortController.signal`; `FetchLike` only types the part it uses.
  fetch: fetch as unknown as FetchLike,
  tokenStore: secureTokenStore,
  onAccessEvent: handleAccessEvent,
  // MOB-07: uploads report progress through React Native's XMLHttpRequest (`fetch` cannot).
  upload: createXhrUpload(() => new XMLHttpRequest() as unknown as XhrLike),
});

export const authApi = createAuthApi(transport);
export const accountApi = createAccountApi(transport);
export const appConfigApi = createAppConfigApi(transport);
export const inboxApi = createInboxApi(transport);
export const conversationActionsApi = createConversationActionsApi(transport);
export const devicesApi = createDevicesApi(transport);
export const notificationsApi = createNotificationsApi(transport);
export const activityApi = createActivityApi(transport);
export const sendWindowApi = createSendWindowApi(transport);
/** MOB-12: contact card, AI extraction and summary, notes and the catalogs. */
export const contactsApi = createContactsApi(transport, { timeZone: deviceTimeZone });
/** MOB-13: the Organizer of pending tasks; postponing sends the device zone. */
export const organizerApi = createOrganizerApi(transport, { timeZone: deviceTimeZone });
/** MOB-16: following and controlling campaigns; metrics cut by the device's days. */
export const campaignsApi = createCampaignsApi(transport, { timeZone: deviceTimeZone });
/** MOB-17: tenant reports; peak hours and active time cut hours and days in the phone's zone. */
export const reportsApi = createReportsApi(transport, { timeZone: deviceTimeZone });
// MOB-14: leads and the pipeline, the same API as the web.
export const leadsApi = createLeadsApi(transport);
/** MOB-18: users management and account deletion requests. */
export const usersApi = createUsersApi(transport);
/** MOB-19: reports of Sofi's answers, reviewed by the company. */
export const messageReportsApi = createMessageReportsApi(transport);
/** MOB-15: managing pipeline stages and tags, the same calls as the web. */
export const catalogApi = createCatalogApi(transport);
