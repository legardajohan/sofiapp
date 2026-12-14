import { reportsApi } from './inbox-client.js';
import type {
  AdvisorActivity,
  AdvisorActivityParams,
  AdvisorReport,
  AdvisorReportParams,
  HandoffRate,
  HandoffRateParams,
  PeakHours,
  PeakHoursParams,
  TopProducts,
  TopProductsParams,
} from '../features/reports/types/index.js';

// MOB-17: the requests go through `reportsApi` (`@sofiapp/api-client`, shared with the mobile app).

export const getAdvisorReport = (params: AdvisorReportParams): Promise<AdvisorReport> => reportsApi.byAdvisor(params);

export const getHandoffRate = (params: HandoffRateParams): Promise<HandoffRate> => reportsApi.handoffRate(params);

export const getTopProducts = (params: TopProductsParams): Promise<TopProducts> => reportsApi.topProducts(params);

export const getPeakHours = (params: PeakHoursParams): Promise<PeakHours> => reportsApi.peakHours(params);

export const getAdvisorActivity = (params: AdvisorActivityParams): Promise<AdvisorActivity> =>
  reportsApi.advisorActivity(params);
