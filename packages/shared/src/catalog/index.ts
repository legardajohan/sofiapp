// `@sofiapp/shared/catalog` (MOB-15): pipeline stages and tags management. Never billing (ADR 0027 D6).
export {
  DEFAULT_STAGE_COLOR,
  ENTRY_STAGE_KEY,
  STAGE_NAME_MAX,
  TAG_NAME_MAX,
} from './catalog.types.js';
export type {
  CreateStageBody,
  CreateTagBody,
  DeleteStageBlock,
  DeleteStageOptions,
  DeleteStageReason,
  ManagedStageDTO,
  ManagedTagDTO,
  ReorderStagesBody,
  StageDTO,
  TagDTO,
  UpdateStageBody,
  UpdateTagBody,
} from './catalog.types.js';
