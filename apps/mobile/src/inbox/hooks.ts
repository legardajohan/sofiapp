import {
  createConversationActionsHooks,
  createInboxHooks,
  createSendWindowHooks,
  type ConversationActionsHooks,
  type InboxHooks,
  type SendWindowHooks,
} from '@sofiapp/api-client';
import { conversationActionsApi, inboxApi, sendWindowApi } from '@/lib/api';

// MOB-06 D3: the same inbox hooks as the web, over the Bearer transport. MOB-07 adds the
// conversation actions (assign, tags, stage, templates, report). MOB-11 adds Sofi on/off,
// the overview, the traffic light and the media retry (all in `actionsHooks`).
export const inboxHooks: InboxHooks = createInboxHooks(inboxApi);
export const actionsHooks: ConversationActionsHooks = createConversationActionsHooks(conversationActionsApi);
// MOB-11: the send-window status, to warn before writing outside the company's hours.
export const sendWindowHooks: SendWindowHooks = createSendWindowHooks(sendWindowApi);
