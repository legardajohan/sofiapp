import { createLeadsHooks, type LeadsHooks } from '@sofiapp/api-client';
import type { LeadsFilters, PipelineFilters } from '@sofiapp/shared/leads';
import { create } from 'zustand';
import { leadsApi } from '@/lib/api';
import { useIsOnline } from '@/lib/online-manager';

// MOB-14: the same lead and pipeline hooks as the web, over the Bearer transport.
export const leadsHooks: LeadsHooks = createLeadsHooks(leadsApi);

/** What a disabled action says while offline (D12). Changes are not queued. */
export const OFFLINE_ACTION_HINT = 'Sin conexión: podrás hacer cambios cuando vuelva la red.';

/** Lead changes need the network: offline, the cached data stays readable but read-only. */
export function useCanMutate(): boolean {
  return useIsOnline();
}

interface LeadFiltersState {
  /** The list: text and every filter of the web. */
  list: LeadsFilters;
  /** The board: no text, no stage (it groups by stage) and no tag, which `/pipeline` rejects. */
  board: PipelineFilters;
  updateList(patch: Partial<LeadsFilters>): void;
  updateBoard(patch: Partial<PipelineFilters>): void;
  clearList(): void;
  clearBoard(): void;
}

/** Client state of the lead filters (Zustand, CLAUDE.md §5.3), kept in memory while the app runs. */
export const useLeadFiltersStore = create<LeadFiltersState>()((set) => ({
  list: {},
  board: {},
  updateList: (patch) => set((s) => ({ list: { ...s.list, ...patch } })),
  updateBoard: (patch) => set((s) => ({ board: { ...s.board, ...patch } })),
  // Clearing the filters keeps the text: it has its own field and its own clear button.
  clearList: () => set((s) => ({ list: s.list.q ? { q: s.list.q } : {} })),
  clearBoard: () => set({ board: {} }),
}));
