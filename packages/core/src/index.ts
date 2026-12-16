// `@sofiapp/core` (MOB-03, ADR 0027 D2): pure client logic shared by web and mobile.
// No DOM, no React Native, no billing.
export {
  USER_ROLE_LABEL,
  COMPANY_ROLE_LABEL,
  COMPANY_ROLES,
  roleLabel,
  nameWithRole,
  hasCompanyRole,
  SENSITIVE_DATA_ROLES,
  REPORTS_ROLES,
  USER_MANAGEMENT_ROLES,
  SETTINGS_ROLES,
  canSeeSensitiveData,
  canSeeReports,
  canManageUsers,
  canConfigure,
  isAdministrator,
  isCoordinator,
  SENSITIVE_DATA_REASON,
  managesAdministrators,
  canGrantAdminPermission,
  creatableRoles,
} from './roles.js';
export { formatInteger, formatPercent, formatShortTime } from './format.js';
export { formatCurrency, formatNumber } from './currency.js';
export type { Currency } from './currency.js';
export { deviceTimeZone, toCivilDay, fromCivilDay, isOverdue, dayLabel, scheduleLabel } from './agenda.js';
export { groupByRole, describeAssignmentTarget, groupOptions, membersOf, groupForBackend } from './user-groups.js';
export type { IGroupableUser, UserSection, GroupOption, UserRoleFilter } from './user-groups.js';
export { compareVersions, isBelowMinimum } from './version.js';
export { formatFileSize, formatDuration, fileFormatLabel, hasFile, linkDomain } from './media.js';
export { COMMERCIAL_STATUS_LABEL } from './commercial-status.js';
export { classifyFile, validateFile } from './file-validation.js';
export type { FileLike, FileValidation } from './file-validation.js';
export { formatRelativeTime } from './relative-time.js';
export { validatePasswordChange, isPasswordChangeValid } from './password.js';
export type { PasswordChangeInput, PasswordChangeErrors } from './password.js';
export { ACTIVITY_HEARTBEAT_MS, ACTIVITY_IDLE_MS } from './activity.js';
export { formatOpeningTime, formatReopening } from './send-window-format.js';
export { HANDOFF_REASON_LABEL } from './handoff.js';
export {
  validateContactForm,
  hasContactFormErrors,
  isBlankAttribute,
  contactFormFromCard,
  buildContactPatch,
} from './contact-form.js';
export type {
  ContactAttributeInput,
  ContactFormValues,
  ContactFormErrors,
  ContactAttributeErrors,
  SuggestedContactField,
} from './contact-form.js';
export {
  EXTRACTED_FIELD_LABEL,
  EXTRACTED_FIELD_PHRASE,
  PHONE_SOURCE_LABEL,
  extractedValue,
  isConfirmable,
  confirmationNotice,
} from './contact-extraction.js';
export {
  ORGANIZER_STATE_LABEL,
  PENDING_EVENT_LABEL,
  pendingClientName,
  manageableFromOrganizer,
  localInstant,
  tomorrow,
  overdueSince,
  reminderMoment,
  remindersCountLabel,
} from './organizer.js';
// MOB-16: campaign follow-up and control.
export {
  AUDIENCE_RANGE_LABEL,
  CAMPAIGN_STATUS_LABEL,
  describeAudience,
  formatResolvedRange,
  MEASUREMENT_START,
  RECIPIENT_STATUS_LABEL,
  SCHEDULE_MIN_LEAD_MS,
  campaignActions,
  campaignProgress,
  DEFAULT_CONVERSION_DAYS,
  formatCount,
  formatRate,
  hasResults,
  isBeforeMeasurement,
  liveResults,
  percentage,
  type CampaignActions,
  type CampaignProgress,
} from './campaigns.js';
// MOB-17: tenant reports.
export {
  ACTIVITY_SERIES_COLORS,
  ADVISOR_SORT_LABEL,
  PERIOD_LABEL,
  REPORT_DEFAULT_PRESET,
  REPORT_PERIOD_PRESETS,
  ROLE_SECTIONS,
  activityPoints,
  advisorTotals,
  buildActivitySeries,
  civilDay,
  dailyAverage,
  defaultOrder,
  effectiveRange,
  formatDayLong,
  formatDayShort,
  formatActiveTime,
  formatHour,
  formatHourSlot,
  formatHoursMinutes,
  formatMonth,
  formatReportRange,
  peakShare,
  rangeForPreset,
  repeatedHandoffs,
  roleOf,
  rolesPresent,
  rowInFilter,
  rowsForRole,
  rowsWithFigures,
  sectionsByRole,
  sortAdvisorRows,
  topProductRows,
  type ActivitySeries,
  type AdvisorSortField,
  type ChartRole,
  type EffectiveRange,
  type PeriodPreset,
  type RoleSection,
  type SortOrder,
  type TopProductRow,
  type TopProductRowKind,
} from './reports.js';
export {
  DELETE_REASON_LABEL,
  activeLeadFilters,
  countActiveFilters,
  isInvertedRange,
  leadFormToPayload,
  moveCardBetweenColumns,
  validateLeadForm,
  type LeadFormErrors,
  type LeadFormValues,
  nextPageOf,
  stageHasMore,
  withLeadFirst,
  withoutLead,
} from './leads.js';
export {
  seatLabel,
  isSeatFull,
  isSeatMetric,
  SEAT_LIMIT_MESSAGE,
  seatLimitMessage,
  userSectionsByRole,
  rowActions,
  COORDINATOR_SCOPE_LABEL,
  coordinatorScopeFilter,
  retireNeeds,
  dependenciesSummary,
  flowsNotice,
} from './users.js';
export type { IManagedUserLike, ManagedUserSection, UserAction, CoordinatorScope } from './users.js';
export { MESSAGE_REPORT_REASON_LABEL, formatReportDate, reportAuthorLine } from './message-reports.js';
export { foldForSearch, matchesSearch } from './search.js';
export {
  TEMPLATE_CATEGORY_LABEL,
  templateDisplayName,
  isMetaSampleTemplate,
  templateLanguageLabel,
  splitTemplates,
  templateSegments,
} from './whatsapp-templates.js';
export type { TemplateSegment } from './whatsapp-templates.js';
// MOB-15: stages and tags management.
export {
  CATALOG_COLOR_PRESETS,
  ENTRY_STAGE_REASON,
  canDeleteStage,
  contrastRatio,
  moveDown,
  moveUp,
  orderLike,
  reassignTargets,
  sortByOrder,
  stagesForManagement,
  tagColors,
  tagContrast,
} from './catalog.js';
export type { ColorTheme, TagColors } from './catalog.js';
