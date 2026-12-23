import { create } from 'zustand';

/** One audio at a time in the thread (MOB-06 D9): playing one pauses the one before. */
interface AudioPlayerState {
  activeId: string | null;
  setActive(id: string | null): void;
}

export const useAudioPlayerStore = create<AudioPlayerState>()((set) => ({
  activeId: null,
  setActive: (activeId) => set({ activeId }),
}));
