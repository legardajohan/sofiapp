import {
  useMutation,
  useQuery,
  useQueryClient,
  type MutationOptions,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type {
  CreateStageBody,
  CreateTagBody,
  ManagedStageDTO,
  TagDTO,
  UpdateStageBody,
  UpdateTagBody,
} from '@sofiapp/shared/catalog';
import { orderLike } from '@sofiapp/core';
import type { CatalogApi } from './catalog.api.js';
import { catalogKeys } from './catalog.keys.js';
import { leadsKeys } from './leads.keys.js';

/**
 * Everything a stage or tag change may have left stale (MOB-15 D2): the catalogs, the board (one
 * column per stage, with its name and color), the leads lists and details (their stage badge and
 * tags). The same in the web and the mobile app.
 */
export function invalidateCatalog(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: catalogKeys.stagesRoot });
  void qc.invalidateQueries({ queryKey: catalogKeys.tags });
  void qc.invalidateQueries({ queryKey: leadsKeys.pipelineRoot });
  void qc.invalidateQueries({ queryKey: leadsKeys.root });
  void qc.invalidateQueries({ queryKey: leadsKeys.detailRoot });
}

export interface UpdateStageVariables {
  id: string;
  body: UpdateStageBody;
}

export interface DeleteStageVariables {
  id: string;
  /** Where its leads go (MOB-15 D1). Without it, a stage with leads answers `409 en_uso`. */
  moveTo?: string;
}

export interface UpdateTagVariables {
  id: string;
  body: UpdateTagBody;
}

export interface ReorderSnapshot {
  previous: ManagedStageDTO[] | undefined;
}

/**
 * The optimistic reorder (MOB-15 D4), as plain mutation options so it can be tested without React:
 * the list takes the new order at once and goes back to the previous one if the API refuses.
 */
export function reorderStagesOptions(
  api: CatalogApi,
  qc: QueryClient,
): MutationOptions<ManagedStageDTO[], Error, string[], ReorderSnapshot> {
  return {
    mutationFn: (ids: string[]) => api.stages.reorder(ids),
    onMutate: async (ids) => {
      // Without cancelling, a refetch in flight lands after the patch with the old order.
      await qc.cancelQueries({ queryKey: catalogKeys.stagesWithUsage });
      const previous = qc.getQueryData<ManagedStageDTO[]>(catalogKeys.stagesWithUsage);
      if (previous) qc.setQueryData(catalogKeys.stagesWithUsage, orderLike(previous, ids));
      return { previous };
    },
    onError: (_error, _ids, snapshot) => {
      if (snapshot?.previous) qc.setQueryData(catalogKeys.stagesWithUsage, snapshot.previous);
    },
    onSettled: () => invalidateCatalog(qc),
  };
}

export interface CatalogHooks {
  /** Every stage with its lead count, archived ones included. */
  useStagesWithUsage(enabled?: boolean): UseQueryResult<ManagedStageDTO[]>;
  useCreateStage(): UseMutationResult<ManagedStageDTO, Error, CreateStageBody>;
  useUpdateStage(): UseMutationResult<ManagedStageDTO, Error, UpdateStageVariables>;
  /**
   * Saves the whole funnel order, **optimistic**: the row stays where it was put and only goes back
   * if the API refuses.
   */
  useReorderStages(): UseMutationResult<ManagedStageDTO[], Error, string[], ReorderSnapshot>;
  useDeleteStage(): UseMutationResult<void, Error, DeleteStageVariables>;
  useTags(enabled?: boolean): UseQueryResult<TagDTO[]>;
  useCreateTag(): UseMutationResult<TagDTO, Error, CreateTagBody>;
  useUpdateTag(): UseMutationResult<TagDTO, Error, UpdateTagVariables>;
  useDeleteTag(): UseMutationResult<void, Error, string>;
}

/** Stages and tags hooks over a given API (MOB-15), built once per app. No toasts: each app adds its own. */
export function createCatalogHooks(api: CatalogApi): CatalogHooks {
  return {
    useStagesWithUsage(enabled = true) {
      return useQuery({
        queryKey: catalogKeys.stagesWithUsage,
        queryFn: () => api.stages.list({ withUsage: true }),
        enabled,
      });
    },

    useCreateStage() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: (body: CreateStageBody) => api.stages.create(body),
        onSuccess: () => invalidateCatalog(qc),
      });
    },

    useUpdateStage() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, body }: UpdateStageVariables) => api.stages.update(id, body),
        onSuccess: () => invalidateCatalog(qc),
      });
    },

    useReorderStages() {
      return useMutation(reorderStagesOptions(api, useQueryClient()));
    },

    useDeleteStage() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, moveTo }: DeleteStageVariables) => api.stages.remove(id, { moveTo }),
        onSuccess: () => invalidateCatalog(qc),
      });
    },

    useTags(enabled = true) {
      return useQuery({ queryKey: catalogKeys.tags, queryFn: () => api.tags.list(), enabled });
    },

    useCreateTag() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: (body: CreateTagBody) => api.tags.create(body),
        onSuccess: () => invalidateCatalog(qc),
      });
    },

    useUpdateTag() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, body }: UpdateTagVariables) => api.tags.update(id, body),
        onSuccess: () => invalidateCatalog(qc),
      });
    },

    useDeleteTag() {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: (id: string) => api.tags.remove(id),
        onSuccess: () => invalidateCatalog(qc),
      });
    },
  };
}
