import {
  createCatalogApi,
  type CatalogApi,
  createLeadsApi,
  type LeadsApi,
  createCampaignsApi,
  createReportsApi,
  type CampaignsApi,
  type ReportsApi,
  createConversationActionsApi,
  createConversationActionsHooks,
  createContactsApi,
  createOrganizerApi,
  createInboxApi,
  createInboxHooks,
  createSendWindowApi,
  type ConversationActionsApi,
  type ContactsApi,
  type ConversationActionsHooks,
  type InboxApi,
  type InboxHooks,
  type OrganizerApi,
  type SendWindowApi,
  createUsersApi,
  type UsersApi,
  createMessageReportsApi,
  type MessageReportsApi,
} from '@sofiapp/api-client';
import { deviceTimeZone } from '@sofiapp/core';
import { webTransport } from './auth-client.js';

// MOB-06: inbox and thread reads (list, thread, mark as read, tags and users for the filters) go
// through `@sofiapp/api-client`, the same functions and hooks the mobile app uses. MOB-07 adds the
// sends and the conversation actions (assign, tags, template, report).
export const inboxApi: InboxApi = createInboxApi(webTransport);
export const inboxHooks: InboxHooks = createInboxHooks(inboxApi);
export const conversationActionsApi: ConversationActionsApi = createConversationActionsApi(webTransport);
/** MOB-11: the send-window status, read the same way by the mobile app. */
export const sendWindowApi: SendWindowApi = createSendWindowApi(webTransport);
export const conversationActionsHooks: ConversationActionsHooks = createConversationActionsHooks(conversationActionsApi);
/** MOB-12: contact card, AI extraction and summary, notes and the catalogs' reads. */
export const contactsApi: ContactsApi = createContactsApi(webTransport, { timeZone: deviceTimeZone });
/** MOB-13: the Organizer of pending tasks, the same calls the mobile app makes. */
export const organizerApi: OrganizerApi = createOrganizerApi(webTransport, { timeZone: deviceTimeZone });
// MOB-16: reading and controlling campaigns; the wizard keeps its own calls.
export const campaignsApi: CampaignsApi = createCampaignsApi(webTransport, { timeZone: deviceTimeZone });

// MOB-17: tenant reports. The pages pass the browser's zone themselves (`ZONA_DEL_VISOR`).
export const reportsApi: ReportsApi = createReportsApi(webTransport);

// MOB-14: leads and the pipeline, shared with the mobile app.
export const leadsApi: LeadsApi = createLeadsApi(webTransport);
// MOB-18: users management and account deletion requests, the same calls the mobile app makes.
export const usersApi: UsersApi = createUsersApi(webTransport);
// MOB-19: reports of Sofi's answers, the same calls the mobile app makes.
export const messageReportsApi: MessageReportsApi = createMessageReportsApi(webTransport);
// MOB-15: managing pipeline stages and tags, the same calls the mobile app makes.
export const catalogApi: CatalogApi = createCatalogApi(webTransport);
