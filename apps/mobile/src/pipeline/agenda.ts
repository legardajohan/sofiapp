import { CATALOG_COLOR_PRESETS, fromCivilDay, toCivilDay } from '@sofiapp/core';
import { DEFAULT_STAGE_COLOR } from '@sofiapp/shared/catalog';
import type { OrganizerItemDTO } from '@sofiapp/shared/organizer';

/**
 * The gold of the board's first page («Pendientes»). It is the «Ámbar» of the stage palette, so the
 * page reads as one more stage and no hex lives in the app (apps/mobile/CLAUDE.md, tokens).
 */
export const AGENDA_COLOR: string =
  CATALOG_COLOR_PRESETS.find((preset) => preset.name === 'Ámbar')?.hex ?? DEFAULT_STAGE_COLOR;

export interface AgendaSection {
  key: string;
  title: string;
  overdue: boolean;
  items: OrganizerItemDTO[];
}

/** Day then time; an "all day" reminder goes after the timed ones of its day. */
function chronological(a: OrganizerItemDTO, b: OrganizerItemDTO): number {
  const byDay = a.programadoDia.localeCompare(b.programadoDia);
  if (byDay !== 0) return byDay;
  return (a.programadoHora ?? '24:00').localeCompare(b.programadoHora ?? '24:00');
}

/** «Hoy», «Mañana» or «Viernes, 18 de diciembre» (with the year when it is not this one). */
export function agendaDayTitle(day: string, now: Date = new Date()): string {
  const today = toCivilDay(now);
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  if (day === today) return 'Hoy';
  if (day === toCivilDay(next)) return 'Mañana';
  const date = fromCivilDay(day);
  const label = date.toLocaleDateString('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * The open reminders of the leads' notes as an agenda: «Vencidos» first (oldest first, they are
 * the most urgent), then one section per day, each in time order. Duplicates (the same note in two
 * pages while it changes state) are kept once.
 */
export function groupAgenda(items: readonly OrganizerItemDTO[], now: Date = new Date()): AgendaSection[] {
  const seen = new Set<string>();
  const unique = items.filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
  const sorted = [...unique].sort(chronological);

  const overdue = sorted.filter((item) => item.estado === 'vencido');
  const sections: AgendaSection[] = [];
  if (overdue.length > 0) sections.push({ key: 'vencidos', title: 'Vencidos', overdue: true, items: overdue });

  for (const item of sorted) {
    if (item.estado === 'vencido') continue;
    const last = sections[sections.length - 1];
    if (last && !last.overdue && last.key === item.programadoDia) {
      last.items.push(item);
    } else {
      sections.push({ key: item.programadoDia, title: agendaDayTitle(item.programadoDia, now), overdue: false, items: [item] });
    }
  }
  return sections;
}
