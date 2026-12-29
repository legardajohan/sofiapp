import type { Document, Types } from 'mongoose';

export type AuditAccion =
  | 'conversation.assign'
  | 'conversation.handoff'
  | 'cliente.update'
  /** META-05 — personal data of a contact erased on request. Only counts, never values. */
  | 'cliente.erased'
  /** Clasificación de intención de compra que movió (o propuso mover) el semáforo — HU-IA-05. */
  | 'cliente.semaforo'
  /** La IA cambió el tema (producto consultado) de la conversación — HU-REP-03. Actor `null`. */
  | 'cliente.tema'
  // HU-IA-06. `cliente.extract`: la IA escribió `datosExtraidos` (actor `null` si fue el worker).
  // `cliente.extract-confirm`: una persona pasó esos datos a la ficha. En ambos el correo viaja
  // como `[oculto]`: `audit_events` no tiene gate por rol.
  | 'cliente.extract'
  | 'cliente.extract-confirm'
  | 'contact-note.create'
  | 'contact-note.update'
  | 'contact-note.delete'
  | 'contact-note.pendiente-cerrar'
  | 'contact-note.pendiente-reabrir'
  /** HU-PDF-02 — aplazamiento desde el Organizador. Nunca el texto de la nota. */
  | 'contact-note.pendiente-posponer'
  | 'lead.create'
  | 'lead.update'
  | 'lead.delete'
  // Cambio de etapa del pipeline (HU-PIPE-01). Acción propia y no `lead.update` para que el
  // historial de etapa se pueda consultar sin que se le cuelen las altas y las bajas.
  | 'lead.estado'
  /** Cambio del semáforo comercial del lead — HU-CRM-04. */
  | 'lead.semaforo'
  // Campañas de remarketing (HU-MARK-01). El ciclo entero deja rastro porque una campaña gasta
  // cupo del número y escribe a gente real: quién la lanzó, quién la paró y cuándo tiene que poder
  // reconstruirse meses después.
  | 'campaign.create'
  | 'campaign.launch'
  | 'campaign.send'
  | 'campaign.pause'
  | 'campaign.resume'
  | 'campaign.cancel'
  // HU-MARK-03 — programación con fecha/hora e imagen.
  | 'campaign.schedule'
  | 'campaign.reschedule'
  // HU-CONF-01 — ventanas horarias de envío. `send-window.update`: cambio de la política (antes y
  // después completos). `campaign.retenida-horario`: una vez por transición de la campaña a
  // retenida. `mensaje.retenido-horario`: un envío a un cliente que no salió por el horario
  // (`flujo`, `recordatorio`, `ia`); actor `null`, lo decide el sistema.
  | 'send-window.update'
  | 'campaign.retenida-horario'
  | 'mensaje.retenido-horario'
  // AUTH-03 — gestión de usuarios del tenant. Nunca se audita el password, ni siquiera su hash.
  | 'user.created'
  | 'user.updated'
  | 'user.role_changed'
  | 'user.coordinator_changed'
  | 'user.team_moved'
  | 'user.deactivated'
  | 'user.reactivated'
  | 'user.password_reset'
  /** Al desactivar: sus conversaciones se reasignaron o volvieron a la bandeja sin asignar. */
  | 'user.conversations_moved'
  // AUTH-05 — usuario principal y jerarquía de gestión.
  | 'user.deleted'
  | 'user.password_changed'
  | 'user.admin_permission_changed'
  // MOB-05 — the user asked to delete their own account; `account.deletion_dismissed`: an
  // administrator dismissed it (the actual deletion is `user.deleted`).
  | 'account.deletion_requested'
  | 'account.deletion_dismissed';
export type AuditEntidad = 'cliente' | 'contact-note' | 'lead' | 'campaign' | 'send-window' | 'user';

// Colección tenant-scoped genérica de auditoría. Se accede SIEMPRE vía *Scoped.
export interface IAuditEvent {
  tenantId: Types.ObjectId;
  /**
   * Quién lo hizo. `null` significa **el sistema**, no "actor desconocido": hoy solo lo usa el
   * handoff automático de HU-IA-03, que dispara desde el worker sin que ninguna persona haya
   * pulsado nada. Inventar un actor —el primer admin del tenant, por ejemplo— habría dejado en la
   * bitácora que alguien hizo algo que no hizo.
   */
  actorId: Types.ObjectId | null;
  accion: AuditAccion;
  entidad: AuditEntidad;
  entidadId: Types.ObjectId;
  antes: Record<string, unknown>;
  despues: Record<string, unknown>;
}

export interface IAuditEventDocument extends IAuditEvent, Document {}

export interface IAuditEventResponse {
  id: string;
  /** `null` = acción del sistema (ver `IAuditEvent.actorId`). */
  actorId: string | null;
  accion: AuditAccion;
  entidad: AuditEntidad;
  entidadId: string;
  antes: Record<string, unknown>;
  despues: Record<string, unknown>;
  createdAt: string;
}

export interface RecordAuditInput {
  /** `null` = acción del sistema (ver `IAuditEvent.actorId`). */
  actorId: string | null;
  accion: AuditAccion;
  entidad: AuditEntidad;
  entidadId: string;
  antes: Record<string, unknown>;
  despues: Record<string, unknown>;
}
