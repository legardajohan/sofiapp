import { COMMERCIAL_STATUS_LABEL } from '@sofiapp/core';
import type { EstadoComercial, FiltroBandeja, InboxFilters } from '@sofiapp/shared/inbox';
import type { CompanyRole } from '@sofiapp/shared/auth';
import { create } from 'zustand';

// MOB-06 D1: client state of the inbox filters (Zustand, CLAUDE.md §5.3). Kept per user, so a
// different user signing in on the same phone starts from their own default.

export const VIEW_LABEL: Readonly<Record<FiltroBandeja, string>> = {
  todos: 'Todas',
  mios: 'Mías',
  sin_asignar: 'Sin asignar',
  sofi: 'Sofi activa',
};

/** Lead status labels: the same as the web's (`@sofiapp/core`). */
export const STATUS_LABEL: Readonly<Record<EstadoComercial, string>> = COMMERCIAL_STATUS_LABEL;

/** An advisor starts on their own conversations; administrators and coordinators on all of them. */
export function initialFilters(role: CompanyRole | undefined): InboxFilters {
  return { filtro: role === 'asesor' ? 'mios' : 'todos' };
}

/** How many filters differ from the role's default (the summary chip shows it). */
export function activeFilterCount(filters: InboxFilters, role: CompanyRole | undefined): number {
  const base = initialFilters(role);
  return (
    Number(filters.filtro !== base.filtro) +
    Number(filters.estado !== undefined) +
    Number(filters.etiqueta !== undefined) +
    Number(filters.asignadoA !== undefined)
  );
}

interface InboxFiltersState {
  userId: string | null;
  filters: InboxFilters | null;
  set(userId: string, filters: InboxFilters): void;
}

export const useInboxFiltersStore = create<InboxFiltersState>()((set) => ({
  userId: null,
  filters: null,
  set: (userId, filters) => set({ userId, filters }),
}));

export interface InboxFiltersControl {
  filters: InboxFilters;
  /** The view this role starts on: choosing it is not «filtering». */
  defaultView: FiltroBandeja;
  activeCount: number;
  update(patch: Partial<InboxFilters>): void;
  clear(): void;
}

/** The filters of this user, with the role's default until they change something. */
export function useInboxFilters(user: { sub: string; rolEmpresa?: CompanyRole } | null): InboxFiltersControl {
  const stored = useInboxFiltersStore((s) => (user && s.userId === user.sub ? s.filters : null));
  const setStored = useInboxFiltersStore((s) => s.set);
  const role = user?.rolEmpresa;
  const filters = stored ?? initialFilters(role);
  return {
    filters,
    defaultView: initialFilters(role).filtro,
    activeCount: activeFilterCount(filters, role),
    update: (patch) => {
      if (!user) return;
      // `undefined` in the patch removes that filter, so it never reaches the query string.
      const next = { ...filters, ...patch };
      for (const key of ['estado', 'etiqueta', 'asignadoA'] as const) {
        if (next[key] === undefined) delete next[key];
      }
      setStored(user.sub, next);
    },
    clear: () => {
      if (user) setStored(user.sub, initialFilters(role));
    },
  };
}
