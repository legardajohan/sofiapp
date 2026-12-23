import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { ISessionProfile } from '@sofiapp/shared/auth';
import { authApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';

export const ME_QUERY_KEY = ['me'] as const;

/** The signed-in user, fresh from the API (the store keeps the copy taken at login). */
export function useMe(): UseQueryResult<ISessionProfile> {
  const signedIn = useSessionStore((s) => s.status === 'signed-in');
  return useQuery({ queryKey: ME_QUERY_KEY, queryFn: () => authApi.me(), enabled: signedIn });
}
