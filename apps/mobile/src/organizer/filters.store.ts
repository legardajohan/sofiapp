import type { OrganizerFilters, OrganizerState } from '@sofiapp/shared/organizer';
import { create } from 'zustand';

/** What the Organizer tab shows: one state, or the activity feed («Historial»). */
export type OrganizerView = OrganizerState | 'historial';

interface OrganizerFiltersState {
  view: OrganizerView;
  filters: OrganizerFilters;
  /** Name of the filtered client, only to paint the chip (the API filters by id). */
  clientName: string | null;
  setView(view: OrganizerView): void;
  update(changes: Partial<OrganizerFilters>): void;
  /** From a pending task's detail: «Ver pendientes de este contacto». */
  filterByClient(clienteId: string, name: string): void;
  clear(): void;
}

/** Number of active filters, for the button's count. */
export function activeFiltersCount(filters: OrganizerFilters): number {
  return [filters.desde || filters.hasta, filters.responsableId, filters.clienteId].filter(Boolean).length;
}

export const useOrganizerFilters = create<OrganizerFiltersState>()((set) => ({
  view: 'pendiente',
  filters: {},
  clientName: null,
  setView: (view) => set({ view }),
  update: (changes) =>
    set((s) => {
      const filters = { ...s.filters, ...changes };
      return { filters, clientName: filters.clienteId ? s.clientName : null };
    }),
  filterByClient: (clienteId, name) => set((s) => ({ filters: { ...s.filters, clienteId }, clientName: name })),
  clear: () => set({ filters: {}, clientName: null }),
}));
