import type { OrganizerFilters, OrganizerState } from '@sofiapp/shared/organizer';

/**
 * TanStack Query keys of the Organizer (MOB-13). They are the keys the web already used
 * (`['organizador', …]`, `['pendientes']`): notes, the pipeline and the realtime invalidate those
 * prefixes, and changing them would silently stop the refresh.
 */
export const organizerKeys = {
  root: ['organizador'] as const,
  preference: ['organizador', 'preferencia'] as const,
  active: ['organizador', 'activos'] as const,
  list: (state: OrganizerState, filters: OrganizerFilters, page: number) =>
    ['organizador', 'lista', state, filters, page] as const,
  counts: (filters: OrganizerFilters) => ['organizador', 'conteos', filters] as const,
  detail: (id: string) => ['organizador', 'detalle', id] as const,
  history: (id: string | null) => ['organizador', 'historial', id] as const,
  activity: (filters: Pick<OrganizerFilters, 'clienteId' | 'responsableId'>, page: number) =>
    ['organizador', 'actividad', filters, page] as const,
  reasons: ['organizador', 'motivos'] as const,
  /** The pipeline's «Pendientes» column (HU-PDF-01): a pending task feeds both. */
  pending: ['pendientes'] as const,
};
