import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { MessageReportDTO, MessageReportStatusDTO, Paginated } from '@sofiapp/shared/inbox';
import { isApiError } from './errors.js';
import type { MessageReportsApi } from './message-reports.api.js';
import { messageReportsKeys } from './message-reports.keys.js';

/** A 403 means «not for your role»: retrying only delays the message. */
function retryUnlessForbidden(failures: number, error: Error): boolean {
  return !(isApiError(error) && (error.status === 403 || error.status === 404)) && failures < 1;
}

export interface MessageReportsHooks {
  /** The web's paged list. */
  useList(status: MessageReportStatusDTO, page: number): UseQueryResult<Paginated<MessageReportDTO>>;
  /** The mobile app's endless list. */
  useListPages(
    status: MessageReportStatusDTO,
    enabled?: boolean,
  ): UseInfiniteQueryResult<InfiniteData<Paginated<MessageReportDTO>>>;
  /** Refreshes both tabs on success; each app says it its own way. */
  useReview(): UseMutationResult<MessageReportDTO, Error, string>;
}

export function createMessageReportsHooks(api: MessageReportsApi): MessageReportsHooks {
  return {
    useList: (status, page) =>
      useQuery({
        queryKey: messageReportsKeys.list(status, page),
        queryFn: () => api.list(status, page),
        placeholderData: keepPreviousData,
      }),
    useListPages: (status, enabled = true) =>
      useInfiniteQuery({
        queryKey: messageReportsKeys.pages(status),
        queryFn: ({ pageParam }) => api.list(status, pageParam),
        initialPageParam: 1,
        getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
        enabled,
        retry: retryUnlessForbidden,
      }),
    useReview: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: (id: string) => api.review(id),
        onSuccess: () => void qc.invalidateQueries({ queryKey: messageReportsKeys.root }),
      });
    },
  };
}
