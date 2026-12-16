// `@sofiapp/shared/leads` (MOB-14): lead and pipeline contracts. Never billing (ADR 0027 D6).
export { DELETE_REASONS, LEAD_STAGE_CHANGED } from './leads.types.js';
export type {
  CreateLeadPayload,
  DeleteReason,
  LeadCampaignDTO,
  LeadDTO,
  LeadListItemDTO,
  LeadListParams,
  LeadsFilters,
  LeadStageChangedEvent,
  PipelineColumnDTO,
  PipelineDTO,
  PipelineFilters,
  PipelineStageDTO,
  RefDTO,
  TrafficLightDTO,
  TrafficLightHistoryDTO,
} from './leads.types.js';
export { leadListQuerySchema, searchTextSchema } from './leads.schemas.js';
export type { LeadListQuery } from './leads.schemas.js';
