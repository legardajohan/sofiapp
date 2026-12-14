import type { ManageablePending } from '@sofiapp/shared/organizer';
import { create } from 'zustand';

// MOB-13 D6: one place opens the close and postpone sheets, so the list, the detail and the in-app
// reminder share them (mounted once in the `(app)` layout).

export type ManageAction = 'close' | 'postpone';

interface ManagePendingState {
  action: ManageAction | null;
  pending: ManageablePending | null;
  open(action: ManageAction, pending: ManageablePending): void;
  close(): void;
}

export const useManagePending = create<ManagePendingState>()((set) => ({
  action: null,
  pending: null,
  open: (action, pending) => set({ action, pending }),
  close: () => set({ action: null, pending: null }),
}));
