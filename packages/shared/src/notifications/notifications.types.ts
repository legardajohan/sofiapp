// `@sofiapp/shared/notifications` (MOB-10): the bell of web and mobile (HU-NOTIF-01, MOB-05).
// Field names are legacy API data (rule 8): they stay as the API sends them.

export const NOTIFICATION_TYPES = [
  'handoff',
  'assignment',
  'account_deletion_request',
  'channel_connection',
] as const;

/**
 * `account_deletion_request` (MOB-05): someone asked from the mobile app to delete their account.
 * `channel_connection` (META-05): the company's WhatsApp needs attention.
 */
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Types tied to a conversation: they always carry `conversacionId`. */
export const CONVERSATION_NOTIFICATION_TYPES: readonly NotificationType[] = ['handoff', 'assignment'];

export interface NotificationDTO {
  id: string;
  tipo: NotificationType;
  /** `null` for types not tied to a conversation. */
  conversacionId: string | null;
  clienteResumen: string;
  /** `null` = Sofi (automatic handoff). */
  actorId: string | null;
  actorNombre: string;
  mensaje: string;
  leidaAt: string | null;
  createdAt: string;
}

/** `GET /api/notifications/unread-count`. */
export interface UnreadNotificationsDTO {
  count: number;
}

/** `notification:new` (MOB-05): a bell notification not tied to a conversation, sent to its recipient. */
export interface RealtimeNotificationEvent {
  type: 'notification:new';
  tenantId: string;
  targetUserId: string;
  notificationType: NotificationType;
  message: string;
}
