// Organizer of pending tasks (HU-PDF-02, MOB-13): labels and time phrases shared by web and mobile.
import type {
  ManageablePending,
  OrganizerItemDTO,
  OrganizerState,
  PendingClientDTO,
  PendingEventType,
} from '@sofiapp/shared/organizer';
import { toCivilDay } from './agenda.js';

export const ORGANIZER_STATE_LABEL: Readonly<Record<OrganizerState, string>> = {
  pendiente: 'Pendiente',
  vencido: 'Vencido',
  pospuesto: 'Pospuesto',
  cerrado: 'Cerrado',
};

export const PENDING_EVENT_LABEL: Readonly<Record<PendingEventType, string>> = {
  programado: 'Programado',
  reprogramado: 'Reprogramado desde la nota',
  vencido: 'Aviso enviado',
  pospuesto: 'Pospuesto',
  cerrado: 'Cerrado',
  reabierto: 'Reabierto',
};

/** Name to show for a contact: their name or, if they never gave it, their phone. */
export function pendingClientName(client: PendingClientDTO | null): string {
  if (!client) return 'Contacto eliminado';
  return client.nombre || client.telefono || 'Sin nombre';
}

/** What the close and postpone forms need, from an Organizer row. */
export function manageableFromOrganizer(item: OrganizerItemDTO): ManageablePending {
  return {
    id: item.id,
    clienteId: item.clienteId,
    clienteNombre: pendingClientName(item.cliente),
    descripcion: item.descripcion,
    programadoDia: item.programadoDia,
    programadoHora: item.programadoHora,
    version: item.version,
  };
}

/** The instant of a local wall-clock day and time (`YYYY-MM-DD` + `HH:mm`). */
export function localInstant(day: string, time: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const [h, min] = time.split(':').map(Number) as [number, number];
  return new Date(y, m - 1, d, h, min, 0, 0);
}

/** Tomorrow as a local civil day: the default when postponing. */
export function tomorrow(now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  return toCivilDay(d);
}

/** «Venció hace 5 min», «hace 2 h», «hace 3 d». */
export function overdueSince(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Vencido';
  const min = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'Venció ahora';
  if (min < 60) return `Venció hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Venció hace ${h} h`;
  return `Venció hace ${Math.round(h / 24)} d`;
}

/**
 * When a reminder stands: «Vence en 8 min» while the requested lead time runs (HU-PDF-02 A1) and,
 * once the time passed, «Venció hace 5 min».
 */
export function reminderMoment(iso: string | null, now: Date = new Date()): string {
  if (iso && new Date(iso).getTime() > now.getTime()) {
    const min = Math.max(1, Math.ceil((new Date(iso).getTime() - now.getTime()) / 60_000));
    return `Vence en ${min} min`;
  }
  return overdueSince(iso, now);
}

/** «1 recordatorio pendiente», «3 recordatorios pendientes». */
export function remindersCountLabel(total: number): string {
  return total === 1 ? '1 recordatorio pendiente' : `${total} recordatorios pendientes`;
}
