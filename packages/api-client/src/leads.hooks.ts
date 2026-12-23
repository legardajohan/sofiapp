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
import type { Paginated } from '@sofiapp/shared/inbox';
import type {
  CreateLeadPayload,
  DeleteReason,
  LeadDTO,
  LeadListItemDTO,
  LeadsFilters,
  LeadStageChangedEvent,
  PipelineColumnDTO,
  PipelineDTO,
  PipelineFilters,
  TrafficLightDTO,
  TrafficLightHistoryDTO,
} from '@sofiapp/shared/leads';
import { activeLeadFilters, moveCardBetweenColumns, nextPageOf, withLeadFirst, withoutLead } from '@sofiapp/core';
import { isApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';
import { LEADS_PAGE_SIZE, type LeadsApi } from './leads.api.js';
import { leadsKeys } from './leads.keys.js';

/** Catalogs (traffic lights) change rarely. */
const CATALOG_STALE_MS = 5 * 60 * 1000;

/**
 * A stage's first page comes from the board: without this it would be re-asked to `/leads` the
 * moment the stage mounts. Freshness comes from invalidating `['pipeline']` (moves, realtime,
 * reconnection, pull to refresh), which reaches every stage.
 */
const STAGE_STALE_MS = 60 * 1000;

type LeadPages = InfiniteData<Paginated<LeadListItemDTO>, number>;

/** A 404 (a lead of another company, or deleted) or a 403 will not change by retrying. */
function retryUnlessFinal(failures: number, error: Error): boolean {
  return !(isApiError(error) && (error.status === 403 || error.status === 404)) && failures < 1;
}

/** Everything a lead change may have made stale, in both apps. */
/** Pull to refresh on the board: the board and every stage already opened. */
export function refreshPipeline(qc: QueryClient): Promise<void> {
  return qc.invalidateQueries({ queryKey: leadsKeys.pipelineRoot });
}

export function invalidateLeads(qc: QueryClient, leadId?: string): void {
  void qc.invalidateQueries({ queryKey: leadsKeys.root });
  void qc.invalidateQueries({ queryKey: leadsKeys.pipelineRoot });
  void qc.invalidateQueries({ queryKey: inboxKeys.conversationsRoot });
  if (leadId) {
    void qc.invalidateQueries({ queryKey: leadsKeys.detail(leadId) });
    void qc.invalidateQueries({ queryKey: leadsKeys.historyRoot(leadId) });
  }
}

/**
 * `lead:stage-changed` (to the tenant room): someone moved a lead. The detail takes the lead the
 * event carries; lists and the board are re-asked. The same in the web and the mobile app.
 */
export function applyLeadEvent(qc: QueryClient, event?: LeadStageChangedEvent): void {
  if (event?.lead) qc.setQueryData<LeadDTO>(leadsKeys.detail(event.leadId), event.lead);
  void qc.invalidateQueries({ queryKey: leadsKeys.root });
  void qc.invalidateQueries({ queryKey: leadsKeys.pipelineRoot });
}

export interface MoveStageVariables {
  lead: LeadListItemDTO;
  estado: string;
}

interface MoveSnapshot {
  board: PipelineDTO | undefined;
  from: LeadPages | undefined;
  to: LeadPages | undefined;
}

export interface LeadsHooks {
  /** The mobile app's endless list. */
  useLeadPages(filters: LeadsFilters, enabled?: boolean): UseInfiniteQueryResult<LeadPages>;
  useLead(id: string | null): UseQueryResult<LeadDTO>;
  useTrafficLightHistory(id: string): UseInfiniteQueryResult<InfiniteData<Paginated<TrafficLightHistoryDTO>, number>>;
  useTrafficLights(enabled?: boolean): UseQueryResult<TrafficLightDTO[]>;
  usePipeline(filters: PipelineFilters, enabled?: boolean): UseQueryResult<PipelineDTO>;
  /**
   * One stage of the board with "load more" (MOB-14 D5). Its first page is the board's column, so
   * opening a stage costs no request; the next ones come from `GET /leads?estado=`.
   */
  useStageLeads(
    column: PipelineColumnDTO | undefined,
    filters: PipelineFilters,
    seed: { limit: number; updatedAt: number },
  ): UseInfiniteQueryResult<LeadPages>;
  useCreateLead(): UseMutationResult<LeadDTO, Error, CreateLeadPayload>;
  /** Stage change from the detail: not optimistic, the sheet waits for the answer. */
  useSetStage(): UseMutationResult<LeadDTO, Error, { id: string; estado: string }>;
  useSetTrafficLight(): UseMutationResult<LeadDTO, Error, { id: string; semaforo: string | null }>;
  useDeleteLead(): UseMutationResult<void, Error, { id: string; motivo: DeleteReason }>;
  /**
   * «Mover a…» on the board: optimistic over the board and both stages; it goes back if the API
   * says no (MOB-14 D10).
   */
  useMoveStage(filters: PipelineFilters): UseMutationResult<LeadDTO, Error, MoveStageVariables, MoveSnapshot>;
}

/** Lead and pipeline hooks over a given API (MOB-14), built once per app. No toasts. */
export function createLeadsHooks(api: LeadsApi): LeadsHooks {
  return {
    useLeadPages(filters, enabled = true) {
      const active = activeLeadFilters(filters);
      return useInfiniteQuery({
        queryKey: leadsKeys.pages(active),
        queryFn: ({ pageParam }) => api.list({ ...active, page: pageParam, limit: LEADS_PAGE_SIZE }),
        initialPageParam: 1,
        getNextPageParam: nextPageOf,
        enabled,
        retry: retryUnlessFinal,
      });
    },

    useLead(id) {
      return useQuery({
        queryKey: leadsKeys.detail(id ?? ''),
        queryFn: () => api.get(id ?? ''),
        enabled: Boolean(id),
        retry: retryUnlessFinal,
      });
    },

    useTrafficLightHistory(id) {
      return useInfiniteQuery({
        queryKey: leadsKeys.historyPages(id),
        queryFn: ({ pageParam }) => api.trafficLightHistory(id, pageParam),
        initialPageParam: 1,
        getNextPageParam: nextPageOf,
        enabled: Boolean(id),
        retry: retryUnlessFinal,
      });
    },

    useTrafficLights(enabled = true) {
      return useQuery({
        queryKey: leadsKeys.trafficLights,
        queryFn: () => api.listTrafficLights(),
        staleTime: CATALOG_STALE_MS,
        enabled,
      });
    },

    usePipeline(filters, enabled = true) {
      const active = activeLeadFilters(filters);
      return useQuery({
        queryKey: leadsKeys.pipeline(active),
        queryFn: () => api.pipeline(active),
        enabled,
        retry: retryUnlessFinal,
      });
    },

    useStageLeads(column, filters, seed) {
      const active = activeLeadFilters(filters);
      const estado = column?.etapa.key ?? '';
      return useInfiniteQuery({
        queryKey: leadsKeys.stage(estado, active),
        queryFn: ({ pageParam }) => api.list({ ...active, estado, page: pageParam, limit: seed.limit }),
        initialPageParam: 1,
        getNextPageParam: nextPageOf,
        initialData: column
          ? {
              pages: [{ data: column.leads, page: 1, limit: seed.limit, total: column.total }],
              pageParams: [1],
            }
          : undefined,
        initialDataUpdatedAt: seed.updatedAt,
        staleTime: STAGE_STALE_MS,
        enabled: Boolean(column),
        retry: retryUnlessFinal,
      });
    },

    useCreateLead() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: (body: CreateLeadPayload) => api.create(body),
        onSuccess: (lead) => {
          qc.setQueryData(leadsKeys.detail(lead.id), lead);
          invalidateLeads(qc);
        },
      });
    },

    useSetStage() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, estado }: { id: string; estado: string }) => api.moveStage(id, estado),
        onSuccess: (lead) => {
          qc.setQueryData(leadsKeys.detail(lead.id), lead);
          invalidateLeads(qc);
        },
      });
    },

    useSetTrafficLight() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, semaforo }: { id: string; semaforo: string | null }) => api.setTrafficLight(id, semaforo),
        onSuccess: (lead) => {
          qc.setQueryData(leadsKeys.detail(lead.id), lead);
          invalidateLeads(qc, lead.id);
        },
      });
    },

    useDeleteLead() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, motivo }: { id: string; motivo: DeleteReason }) => api.remove(id, motivo),
        onSuccess: (_data, { id }) => {
          qc.removeQueries({ queryKey: leadsKeys.detail(id) });
          invalidateLeads(qc);
        },
      });
    },

    useMoveStage(filters) {
      const qc = useQueryClient();
      const active = activeLeadFilters(filters);
      return useMutation<LeadDTO, Error, MoveStageVariables, MoveSnapshot>({
        mutationFn: ({ lead, estado }) => api.moveStage(lead.id, estado),
        onMutate: async ({ lead, estado }) => {
          // Without cancelling, a refetch in flight lands after the patch and the card jumps back.
          await qc.cancelQueries({ queryKey: leadsKeys.pipelineRoot });
          const boardKey = leadsKeys.pipeline(active);
          const fromKey = leadsKeys.stage(lead.estado, active);
          const toKey = leadsKeys.stage(estado, active);
          const snapshot: MoveSnapshot = {
            board: qc.getQueryData<PipelineDTO>(boardKey),
            from: qc.getQueryData<LeadPages>(fromKey),
            to: qc.getQueryData<LeadPages>(toKey),
          };
          if (snapshot.board) qc.setQueryData(boardKey, moveCardBetweenColumns(snapshot.board, lead.id, estado, lead));
          if (snapshot.from) qc.setQueryData<LeadPages>(fromKey, { ...snapshot.from, pages: withoutLead(snapshot.from.pages, lead.id) });
          if (snapshot.to) {
            qc.setQueryData<LeadPages>(toKey, { ...snapshot.to, pages: withLeadFirst(snapshot.to.pages, { ...lead, estado }) });
          }
          return snapshot;
        },
        onError: (_error, { lead, estado }, snapshot) => {
          if (!snapshot) return;
          if (snapshot.board) qc.setQueryData(leadsKeys.pipeline(active), snapshot.board);
          if (snapshot.from) qc.setQueryData(leadsKeys.stage(lead.estado, active), snapshot.from);
          if (snapshot.to) qc.setQueryData(leadsKeys.stage(estado, active), snapshot.to);
        },
        onSuccess: (lead) => qc.setQueryData(leadsKeys.detail(lead.id), lead),
        onSettled: (_data, _error, { lead }) => invalidateLeads(qc, lead.id),
      });
    },
  };
}
