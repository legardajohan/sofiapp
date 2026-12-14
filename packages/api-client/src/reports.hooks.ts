import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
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
import { isApiError } from './errors.js';
import type { ReportsApi } from './reports.api.js';
import { reportsKeys } from './reports.keys.js';

/** A report changes slowly: a minute is fresh enough when going back and forth between periods. */
export const REPORTS_STALE_MS = 60_000;

/** What each app may add: the web its dashboard auto-refresh, the mobile app an `enabled` gate. */
export interface ReportQueryOptions {
  enabled?: boolean;
  refetchInterval?: number | false;
  refetchIntervalInBackground?: boolean;
}

/** A 403 means «not for your role»: retrying only delays the message. */
function retryUnlessForbidden(failures: number, error: Error): boolean {
  return !(isApiError(error) && error.status === 403) && failures < 2;
}

export interface ReportsHooks {
  useAdvisorReport(params: AdvisorReportParams, options?: ReportQueryOptions): UseQueryResult<AdvisorReportDTO>;
  useAdvisorActivity(params: AdvisorActivityParams, options?: ReportQueryOptions): UseQueryResult<AdvisorActivityDTO>;
  useHandoffRate(params: HandoffRateParams, options?: ReportQueryOptions): UseQueryResult<HandoffRateDTO>;
  useTopProducts(params: TopProductsParams, options?: ReportQueryOptions): UseQueryResult<TopProductsDTO>;
  usePeakHours(params: PeakHoursParams, options?: ReportQueryOptions): UseQueryResult<PeakHoursDTO>;
}

/** Each report keeps the previous data while another period loads, so the screen does not blink. */
export function createReportsHooks(api: ReportsApi): ReportsHooks {
  const common = { placeholderData: keepPreviousData, staleTime: REPORTS_STALE_MS, retry: retryUnlessForbidden };
  return {
    useAdvisorReport: (params, options = {}) =>
      useQuery({ queryKey: reportsKeys.advisors(params), queryFn: () => api.byAdvisor(params), ...common, ...options }),
    useAdvisorActivity: (params, options = {}) =>
      useQuery({ queryKey: reportsKeys.activity(params), queryFn: () => api.advisorActivity(params), ...common, ...options }),
    useHandoffRate: (params, options = {}) =>
      useQuery({ queryKey: reportsKeys.handoff(params), queryFn: () => api.handoffRate(params), ...common, ...options }),
    useTopProducts: (params, options = {}) =>
      useQuery({ queryKey: reportsKeys.topProducts(params), queryFn: () => api.topProducts(params), ...common, ...options }),
    usePeakHours: (params, options = {}) =>
      useQuery({ queryKey: reportsKeys.peakHours(params), queryFn: () => api.peakHours(params), ...common, ...options }),
  };
}
