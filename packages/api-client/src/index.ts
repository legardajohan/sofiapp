// `@sofiapp/api-client` (MOB-03, ADR 0027 D2-D3): API functions over an injectable transport.
// No DOM, no React Native, no billing. The inbox hooks (MOB-06) need `react` and
// `@tanstack/react-query` as peers.
export type {
  HttpTransport,
  HttpRequest,
  HttpMethod,
  FetchLike,
  FetchInit,
  ResponseLike,
  AbortSignalLike,
  BaseTransportOptions,
  MultipartBody,
  UploadLike,
} from './transport.js';
export { DEFAULT_TIMEOUT_MS, isMultipartBody } from './transport.js';
export { createXhrUpload } from './xhr-upload.js';
export type { XhrLike } from './xhr-upload.js';
export { createCookieCsrfTransport } from './cookie-csrf.transport.js';
export type { CookieCsrfTransportOptions } from './cookie-csrf.transport.js';
export { createBearerTransport } from './bearer.transport.js';
export type { BearerTransport, BearerTransportOptions, TokenStore } from './bearer.transport.js';
export type { AccessEvent, AccessEventListener } from './access-events.js';
export { isApiError, apiErrorMessage, createApiError } from './errors.js';
export type { ApiError } from './errors.js';
export { createAuthApi } from './auth.api.js';
export type { AuthApi } from './auth.api.js';
export { createAccountApi } from './account.api.js';
export type { AccountApi } from './account.api.js';
export { createDevicesApi } from './devices.api.js';
export type { DevicesApi } from './devices.api.js';
export { createAppConfigApi } from './app-config.api.js';
export type { AppConfigApi } from './app-config.api.js';
export { createInboxApi, toQueryString, CONVERSATIONS_PAGE_SIZE, MESSAGES_PAGE_SIZE } from './inbox.api.js';
export type { InboxApi } from './inbox.api.js';
export { inboxKeys } from './inbox.keys.js';
export {
  createInboxHooks,
  conversationsQueryOptions,
  messagesQueryOptions,
  threadMessages,
  loadedConversations,
} from './inbox.hooks.js';
export type { InboxHooks, ConversationsData, TenantUsersResult } from './inbox.hooks.js';
export { applyInboxEvent, replaceMessage, appendMessage } from './inbox.realtime.js';
export type { ThreadData } from './inbox.realtime.js';
export { resolveMediaUrl } from './media-url.js';
export { createNotificationsApi, NOTIFICATIONS_PAGE_SIZE } from './notifications.api.js';
export type { NotificationsApi } from './notifications.api.js';
export { notificationsKeys } from './notifications.keys.js';
export { createNotificationsHooks, invalidateNotifications, loadedNotifications } from './notifications.hooks.js';
export type { NotificationsHooks, NotificationsData } from './notifications.hooks.js';
export { createActivityApi } from './activity.api.js';
export type { ActivityApi } from './activity.api.js';
export { createConversationActionsApi, UPLOAD_TIMEOUT_MS } from './conversation-actions.api.js';
export type { ConversationActionsApi, UploadFile, SendOptions, TemplateSendResult } from './conversation-actions.api.js';
export {
  createConversationActionsHooks,
  onMessageSent,
  patchCachedConversation,
  restoreSnapshot,
  withAiEnabled,
} from './conversation-actions.hooks.js';
export type {
  ConversationActionsHooks,
  AssignVariables,
  SetTagsVariables,
  StageVariables,
  CreateLeadVariables,
  ReportVariables,
  SetAiEnabledVariables,
  ConversationSnapshot,
} from './conversation-actions.hooks.js';
export { createSendWindowApi, reopeningFromError } from './sending-hours.api.js';
export type { SendWindowApi } from './sending-hours.api.js';
export { sendWindowKeys } from './sending-hours.keys.js';
export { createSendWindowHooks, sendWindowClosed } from './sending-hours.hooks.js';
export type { SendWindowHooks, SendWindowClosed } from './sending-hours.hooks.js';
export { createContactsApi, AI_REQUEST_TIMEOUT_MS, NOTES_PAGE_SIZE } from './contacts.api.js';
export type { ContactsApi, ContactsApiOptions } from './contacts.api.js';
export { contactKeys } from './contacts.keys.js';
export { createContactsHooks, isForbidden, onContactSaved, onNotesChanged } from './contacts.hooks.js';
export type { ContactsHooks, UpdateNoteVariables } from './contacts.hooks.js';
export { createOrganizerApi, ORGANIZER_PAGE_SIZE } from './organizer.api.js';
export type { OrganizerApi, OrganizerApiOptions } from './organizer.api.js';
export { organizerKeys } from './organizer.keys.js';
export {
  createOrganizerHooks,
  isAlreadyHandled,
  onPendingChanged,
  ACTIVE_REMINDERS_REFRESH_MS,
} from './organizer.hooks.js';
export type { OrganizerHooks, PendingAction } from './organizer.hooks.js';
// MOB-16: campaigns, follow-up and control.
export {
  CAMPAIGNS_PAGE_SIZE,
  createCampaignsApi,
  scheduleOpeningFromError,
} from './campaigns.api.js';
export type { CampaignListParams, CampaignsApi, CampaignsApiOptions, RescheduleChanges } from './campaigns.api.js';
export { campaignsKeys } from './campaigns.keys.js';
export {
  applyCampaignProgress,
  CAMPAIGN_METRICS_REFRESH_MS,
  createCampaignsHooks,
  onCampaignChanged,
} from './campaigns.hooks.js';
export type { CampaignsHooks } from './campaigns.hooks.js';
// MOB-17: tenant reports.
export { createReportsApi } from './reports.api.js';
export type { ReportsApi, ReportsApiOptions } from './reports.api.js';
export { reportsKeys } from './reports.keys.js';
export { createReportsHooks, REPORTS_STALE_MS } from './reports.hooks.js';
export type { ReportQueryOptions, ReportsHooks } from './reports.hooks.js';
// MOB-14: leads and pipeline.
export { createLeadsApi, LEADS_PAGE_SIZE } from './leads.api.js';
export type { LeadsApi } from './leads.api.js';
export { leadsKeys } from './leads.keys.js';
export { applyLeadEvent, createLeadsHooks, invalidateLeads, refreshPipeline } from './leads.hooks.js';
export type { LeadsHooks, MoveStageVariables } from './leads.hooks.js';
// MOB-18: users management and account deletion requests.
export { createUsersApi, userDependenciesFromError } from './users.api.js';
export type { UsersApi } from './users.api.js';
export { usersKeys } from './users.keys.js';
export { createUsersHooks, onUsersChanged } from './users.hooks.js';
export type {
  RemoveUserVariables,
  ResetPasswordVariables,
  SetUserStateVariables,
  UpdateUserVariables,
  UsersHooks,
} from './users.hooks.js';
// MOB-19: reports of Sofi's answers.
export { createMessageReportsApi, MESSAGE_REPORTS_PAGE_SIZE } from './message-reports.api.js';
export type { MessageReportsApi } from './message-reports.api.js';
export { messageReportsKeys } from './message-reports.keys.js';
export { createMessageReportsHooks } from './message-reports.hooks.js';
export type { MessageReportsHooks } from './message-reports.hooks.js';
// MOB-15: pipeline stages and tags management.
export { createCatalogApi, deleteBlockFromError } from './catalog.api.js';
export type { CatalogApi } from './catalog.api.js';
export { catalogKeys } from './catalog.keys.js';
export { createCatalogHooks, invalidateCatalog, reorderStagesOptions } from './catalog.hooks.js';
export type {
  CatalogHooks,
  DeleteStageVariables,
  ReorderSnapshot,
  UpdateStageVariables,
  UpdateTagVariables,
} from './catalog.hooks.js';
