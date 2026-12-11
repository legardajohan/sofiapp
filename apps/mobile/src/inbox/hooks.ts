import { createInboxHooks, type InboxHooks } from '@sofiapp/api-client';
import { inboxApi } from '@/lib/api';

// MOB-06 D3: the same inbox hooks as the web, over the Bearer transport.
export const inboxHooks: InboxHooks = createInboxHooks(inboxApi);
