
// MOB-06: the inbox and thread contracts live in `@sofiapp/shared/inbox` (the mobile app uses the
// same ones). Re-exported here so the web keeps importing them from the feature.
export { TIPOS_MENSAJE } from '@sofiapp/shared/inbox';
export type {
  FiltroBandeja,
  EstadoComercial,
  Direccion,
  Sender,
  MessageStatus,
  TipoMensaje,
  ConversationDTO,
  EstadoMedia,
  MediaDTO,
  PreviewEnlaceDTO,
  OrigenMensaje,
  MessageDTO,
  Paginated,
  RealtimeMessageEvent,
  RealtimeMessageUpdatedEvent,
  RealtimeConversationEvent,
  RealtimeAssignedEvent,
  RealtimeReassignedEvent,
} from '@sofiapp/shared/inbox';
/** Combinable inbox filters, mirrored in the `/inbox` query params. Legacy alias of `InboxFilters`. */
export type { InboxFilters as InboxFiltros } from '@sofiapp/shared/inbox';

/** Límite de grabación del tenant (HU-OMNI-07): el navegador corta al llegar a él. */
export interface ConfigAudioDTO {
  maxDuracionSegundos: number;
  maxBytes: number;
}

// ─── Ficha del contacto + resumen (HU-OMNI-03) ──────────────────────────────────

/** Legacy alias of `SummaryDTO` (MOB-11: shared with the mobile app). */
export type { SummaryDTO as ResumenDTO } from '@sofiapp/shared/inbox';

// MOB-12: the contact card contracts live in `@sofiapp/shared/contacts`; legacy names kept for the web.
export type {
  ContactCardDTO,
  ContactAttributeDTO as AtributoDTO,
  PhoneSource as TelefonoOrigen,
  ExtractedField as CampoExtraido,
  ExtractedDataDTO as DatosExtraidosDTO,
  ConfirmExtractionResultDTO as ConfirmarExtraccionDTO,
  ContactHistoryDTO,
} from '@sofiapp/shared/contacts';
export { EXTRACTED_FIELDS as CAMPOS_EXTRAIDOS } from '@sofiapp/shared/contacts';

// MOB-11: the overview contracts live in `@sofiapp/shared/inbox`; legacy names kept for the web.
export type {
  ConversationPermissionsDTO as PermisosConversacionDTO,
  AiInterestLevel as NivelInteresIA,
  AiTrafficLightDTO as SemaforoIADTO,
  ConversationOverviewDTO,
} from '@sofiapp/shared/inbox';


