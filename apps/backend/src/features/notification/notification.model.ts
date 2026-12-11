import { Schema, model } from 'mongoose';
import { CONVERSATION_NOTIFICATION_TYPES, type INotificationDocument } from './notification.types.js';

// Colección tenant-scoped. Se accede SIEMPRE vía *Scoped.
const NotificationSchema = new Schema<INotificationDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tipo: { type: String, enum: ['handoff', 'assignment', 'account_deletion_request'], required: true },
    // MOB-05: only the conversation types carry it; `account_deletion_request` does not.
    conversacionId: {
      type: Schema.Types.ObjectId,
      ref: 'Cliente',
      default: null,
      required(this: INotificationDocument): boolean {
        return CONVERSATION_NOTIFICATION_TYPES.includes(this.tipo);
      },
    },
    clienteResumen: { type: String, required: true },
    // `null` = Sofi (handoff automático, HU-IA-03).
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorNombre: { type: String, required: true },
    mensaje: { type: String, required: true },
    leidaAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'notifications' },
);

// Cubre el listado (`sort createdAt desc`) y el conteo de no leídas: mismo prefijo tenantId+userId.
NotificationSchema.index({ tenantId: 1, userId: 1, createdAt: -1 });

export const Notification = model<INotificationDocument>('Notification', NotificationSchema);
