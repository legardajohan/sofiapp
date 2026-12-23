import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';
import type { IDeletionRequest } from '@sofiapp/shared/account';
import { accountApi } from '@/lib/api';

export const DELETION_REQUEST_QUERY_KEY = ['account', 'deletion-request'] as const;

/** The caller's pending deletion request, or null (MOB-05 criterion 7). */
export function useDeletionRequest(enabled: boolean): UseQueryResult<IDeletionRequest | null> {
  return useQuery({
    queryKey: DELETION_REQUEST_QUERY_KEY,
    queryFn: () => accountApi.getDeletionRequest(),
    enabled,
  });
}

export function useRequestDeletion(): UseMutationResult<IDeletionRequest, Error, void> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => accountApi.requestDeletion(),
    onSuccess: (request) => qc.setQueryData(DELETION_REQUEST_QUERY_KEY, request),
  });
}
