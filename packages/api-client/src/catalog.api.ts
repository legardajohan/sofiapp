import type {
  CreateStageBody,
  CreateTagBody,
  DeleteStageBlock,
  DeleteStageOptions,
  DeleteStageReason,
  ManagedStageDTO,
  TagDTO,
  UpdateStageBody,
  UpdateTagBody,
} from '@sofiapp/shared/catalog';
import { isApiError } from './errors.js';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

export interface CatalogApi {
  stages: {
    /** Every stage of the tenant, archived ones included. `withUsage` adds each one's lead count. */
    list(options?: { withUsage?: boolean }): Promise<ManagedStageDTO[]>;
    create(body: CreateStageBody): Promise<ManagedStageDTO>;
    update(id: string, body: UpdateStageBody): Promise<ManagedStageDTO>;
    /** `ids`: **every** stage of the tenant, in the wanted order. One request, never one per stage. */
    reorder(ids: string[]): Promise<ManagedStageDTO[]>;
    /** `204`, or `409` with the reason (see `deleteBlockFromError`). `moveTo` reassigns its leads (MOB-15 D1). */
    remove(id: string, options?: DeleteStageOptions): Promise<void>;
  };
  tags: {
    list(): Promise<TagDTO[]>;
    create(body: CreateTagBody): Promise<TagDTO>;
    update(id: string, body: UpdateTagBody): Promise<TagDTO>;
    /** Also removes it from every contact that had it. */
    remove(id: string): Promise<void>;
  };
}

function idPath(base: string, id: string): string {
  return `${base}/${encodeURIComponent(id)}`;
}

/** Pipeline stages and tags management (MOB-15). The tenant always comes from the token (rule 2). */
export function createCatalogApi(transport: HttpTransport): CatalogApi {
  return {
    stages: {
      list: (options = {}) =>
        transport.request<ManagedStageDTO[]>({
          method: 'GET',
          path: `/estados${toQueryString({ uso: options.withUsage ? 'true' : undefined })}`,
        }),
      create: (body) => transport.request<ManagedStageDTO>({ method: 'POST', path: '/estados', body }),
      update: (id, body) =>
        transport.request<ManagedStageDTO>({ method: 'PATCH', path: idPath('/estados', id), body }),
      reorder: (ids) =>
        transport.request<ManagedStageDTO[]>({ method: 'PATCH', path: '/estados/orden', body: { ids } }),
      remove: (id, options = {}) =>
        transport.request<void>({
          method: 'DELETE',
          path: `${idPath('/estados', id)}${toQueryString({ moveTo: options.moveTo })}`,
        }),
    },
    tags: {
      list: () => transport.request<TagDTO[]>({ method: 'GET', path: '/tags' }),
      create: (body) => transport.request<TagDTO>({ method: 'POST', path: '/tags', body }),
      update: (id, body) => transport.request<TagDTO>({ method: 'PATCH', path: idPath('/tags', id), body }),
      remove: (id) => transport.request<void>({ method: 'DELETE', path: idPath('/tags', id) }),
    },
  };
}

const DELETE_REASONS: readonly DeleteStageReason[] = ['en_uso', 'entrada'];

/**
 * The `409` the API answers when a stage cannot be deleted, read from its body (`motivo`, `enUso`).
 * The screens need more than the text: with `en_uso` they ask for a destination stage, with
 * `entrada` they only explain. Any other error: `null`.
 */
export function deleteBlockFromError(error: unknown): DeleteStageBlock | null {
  if (!isApiError(error) || error.status !== 409) return null;
  const data = error.data as { motivo?: unknown; enUso?: unknown } | null;
  const reason = DELETE_REASONS.find((r) => r === data?.motivo);
  if (!reason) return null;
  return { reason, inUse: typeof data?.enUso === 'number' ? data.enUso : 0 };
}
