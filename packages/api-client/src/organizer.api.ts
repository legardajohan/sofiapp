import type {
  ActiveRemindersDTO,
  CloseReasonsDTO,
  ClosePendingBody,
  CustomCloseReasonDTO,
  OrganizerCountsDTO,
  OrganizerFilters,
  OrganizerItemDTO,
  OrganizerPage,
  OrganizerPreferenceDTO,
  OrganizerState,
  PendingActivityPage,
  PendingEventDTO,
  PostponePendingBody,
} from '@sofiapp/shared/organizer';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

/** Rows per page, as the web asks. */
export const ORGANIZER_PAGE_SIZE = 20;

export interface OrganizerApiOptions {
  /** IANA zone of the device: postponing sends a wall-clock day and time plus this zone. */
  timeZone?: () => string;
}

/** The Organizer of pending tasks (HU-PDF-02, MOB-13). The tenant never travels. */
export interface OrganizerApi {
  getPreference(): Promise<OrganizerPreferenceDTO>;
  setPreference(activo: boolean): Promise<OrganizerPreferenceDTO>;
  list(state: OrganizerState, filters: OrganizerFilters, page: number, limit?: number): Promise<OrganizerPage>;
  counts(filters: OrganizerFilters): Promise<OrganizerCountsDTO>;
  /** The user's fired reminders not handled yet: the in-app reminder and the web stack. */
  active(): Promise<ActiveRemindersDTO>;
  get(id: string): Promise<OrganizerItemDTO>;
  history(id: string): Promise<PendingEventDTO[]>;
  activity(
    filters: Pick<OrganizerFilters, 'clienteId' | 'responsableId'>,
    page: number,
    limit?: number,
  ): Promise<PendingActivityPage>;
  close(id: string, body: ClosePendingBody): Promise<OrganizerItemDTO>;
  postpone(id: string, body: PostponePendingBody): Promise<OrganizerItemDTO>;
  /** Back to open, with its schedule intact (HU-PDF-01 A1, `POST /pendientes/:id/reabrir`). */
  reopen(id: string): Promise<void>;
  listCloseReasons(): Promise<CloseReasonsDTO>;
  createCloseReason(nombre: string): Promise<CustomCloseReasonDTO>;
}

/** The filters as query params; absent ones do not travel. */
function filterParams(filters: OrganizerFilters): Record<string, string | undefined> {
  return {
    desde: filters.desde,
    hasta: filters.hasta,
    clienteId: filters.clienteId,
    responsableId: filters.responsableId,
  };
}

function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function createOrganizerApi(transport: HttpTransport, options: OrganizerApiOptions = {}): OrganizerApi {
  const timeZone = options.timeZone ?? deviceTimeZone;
  const pending = (id: string): string => `/organizador/pendientes/${encodeURIComponent(id)}`;

  return {
    getPreference: () => transport.request<OrganizerPreferenceDTO>({ method: 'GET', path: '/organizador/preferencias' }),
    setPreference: (activo) =>
      transport.request<OrganizerPreferenceDTO>({ method: 'PUT', path: '/organizador/preferencias', body: { activo } }),
    list: (state, filters, page, limit = ORGANIZER_PAGE_SIZE) =>
      transport.request<OrganizerPage>({
        method: 'GET',
        path: `/organizador/pendientes${toQueryString({ estado: state, ...filterParams(filters), page, limit })}`,
      }),
    counts: (filters) =>
      transport.request<OrganizerCountsDTO>({
        method: 'GET',
        path: `/organizador/conteos${toQueryString(filterParams(filters))}`,
      }),
    active: () => transport.request<ActiveRemindersDTO>({ method: 'GET', path: '/organizador/activos' }),
    get: (id) => transport.request<OrganizerItemDTO>({ method: 'GET', path: pending(id) }),
    history: (id) => transport.request<PendingEventDTO[]>({ method: 'GET', path: `${pending(id)}/historial` }),
    activity: (filters, page, limit = ORGANIZER_PAGE_SIZE) =>
      transport.request<PendingActivityPage>({
        method: 'GET',
        path: `/organizador/historial${toQueryString({
          clienteId: filters.clienteId,
          responsableId: filters.responsableId,
          page,
          limit,
        })}`,
      }),
    close: (id, body) => transport.request<OrganizerItemDTO>({ method: 'POST', path: `${pending(id)}/cerrar`, body }),
    postpone: (id, body) =>
      transport.request<OrganizerItemDTO>({
        method: 'POST',
        path: `${pending(id)}/posponer`,
        body: { ...body, tz: timeZone() },
      }),
    reopen: async (id) => {
      await transport.request<unknown>({ method: 'POST', path: `/pendientes/${encodeURIComponent(id)}/reabrir` });
    },
    listCloseReasons: () => transport.request<CloseReasonsDTO>({ method: 'GET', path: '/organizador/motivos-cierre' }),
    createCloseReason: (nombre) =>
      transport.request<CustomCloseReasonDTO>({ method: 'POST', path: '/organizador/motivos-cierre', body: { nombre } }),
  };
}
