// `@sofiapp/shared/organizer` (MOB-13): the Organizer of pending tasks (HU-PDF-01, HU-PDF-02) for
// web and mobile. Field names are legacy API data (rule 8): they stay as the API sends them.
import type { Paginated } from '../inbox/inbox.types.js';

/** Organizer states. The backend derives them; clients only paint them. */
export const ORGANIZER_STATES = ['pendiente', 'vencido', 'pospuesto', 'cerrado'] as const;
export type OrganizerState = (typeof ORGANIZER_STATES)[number];

/** Built-in close reasons. Their names come from the API (`GET /organizador/motivos-cierre`). */
export const CLOSE_REASON_KEYS = [
  'contactado',
  'gestion-realizada',
  'venta',
  'info-enviada',
  'solucionada',
  'no-interesado',
  'no-respondio',
  'cancelada',
  'sin-seguimiento',
] as const;
export type CloseReasonKey = (typeof CLOSE_REASON_KEYS)[number];

export const PENDING_EVENT_TYPES = [
  'programado',
  'reprogramado',
  'vencido',
  'pospuesto',
  'cerrado',
  'reabierto',
] as const;
export type PendingEventType = (typeof PENDING_EVENT_TYPES)[number];

export type PendingEventOrigin = 'organizador' | 'rapido' | 'nota' | 'sistema';

export interface UserRefDTO {
  id: string;
  nombre: string | null;
}

export interface PendingClientDTO {
  nombre: string | null;
  telefono: string;
}

/** One pending task of the Organizer. `id` is the note id: the pending task IS the note. */
export interface OrganizerItemDTO {
  id: string;
  clienteId: string;
  cliente: PendingClientDTO;
  descripcion: string;
  programadoDia: string;
  programadoHora: string | null;
  recordatorioAt: string | null;
  /** HU-PDF-02 A1: when the reminder fires (before `recordatorioAt` if a lead time was asked). */
  avisoAt: string | null;
  avisoAntesMin: number;
  estado: OrganizerState;
  vecesPospuesto: number;
  responsable: UserRefDTO;
  cerradoAt: string | null;
  cerradoPor: UserRefDTO | null;
  /** The `recordatorioAt` the client saw; sent back on close and postpone (optimistic control). */
  version: string | null;
}

export interface ScheduleSnapshotDTO {
  dia: string | null;
  hora: string | null;
  recordatorioAt: string | null;
}

export interface PendingEventDTO {
  id: string;
  notaId: string;
  clienteId: string;
  cliente: PendingClientDTO | null;
  tipo: PendingEventType;
  /** `null` = the system. */
  actor: UserRefDTO | null;
  responsable: UserRefDTO;
  at: string;
  antes: ScheduleSnapshotDTO | null;
  despues: ScheduleSnapshotDTO | null;
  motivo: string | null;
  motivos: { key: CloseReasonKey | null; motivoId: string | null; nombre: string }[];
  otroMotivo: string | null;
  comentario: string | null;
  tags: { id: string; nombre: string; color: string }[];
  origen: PendingEventOrigin;
}

export interface CloseReasonsDTO {
  predefinidos: { key: CloseReasonKey; nombre: string }[];
  personalizados: { id: string; nombre: string }[];
}

export interface CustomCloseReasonDTO {
  id: string;
  nombre: string;
}

/** `GET /organizador/activos`: the user's fired reminders not handled yet. */
export interface ActiveRemindersDTO {
  items: OrganizerItemDTO[];
  total: number;
}

export type OrganizerCountsDTO = Record<OrganizerState, number>;
export type OrganizerPage = Paginated<OrganizerItemDTO>;
export type PendingActivityPage = Paginated<PendingEventDTO>;

export interface OrganizerFilters {
  /** Civil days `YYYY-MM-DD`. */
  desde?: string;
  hasta?: string;
  clienteId?: string;
  responsableId?: string;
}

export interface ClosePendingBody {
  motivoKeys: CloseReasonKey[];
  motivoIds: string[];
  otro?: { texto: string };
  comentario?: string;
  tagIds: string[];
  version: string | null;
}

/** The new day and time are wall-clock values; the client adds its IANA zone (`tz`). */
export interface PostponePendingBody {
  motivo: string;
  nuevoDia: string;
  nuevaHora: string;
  tagIds: string[];
  version: string | null;
}

export interface OrganizerPreferenceDTO {
  activo: boolean;
}

/**
 * The minimum the close and postpone forms need. Built the same way from the Organizer list, the
 * reminders, the bell and the pipeline's «Pendientes» column.
 */
export interface ManageablePending {
  id: string;
  clienteId: string;
  clienteNombre: string;
  descripcion: string;
  programadoDia: string;
  programadoHora: string | null;
  version: string | null;
}
