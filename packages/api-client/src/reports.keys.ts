import type {
  AdvisorActivityParams,
  AdvisorReportParams,
  HandoffRateParams,
  PeakHoursParams,
  TopProductsParams,
} from '@sofiapp/shared/reports';

/**
 * Query keys of the tenant reports: the ones the web already used. Each root is the prefix its
 * «refresh» invalidates; active time hangs from the advisors root so it refreshes with that report.
 */
export const reportsKeys = {
  root: ['reports'] as const,
  advisorsRoot: ['reports', 'by-advisor'] as const,
  advisors: (params: AdvisorReportParams) => ['reports', 'by-advisor', params] as const,
  activity: (params: AdvisorActivityParams) => ['reports', 'by-advisor', 'activity', params] as const,
  handoffRoot: ['reports', 'handoff-rate'] as const,
  handoff: (params: HandoffRateParams) => ['reports', 'handoff-rate', params] as const,
  topProductsRoot: ['reports', 'top-products'] as const,
  topProducts: (params: TopProductsParams) => ['reports', 'top-products', params] as const,
  peakHoursRoot: ['reports', 'peak-hours'] as const,
  peakHours: (params: PeakHoursParams) => ['reports', 'peak-hours', params] as const,
};
