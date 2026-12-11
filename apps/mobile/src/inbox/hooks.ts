import {
  createConversationActionsHooks,
  createInboxHooks,
  type ConversationActionsHooks,
  type InboxHooks,
} from '@sofiapp/api-client';
import { conversationActionsApi, inboxApi } from '@/lib/api';

// MOB-06 D3: the same inbox hooks as the web, over the Bearer transport. MOB-07 adds the
// conversation actions (assign, tags, stage, templates, report).
export const inboxHooks: InboxHooks = createInboxHooks(inboxApi);
export const actionsHooks: ConversationActionsHooks = createConversationActionsHooks(conversationActionsApi);
