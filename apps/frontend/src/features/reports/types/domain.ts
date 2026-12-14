// MOB-17: the report contracts live in `@sofiapp/shared/reports` (shared with the mobile app); the
// web keeps its names.
export type {
  ActivityPeriodDTO as ActivityPeriodRow,
  AdvisorActivityDTO as AdvisorActivity,
  AdvisorReportDTO as AdvisorReport,
  AdvisorRowDTO as AdvisorRow,
  AdvisorTotalsDTO as AdvisorReportTotales,
  Granularity as Granularidad,
  HandoffRateDTO as HandoffRate,
  HandoffReasonRowDTO as HandoffMotivoRow,
  MessageVolumeDTO as MessageVolume,
  PeakHoursDTO as PeakHours,
  RowRole as RolDeFila,
  TopProductRowDTO as TopProductRow,
  TopProductsDTO as TopProducts,
} from '@sofiapp/shared/reports';
