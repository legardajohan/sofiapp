import type {
  CampaignDetailDTO,
  CampaignDTO,
  CampaignMetricsDTO,
  CampaignPage,
  CampaignState,
} from '@sofiapp/shared/campaigns';
import type { UploadFile } from './conversation-actions.api.js';
import { isApiError } from './errors.js';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

// MOB-16: reading and controlling campaigns (HU-MARK-01..04, HU-MARK-07). Creating, scheduling and
// launching stay in the web's own `api.ts`: only it has the wizard.

export const CAMPAIGNS_PAGE_SIZE = 20;

/** An image upload takes longer than JSON: the general timeout would cut a 5 MB photo halfway. */
const RESCHEDULE_TIMEOUT_MS = 60_000;

export interface CampaignListParams {
  page: number;
  limit?: number;
  estado?: CampaignState;
}

/** Changes to a scheduled campaign. What is missing does not change. */
export interface RescheduleChanges {
  /** ISO-8601 instant. */
  programadaPara?: string;
  /** A new header image (web only). */
  imagen?: UploadFile;
  /** Back to the template's default image (web only). Exclusive with `imagen`. */
  quitarImagen?: boolean;
}

export interface CampaignsApi {
  list(params: CampaignListParams): Promise<CampaignPage>;
  get(id: string): Promise<CampaignDetailDTO>;
  /** Daily series cut by the device's days (`zona`), not UTC's. */
  metrics(id: string): Promise<CampaignMetricsDTO>;
  pause(id: string): Promise<CampaignDTO>;
  resume(id: string): Promise<CampaignDTO>;
  cancel(id: string): Promise<CampaignDTO>;
  /** Multipart, as the image is a file; the API rejects an hour outside the sending hours (422). */
  reschedule(id: string, changes: RescheduleChanges): Promise<CampaignDTO>;
}

export interface CampaignsApiOptions {
  /** IANA zone of the device. Default: the runtime's. */
  timeZone?: () => string;
}

function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function createCampaignsApi(transport: HttpTransport, options: CampaignsApiOptions = {}): CampaignsApi {
  const timeZone = options.timeZone ?? deviceTimeZone;
  const campaign = (id: string, suffix = ''): string => `/campaigns/${encodeURIComponent(id)}${suffix}`;
  // The three transitions share a shape: `POST` without a body, the route says the target state.
  const transition = (id: string, action: 'pause' | 'resume' | 'cancel'): Promise<CampaignDTO> =>
    transport.request<CampaignDTO>({ method: 'POST', path: campaign(id, `/${action}`) });

  return {
    list: ({ page, limit = CAMPAIGNS_PAGE_SIZE, estado }) =>
      transport.request<CampaignPage>({ method: 'GET', path: `/campaigns${toQueryString({ page, limit, estado })}` }),
    get: (id) => transport.request<CampaignDetailDTO>({ method: 'GET', path: campaign(id) }),
    metrics: (id) =>
      transport.request<CampaignMetricsDTO>({
        method: 'GET',
        path: `${campaign(id, '/metrics')}${toQueryString({ zona: timeZone() })}`,
      }),
    pause: (id) => transition(id, 'pause'),
    resume: (id) => transition(id, 'resume'),
    cancel: (id) => transition(id, 'cancel'),
    reschedule: (id, { programadaPara, imagen, quitarImagen }) => {
      const form = new FormData();
      if (programadaPara) form.append('programadaPara', programadaPara);
      if (imagen) form.append('imagen', imagen);
      if (quitarImagen) form.append('quitarImagen', 'true');
      return transport.request<CampaignDTO>({
        method: 'PATCH',
        path: campaign(id, '/schedule'),
        body: form,
        timeoutMs: RESCHEDULE_TIMEOUT_MS,
      });
    },
  };
}

/** HTTP status of an hour outside the campaign sending hours (`assertProgramacionEnFranja`). */
const OUTSIDE_SENDING_HOURS_STATUS = 422;

/**
 * If `error` is the 422 of a time outside the sending hours, the next opening (`null` when there is
 * none in the horizon). Any other error: `undefined`.
 */
export function scheduleOpeningFromError(error: unknown): string | null | undefined {
  if (!isApiError(error) || error.status !== OUTSIDE_SENDING_HOURS_STATUS) return undefined;
  if (typeof error.data !== 'object' || error.data === null || !('siguienteApertura' in error.data)) {
    return undefined;
  }
  const value = (error.data as { siguienteApertura?: unknown }).siguienteApertura;
  return typeof value === 'string' ? value : null;
}
