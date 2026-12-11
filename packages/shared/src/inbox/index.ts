// `@sofiapp/shared/inbox` (MOB-06): inbox and thread contracts shared by the API, the web and the
// mobile app. Never billing (ADR 0027 D6).
export { ESTADOS_COMERCIALES, TIPOS_MENSAJE, INBOX_EVENT_NAMES } from './inbox.types.js';
export type {
  FiltroBandeja,
  EstadoComercial,
  Direccion,
  Sender,
  MessageStatus,
  TipoMensaje,
  TagTrafficLight,
  TagDTO,
  HandoffReason,
  ConversationDTO,
  InboxFilters,
  EstadoMedia,
  MediaDTO,
  PreviewEnlaceDTO,
  OrigenMensaje,
  MessageDTO,
  Paginated,
  ThreadQuery,
  TenantUserDTO,
  RealtimeMessageEvent,
  RealtimeMessageUpdatedEvent,
  RealtimeConversationEvent,
  RealtimeAssignedEvent,
  RealtimeReassignedEvent,
  InboxEventMap,
  InboxEventName,
  InboxRealtimeEvent,
} from './inbox.types.js';
export { conversationListQuerySchema, threadQuerySchema } from './inbox.schemas.js';
export type { ConversationListQuery, ThreadQueryParams } from './inbox.schemas.js';
