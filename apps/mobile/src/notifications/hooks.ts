import { createNotificationsHooks, type NotificationsHooks } from '@sofiapp/api-client';
import { notificationsApi } from '@/lib/api';

// MOB-10: the same bell hooks as the web, over the Bearer transport.
export const notificationsHooks: NotificationsHooks = createNotificationsHooks(notificationsApi);
