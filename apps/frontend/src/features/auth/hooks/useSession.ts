import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { fetchMe, type ISessionProfile } from '../api.js';

export const AUTH_KEYS = { me: ['auth', 'me'] } as const;

/** Session as server state. Company users only: the superadmin has no tenant gating. */
export function useSession(): UseQueryResult<ISessionProfile> {
  const status = useAuthStore((s) => s.status);
  const rol = useAuthStore((s) => s.user?.rol);
  return useQuery({
    queryKey: AUTH_KEYS.me,
    queryFn: fetchMe,
    staleTime: 30_000,
    enabled: status === 'authenticated' && rol === 'admin',
  });
}
