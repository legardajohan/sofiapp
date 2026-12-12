import {
  createConversationActionsApi,
  createConversationActionsHooks,
  createInboxApi,
  createInboxHooks,
  createSendWindowApi,
  type ConversationActionsApi,
  type ConversationActionsHooks,
  type InboxApi,
  type InboxHooks,
  type SendWindowApi,
} from '@sofiapp/api-client';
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
