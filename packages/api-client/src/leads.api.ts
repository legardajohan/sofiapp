import type { Paginated } from '@sofiapp/shared/inbox';
import type {
  CreateLeadPayload,
  DeleteReason,
  LeadDTO,
  LeadListItemDTO,
  LeadListParams,
  PipelineDTO,
  PipelineFilters,
  TrafficLightDTO,
  TrafficLightHistoryDTO,
} from '@sofiapp/shared/leads';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

/** Page size of the mobile list and of "load more" in a stage. */
export const LEADS_PAGE_SIZE = 20;

export interface LeadsApi {
  /** Paged and filtered list (HU-CRM-03); `q` searches name or phone (MOB-14). */
  list(params: LeadListParams): Promise<Paginated<LeadListItemDTO>>;
  get(id: string): Promise<LeadDTO>;
  /** A lead is born from a conversation: `clienteId` is mandatory (HU-CRM-01). */
  create(body: CreateLeadPayload): Promise<LeadDTO>;
  /** `PATCH /leads/:id/stage`: strict body, audited, publishes `lead:stage-changed`. */
  moveStage(id: string, estado: string): Promise<LeadDTO>;
  /** `null` removes the classification (HU-CRM-04). */
  setTrafficLight(id: string, semaforo: string | null): Promise<LeadDTO>;
  trafficLightHistory(id: string, page?: number): Promise<Paginated<TrafficLightHistoryDTO>>;
  /** The reason travels in the query: a `DELETE` body gets lost on the way. */
  remove(id: string, motivo: DeleteReason): Promise<void>;
  /** The board: first page and real total of each active stage (HU-PIPE-01). */
  pipeline(filters: PipelineFilters): Promise<PipelineDTO>;
  listTrafficLights(): Promise<TrafficLightDTO[]>;
}

function leadPath(id: string, rest = ''): string {
  return `/leads/${encodeURIComponent(id)}${rest}`;
}

/** Leads and pipeline (MOB-14). The tenant always comes from the token (rule 2). */
export function createLeadsApi(transport: HttpTransport): LeadsApi {
  return {
    list: (params) =>
      transport.request<Paginated<LeadListItemDTO>>({
        method: 'GET',
        path: `/leads${toQueryString({
          page: params.page,
          limit: params.limit,
          q: params.q?.trim(),
          estado: params.estado,
          asesor: params.asesor,
          semaforo: params.semaforo,
          etiqueta: params.etiqueta,
          desde: params.desde,
          hasta: params.hasta,
        })}`,
      }),

    get: (id) => transport.request<LeadDTO>({ method: 'GET', path: leadPath(id) }),

    create: (body) => transport.request<LeadDTO>({ method: 'POST', path: '/leads', body }),

    moveStage: (id, estado) =>
      transport.request<LeadDTO>({ method: 'PATCH', path: leadPath(id, '/stage'), body: { estado } }),

    setTrafficLight: (id, semaforo) =>
      transport.request<LeadDTO>({ method: 'PATCH', path: leadPath(id, '/status'), body: { semaforo } }),

    trafficLightHistory: (id, page = 1) =>
      transport.request<Paginated<TrafficLightHistoryDTO>>({
        method: 'GET',
        path: leadPath(id, `/historial${toQueryString({ page })}`),
      }),

    remove: async (id, motivo) => {
      await transport.request<unknown>({ method: 'DELETE', path: leadPath(id, toQueryString({ motivo })) });
    },

    pipeline: (filters) =>
      transport.request<PipelineDTO>({
        method: 'GET',
        path: `/pipeline${toQueryString({
          asesor: filters.asesor,
          semaforo: filters.semaforo,
          desde: filters.desde,
          hasta: filters.hasta,
        })}`,
      }),

    listTrafficLights: () => transport.request<TrafficLightDTO[]>({ method: 'GET', path: '/semaforos' }),
  };
}
