import { create } from 'zustand';

export type LeadsView = 'list' | 'board';

interface LeadsViewState {
  view: LeadsView;
  setView(view: LeadsView): void;
}

/**
 * Which view the Leads tab shows. It lives outside the tab so «Más › Embudo» (and the `/pipeline`
 * deep link) can open the tab already on the board, keeping the tab bar in sight.
 */
export const useLeadsView = create<LeadsViewState>()((set) => ({
  view: 'list',
  setView: (view) => set({ view }),
}));
