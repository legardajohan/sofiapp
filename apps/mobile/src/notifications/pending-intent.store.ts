import { create } from 'zustand';
import type { PushTarget } from './push-routing';

// MOB-08 D4: a tapped push waits here until the session is `signed-in`. Without a session the root
// layout shows the login (or the access-unavailable screen); the target opens after a valid login.

interface PendingIntentState {
  target: PushTarget | null;
  set(target: PushTarget): void;
  /** Returns the waiting target once and forgets it. */
  take(): PushTarget | null;
  clear(): void;
}

export const usePendingIntent = create<PendingIntentState>()((set, get) => ({
  target: null,
  set: (target) => set({ target }),
  take: () => {
    const { target } = get();
    if (target) set({ target: null });
    return target;
  },
  clear: () => set({ target: null }),
}));
