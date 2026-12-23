import { create } from 'zustand';
import type { IAppConfig } from '@sofiapp/shared/account';
import type { ISessionUser } from '@sofiapp/shared/auth';

// MOB-05 D7: client state of the session. The routes (`Stack.Protected`) read `status` and nothing
// else decides which screen is reachable. Server data (me, consent, requests) lives in TanStack Query.

export type SessionStatus =
  | 'booting'
  | 'offline'
  | 'update-required'
  | 'signed-out'
  | 'access-unavailable'
  | 'needs-ai-consent'
  | 'signed-in';

interface SessionState {
  status: SessionStatus;
  user: ISessionUser | null;
  config: IAppConfig | null;
  /** MOB-10 D8: the password change is swapping this device's tokens (socket paused, 401s ignored). */
  rotatingSession: boolean;
  setRotatingSession(rotating: boolean): void;
  setStatus(status: SessionStatus): void;
  setSession(user: ISessionUser, status: SessionStatus): void;
  setConfig(config: IAppConfig | null): void;
  signedOut(): void;
}

export const useSessionStore = create<SessionState>()((set) => ({
  status: 'booting',
  user: null,
  config: null,
  rotatingSession: false,
  setRotatingSession: (rotatingSession) => set({ rotatingSession }),
  setStatus: (status) => set({ status }),
  setSession: (user, status) => set({ user, status }),
  setConfig: (config) => set({ config }),
  signedOut: () => set({ status: 'signed-out', user: null }),
}));
