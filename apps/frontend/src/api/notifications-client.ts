import {
  createActivityApi,
  createNotificationsApi,
  createNotificationsHooks,
  type ActivityApi,
  type NotificationsApi,
  type NotificationsHooks,
} from '@sofiapp/api-client';
import { webTransport } from './auth-client.js';

// MOB-10: the bell and the activity heartbeat go through `@sofiapp/api-client`, the same functions and
// hooks the mobile app uses.
export const notificationsApi: NotificationsApi = createNotificationsApi(webTransport);
export const notificationsHooks: NotificationsHooks = createNotificationsHooks(notificationsApi);
export const activityApi: ActivityApi = createActivityApi(webTransport);
