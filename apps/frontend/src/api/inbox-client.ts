import { createInboxApi, createInboxHooks, type InboxApi, type InboxHooks } from '@sofiapp/api-client';
import { webTransport } from './auth-client.js';

// MOB-06: inbox and thread reads (list, thread, mark as read, tags and users for the filters) go
// through `@sofiapp/api-client`, the same functions and hooks the mobile app uses. Sending and the
// conversation actions stay on axios until MOB-07.
export const inboxApi: InboxApi = createInboxApi(webTransport);
export const inboxHooks: InboxHooks = createInboxHooks(inboxApi);
