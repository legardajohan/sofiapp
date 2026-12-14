import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type {
  CampaignDetailDTO,
  CampaignDTO,
  CampaignMetricsDTO,
  CampaignPage,
  CampaignProgressEvent,
  CampaignState,
} from '@sofiapp/shared/campaigns';
import type { CampaignsApi, RescheduleChanges } from './campaigns.api.js';
import { campaignsKeys } from './campaigns.keys.js';
import { isApiError } from './errors.js';

/** Reads and replies arrive for hours after sending and emit no event: a live campaign is re-asked. */
export const CAMPAIGN_METRICS_REFRESH_MS = 30_000;

/** A 403 means «not for your role»: retrying only delays the message. */
function retryUnlessForbidden(failures: number, error: Error): boolean {
  return !(isApiError(error) && (error.status === 403 || error.status === 404)) && failures < 1;
}

function nextPage(last: { page: number; limit: number; total: number }): number | undefined {
  return last.page * last.limit < last.total ? last.page + 1 : undefined;
}

/** Writes the fields that changed into one cached campaign. */
function patchCampaign<T extends CampaignDTO>(campaign: T, changes: Partial<CampaignDTO>): T {
  return { ...campaign, ...changes };
}

/** Writes `changes` of campaign `id` into every cached endless list. */
function patchPages(qc: QueryClient, id: string, changes: Partial<CampaignDTO>): void {
  qc.setQueriesData<InfiniteData<CampaignPage>>({ queryKey: [...campaignsKeys.root, 'pages'] }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            data: page.data.map((c) => (c.id === id ? patchCampaign(c, changes) : c)),
          })),
        }
      : data,
  );
}

/**
 * A `campaign:progress` event (one per batch, to the tenant room). It is written into the cache
 * instead of refetching the detail: a big send emits one every few seconds. Lists are invalidated
 * (several keys per filter and page), as the web always did.
 */
export function applyCampaignProgress(qc: QueryClient, event: CampaignProgressEvent): void {
  const changes: Partial<CampaignDTO> = {
    estado: event.estado,
    totales: event.totales,
    retenidaHasta: event.retenidaHasta ?? null,
  };
  qc.setQueryData<CampaignDetailDTO>(campaignsKeys.detail(event.campaignId), (prev) =>
    prev ? patchCampaign(prev, changes) : prev,
  );
  patchPages(qc, event.campaignId, changes);
  void qc.invalidateQueries({ queryKey: campaignsKeys.root });
  void qc.invalidateQueries({ queryKey: campaignsKeys.recipients(event.campaignId) });
}

/** After an action (or its refusal): the campaign changed, or someone else changed it first. */
export function onCampaignChanged(qc: QueryClient, campaign?: CampaignDTO): void {
  if (campaign) {
    qc.setQueryData<CampaignDetailDTO>(campaignsKeys.detail(campaign.id), (prev) =>
      prev ? { ...prev, ...campaign } : prev,
    );
    patchPages(qc, campaign.id, campaign);
  }
  void qc.invalidateQueries({ queryKey: campaignsKeys.root });
  void qc.invalidateQueries({ queryKey: campaignsKeys.detailRoot });
}

export interface CampaignsHooks {
  /** The mobile app's endless list, optionally of one state. */
  useListPages(estado?: CampaignState, enabled?: boolean): UseInfiniteQueryResult<InfiniteData<CampaignPage>>;
  useDetail(id: string, enabled?: boolean): UseQueryResult<CampaignDetailDTO>;
  /** Only when the campaign has results; re-asked every 30 s while `live`. */
  useMetrics(id: string, options: { enabled: boolean; live: boolean }): UseQueryResult<CampaignMetricsDTO>;
  usePause(): UseMutationResult<CampaignDTO, Error, string>;
  useResume(): UseMutationResult<CampaignDTO, Error, string>;
  useCancel(): UseMutationResult<CampaignDTO, Error, string>;
  useReschedule(): UseMutationResult<CampaignDTO, Error, { id: string; changes: RescheduleChanges }>;
}

/**
 * Campaign hooks over a given API (MOB-16), built once per app. No toasts: each app decides how to
 * tell the user. A refused action still refreshes: a 409 means the campaign moved meanwhile.
 */
export function createCampaignsHooks(api: CampaignsApi): CampaignsHooks {
  function useTransition(action: (id: string) => Promise<CampaignDTO>): UseMutationResult<CampaignDTO, Error, string> {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: action,
      onSuccess: (campaign) => onCampaignChanged(qc, campaign),
      onError: () => onCampaignChanged(qc),
    });
  }

  return {
    useListPages(estado, enabled = true) {
      return useInfiniteQuery({
        queryKey: campaignsKeys.pages(estado),
        queryFn: ({ pageParam }) => api.list({ page: pageParam, estado }),
        initialPageParam: 1,
        getNextPageParam: nextPage,
        enabled,
        retry: retryUnlessForbidden,
      });
    },
    useDetail(id, enabled = true) {
      return useQuery({
        queryKey: campaignsKeys.detail(id),
        queryFn: () => api.get(id),
        enabled: enabled && Boolean(id),
        retry: retryUnlessForbidden,
      });
    },
    useMetrics(id, { enabled, live }) {
      return useQuery({
        queryKey: campaignsKeys.metrics(id),
        queryFn: () => api.metrics(id),
        enabled: enabled && Boolean(id),
        refetchInterval: live ? CAMPAIGN_METRICS_REFRESH_MS : false,
        retry: retryUnlessForbidden,
      });
    },
    usePause: () => useTransition((id) => api.pause(id)),
    useResume: () => useTransition((id) => api.resume(id)),
    useCancel: () => useTransition((id) => api.cancel(id)),
    useReschedule() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, changes }: { id: string; changes: RescheduleChanges }) => api.reschedule(id, changes),
        onSuccess: (campaign) => onCampaignChanged(qc, campaign),
        onError: (error) => {
          // An hour outside the sending hours changes nothing; anything else may have.
          if (!(isApiError(error) && (error.status === 422 || error.status === 400))) onCampaignChanged(qc);
        },
      });
    },
  };
}
