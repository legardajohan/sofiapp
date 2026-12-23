import { create } from 'zustand';
import type { PushTarget } from './push-routing';

// MOB-08 D5: with the app open, a push becomes an in-app banner instead of the system alert. The
// open conversation is tracked so a push about it shows nothing (the thread already updates live).

export interface ForegroundBanner {
  /** Changes on every push so a repeated text still restarts the banner. */
  key: number;
  text: string;
  target: PushTarget;
}

interface ForegroundState {
  banner: ForegroundBanner | null;
  activeConversationId: string | null;
  show(text: string, target: PushTarget): void;
  hide(): void;
  setActiveConversation(id: string | null): void;
}

let nextKey = 1;

export const useForeground = create<ForegroundState>()((set) => ({
  banner: null,
  activeConversationId: null,
  show: (text, target) => set({ banner: { key: nextKey++, text, target } }),
  hide: () => set({ banner: null }),
  setActiveConversation: (activeConversationId) => set({ activeConversationId }),
}));
