import type { Document, Types } from 'mongoose';
import type { NotificationDTO, NotificationType } from '@sofiapp/shared/notifications';

// MOB-10: the type and the response come from `@sofiapp/shared/notifications`, shared with web and mobile.
export { CONVERSATION_NOTIFICATION_TYPES, NOTIFICATION_TYPES } from '@sofiapp/shared/notifications';
export type NotificationTipo = NotificationType;

// Colección tenant-scoped. Se accede SIEMPRE vía *Scoped.
export interface INotification {
  tenantId: Types.ObjectId;
  /** Destinatario. Filtrar por este campo —no solo por tenant— es lo que impide que un admin lea
   *  o marque como leída la notificación de OTRO admin del mismo tenant. */
  userId: Types.ObjectId;
  tipo: NotificationTipo;
  /** `null` for types not tied to a conversation (MOB-05: `account_deletion_request`). */
  conversacionId: Types.ObjectId | null;
  /** Snapshot (`nombre ?? telefono`) tomado al crear la notificación — mismo criterio que
   *  `audit_events.antes/despues`: evita depender de un `populate` que saltaría el repositorio
   *  scoped o de que la conversación siga existiendo igual después. */
  clienteResumen: string;
  /** `null` = Sofi (handoff automático, HU-IA-03). */
  actorId: Types.ObjectId | null;
  actorNombre: string;
  mensaje: string;
  leidaAt: Date | null;
}

export interface INotificationDocument extends INotification, Document {}

export type INotificationResponse = NotificationDTO;

export interface CreateNotificationInput {
  userId: string;
  tipo: NotificationTipo;
  /** Required for conversation types; `null` for `account_deletion_request`. */
  conversacionId: string | null;
  clienteResumen: string;
  actorId: string | null;
  actorNombre: string;
  mensaje: string;
}
