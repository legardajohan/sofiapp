/** `account_deletion_request` (MOB-05): someone asked from the mobile app to delete their account. */
export type NotificationTipo = 'handoff' | 'assignment' | 'account_deletion_request';

/** `notification:new` (MOB-05): a bell notification not tied to a conversation, sent to its recipient. */
export interface RealtimeNotificationEvent {
  type: 'notification:new';
  tenantId: string;
  targetUserId: string;
  notificationType: NotificationTipo;
  message: string;
}

export interface NotificationDTO {
  id: string;
  tipo: NotificationTipo;
  /** `null` for types not tied to a conversation. */
  conversacionId: string | null;
  clienteResumen: string;
  actorId: string | null;
  actorNombre: string;
  mensaje: string;
  leidaAt: string | null;
  createdAt: string;
}
