import type {
  AdvisorActivityDTO,
  AdvisorActivityParams,
  AdvisorReportDTO,
  AdvisorReportParams,
  HandoffRateDTO,
  HandoffRateParams,
  PeakHoursDTO,
  PeakHoursParams,
  TopProductsDTO,
  TopProductsParams,
} from '@sofiapp/shared/reports';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

/**
 * Tenant reports (HU-REP-01…06), shared by the web and the mobile app (MOB-17). Routes without
 * `/api`; never a `tenantId`: the backend takes it from the token (rule 2).
 */
export interface ReportsApi {
  byAdvisor(params: AdvisorReportParams): Promise<AdvisorReportDTO>;
  advisorActivity(params: AdvisorActivityParams): Promise<AdvisorActivityDTO>;
  handoffRate(params: HandoffRateParams): Promise<HandoffRateDTO>;
  topProducts(params: TopProductsParams): Promise<TopProductsDTO>;
  peakHours(params: PeakHoursParams): Promise<PeakHoursDTO>;
}

export interface ReportsApiOptions {
  /**
   * The zone that cuts hours and days in peak hours and active time: the viewer's (the browser's on
   * the web, the phone's on mobile). `undefined` = the backend default (UTC).
   */
  timeZone?: () => string | undefined;
}

export function createReportsApi(transport: HttpTransport, options: ReportsApiOptions = {}): ReportsApi {
  const zone = (tz: string | undefined): string | undefined => tz ?? options.timeZone?.();
  const get = <T>(path: string, query: Record<string, string | number | undefined>): Promise<T> =>
    transport.request<T>({ method: 'GET', path: `/reports/${path}${toQueryString(query)}` });

  return {
    byAdvisor: (p) => get('by-advisor', { desde: p.desde, hasta: p.hasta, grupo: p.grupo }),
    advisorActivity: (p) =>
      get('advisor-activity', {
        desde: p.desde,
        hasta: p.hasta,
        granularidad: p.granularidad,
        asesorId: p.asesorId,
        grupo: p.grupo,
        tz: zone(p.tz),
      }),
    handoffRate: (p) => get('handoff-rate', { desde: p.desde, hasta: p.hasta }),
    topProducts: (p) => get('top-products', { desde: p.desde, hasta: p.hasta, top: p.top }),
    peakHours: (p) => get('peak-hours', { desde: p.desde, hasta: p.hasta, tz: zone(p.tz) }),
  };
}
