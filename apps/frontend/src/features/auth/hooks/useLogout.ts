import { logout as logoutRequest } from '../api.js';
import { useAuthStore } from '@/stores/authStore';

/** Server logout (best effort) and then local logout + redirect. */
export function useLogout(): () => Promise<void> {
  const storeLogout = useAuthStore((s) => s.logout);
  return async (): Promise<void> => {
    try {
      await logoutRequest();
    } catch {
      /* best-effort: the cookie may already be invalid */
    }
    storeLogout();
  };
}
