import type { CompanyRole } from '../auth/roles.js';

// Inbox and thread contracts (MOB-06, ADR 0027 D2). Moved as they were from the web: the field names
// in Spanish are legacy API fields (rule 8) and are not renamed here. New names are in English.

export type FiltroBandeja = 'todos' | 'mios' | 'sin_asignar' | 'sofi';

export const ESTADOS_COMERCIALES = ['nuevo', 'en_gestion', 'pago_pendiente', 'pagado', 'perdido'] as const;
export type EstadoComercial = (typeof ESTADOS_COMERCIALES)[number];

export type Direccion = 'inbound' | 'outbound';
export type Sender = 'user' | 'bot' | 'agent';
export type MessageStatus = 'sent' | 'delivered' | 'read' | 'failed';

/**
 * Mirror of the backend `TipoMensaje` (HU-OMNI-06). Typed so that a new type forces each client to
 * decide how to render it. `enlace` is text with a URL: it carries `texto` plus `previewEnlace`.
 */
export const TIPOS_MENSAJE = [
  'texto',
  'enlace',
  'imagen',
  'video',
  'audio',
  'documento',
  'sticker',
  'plantilla',
  'otro',
] as const;
export type TipoMensaje = (typeof TIPOS_MENSAJE)[number];

/** Traffic-light slug of a tag (HU-IA-05). */
export type TagTrafficLight = 'azul' | 'rojo' | 'naranja' | 'verde';

export interface TagDTO {
  id: string;
  nombre: string;
  /** Hex `#RRGGBB` chosen by the administrator. Data, not a design token. */
  color: string;
  semaforo: TagTrafficLight | null;
  /** HU-MARK-07. `campana` = created by a campaign send. Optional: older backend. */
  origen?: 'manual' | 'campana';
  campaignId?: string | null;
}

/** Why Sofi handed the conversation to a person (HU-IA-03, HU-IA-07). */
export type HandoffReason = 'explicit_request' | 'keyword' | 'custom' | 'low_confidence' | 'intent_purchase';

export interface ConversationDTO {
  id: string;
  nombre: string | null;
  telefono: string;
  canalOrigen: string;
  ultimoMensajeAt: string | null;
  preview: string | null;
  noLeidos: number;
  /** Persisted field (HU-OMNI-01), kept for compatibility. */
  asesorId: string | null;
  /** Public alias of the HTTP contract (HU-OMNI-02): same value as `asesorId`. */
  asignadoA: string | null;
  asignadoANombre: string | null;
  asignadoARol: CompanyRole | null;
  iaHabilitada: boolean;
  ventana24hAbierta: boolean;
  estadoComercial: string;
  /** Tags already hydrated by the backend. */
  tags: TagDTO[];
  /** Lead this conversation became, or `null` (HU-CRM-01). */
  leadId: string | null;
  /** Sofi handed this conversation to a person (HU-IA-03); `null` otherwise. */
  handoff: {
    at: string;
    motivo: HandoffReason;
    /** The custom condition that fired it (HU-IA-07); `null` for the built-in ones. */
    condicion: { key: string; nombre: string } | null;
  } | null;
}

/** Combinable inbox filters, sent as query params of `GET /conversations`. */
export interface InboxFilters {
  filtro: FiltroBandeja;
  /** User id or `'sin_asignar'`; overrides `filtro` in the backend. */
  asignadoA?: string;
  estado?: EstadoComercial;
  /** Id of the tag to filter by. */
  etiqueta?: string;
  /** Free text: contact name or phone (MOB-14). */
  q?: string;
}

export type EstadoMedia = 'pendiente' | 'disponible' | 'fallida';

/**
 * File of a message (HU-OMNI-06). `urlArchivo` is signed by the backend, relative to `/api`, and
 * `null` until the state is `disponible`: the download from Meta is asynchronous.
 */
export interface MediaDTO {
  estado: EstadoMedia;
  mimeType: string;
  nombreArchivo: string | null;
  tamanoBytes: number | null;
  urlArchivo: string | null;
  /** Failure reason, already worded by the backend to show as is. */
  error: string | null;
  /** Audio/video only (HU-OMNI-07), measured on the server; `null` if it could not be measured. */
  duracionSegundos: number | null;
  /** Recorded voice note (WhatsApp or CRM) as opposed to an audio file. */
  esNotaDeVoz: boolean;
}

export interface PreviewEnlaceDTO {
  url: string;
  dominio: string;
}

/** Where a message came from when `sender` is not enough (HU-MARK-05). */
export type OrigenMensaje = 'campana';

export interface MessageDTO {
  id: string;
  direccion: Direccion;
  sender: Sender;
  tipo: TipoMensaje;
  /** Free text or the caption of an attachment. */
  texto: string | null;
  media: MediaDTO | null;
  previewEnlace: PreviewEnlaceDTO | null;
  /** @deprecated HU-OMNI-06: mirror of `media.urlArchivo`. Use `media`. */
  attachmentUrl: string | null;
  status: MessageStatus;
  /** `campana` if a bulk campaign sent it (HU-MARK-05); `null` otherwise. */
  origen: OrigenMensaje | null;
  /** `nombre: null` if the campaign no longer exists. */
  campana: { id: string; nombre: string | null } | null;
  /** HSM template it went out with, if any. */
  plantilla: { nombre: string } | null;
  createdAt: string;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}

/** Query of `GET /conversations/:id/messages`. `before` pages backwards from that message (MOB-06 D2). */
export interface ThreadQuery {
  limit?: number;
  before?: string;
}

/** Minimal company user for the "assigned to" filter (`GET /users`). */
export interface TenantUserDTO {
  id: string;
  nombre: string;
  rolEmpresa?: CompanyRole;
  activo: boolean;
  /** The tenant's principal user (listed first in its role group). */
  esPrincipal: boolean;
  coordinadorId: string | null;
}

// ─── Realtime events (Socket.IO gateway) ─────────────────────────────────────────────────────────

export interface RealtimeMessageEvent {
  tenantId: string;
  conversationId: string;
  message: MessageDTO;
  conversation: ConversationDTO;
}

/** The media of an existing message changed state (HU-OMNI-06). */
export interface RealtimeMessageUpdatedEvent {
  tenantId: string;
  conversationId: string;
  message: MessageDTO;
}

export interface RealtimeConversationEvent {
  tenantId: string;
  conversationId: string;
  conversation: ConversationDTO;
}

export interface RealtimeAssignedEvent {
  tenantId: string;
  conversationId: string;
  conversation: ConversationDTO;
  targetUserId: string | null;
  /** `id: null` is Sofi: the automatic handoff has no person behind it (HU-IA-03). */
  actor: { id: string | null; nombre: string | null };
}

/** A deactivated user's conversations were reassigned or unassigned (AUTH-03). */
export interface RealtimeReassignedEvent {
  tenantId: string;
  conversationIds: string[];
  asesorId: string | null;
}

/** Inbox events by name, as the gateway emits them. */
export interface InboxEventMap {
  'message:new': RealtimeMessageEvent;
  'message:updated': RealtimeMessageUpdatedEvent;
  'conversation:updated': RealtimeConversationEvent;
  'conversation:assigned': RealtimeAssignedEvent;
  'conversations:reassigned': RealtimeReassignedEvent;
}

export type InboxEventName = keyof InboxEventMap;

export const INBOX_EVENT_NAMES: readonly InboxEventName[] = [
  'message:new',
  'message:updated',
  'conversation:updated',
  'conversation:assigned',
  'conversations:reassigned',
];

/** An inbox event with its name, as `applyInboxEvent` receives it. */
export type InboxRealtimeEvent = {
  [K in InboxEventName]: { type: K; payload: InboxEventMap[K] };
}[InboxEventName];

// ─── Sends and conversation actions (MOB-07) ─────────────────────────────────────────────────────

/** Voice note limits of the tenant (`GET /conversations/config/audio`). */
export interface AudioConfigDTO {
  maxDuracionSegundos: number;
  maxBytes: number;
}

/** Header format of a WhatsApp template; only `NINGUNA`, `TEXT` and `IMAGE` can be sent today. */
export type TemplateHeaderFormat = 'NINGUNA' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';

/** Meta's template category: promotion, transactional service or one-time code. */
export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';

/** What a client needs to send an approved template (`GET /templates?status=APPROVED`). */
export interface ApprovedTemplateDTO {
  id: string;
  name: string;
  language: string;
  /** Optional for clients reading an older backend; the API has sent it since HT-WA-04 (MOB-20). */
  category?: TemplateCategory;
  /** Meta's sample value of each `{{n}}`, in order; empty when the template declared none. */
  ejemplos?: string[];
  /** Body with `{{1}}`, `{{2}}`… placeholders; `null` if Meta did not return it. */
  cuerpo: string | null;
  /** How many `{{n}}` the body has: one value each, in order. */
  parametrosBody: number;
  cabecera: TemplateHeaderFormat;
  /** Default header image, relative to the API (`/templates/…`). */
  imagen: { url: string } | null;
  obsoleta: boolean;
}

/** Template list page. */
export interface TemplatePage {
  data: ApprovedTemplateDTO[];
  total: number;
  page: number;
  limit: number;
}

/** A stage of the tenant's pipeline catalog (`GET /estados`). `key` is what `Lead.estado` stores. */
export interface StageDTO {
  id: string;
  key: string;
  label: string;
  /** `#RRGGBB` chosen by the company: data, not a design token. */
  color: string;
  orden: number;
  activo: boolean;
}

/** The part of a lead the conversation actions need. */
export interface LeadSummaryDTO {
  id: string;
  nombre: string;
  telefono: string;
  /** `key` of a stage of the catalog. */
  estado: string;
}

export interface CreateLeadBody {
  clienteId: string;
  nombre: string;
  telefono: string;
}

export type MessageReportReasonDTO = 'offensive' | 'incorrect';
export type MessageReportStatusDTO = 'open' | 'reviewed';

/** A report of an AI message, as the administrator reviews it (MOB-07). */
export interface MessageReportDTO {
  id: string;
  messageId: string;
  /** Conversation (`Cliente`) the message belongs to, to open it from the list. */
  clienteId: string;
  contactName: string | null;
  /** Text of the reported message; `null` if it no longer exists. */
  messageText: string | null;
  reason: MessageReportReasonDTO;
  comment: string | null;
  status: MessageReportStatusDTO;
  reportedBy: { id: string; nombre: string | null };
  reviewedBy: { id: string; nombre: string | null } | null;
  reviewedAt: string | null;
  createdAt: string;
}

/**
 * `GET /api/conversations/unread-count` (MOB-08): conversations assigned to the token's user with
 * unread messages. Drives the badge of the mobile app icon.
 */
export interface UnreadCountDTO {
  assignedUnread: number;
}

// ─── Conversation overview (HU-IA-04, HU-IA-05; shared since MOB-11) ─────────────

/** Scale the model uses to classify purchase intent (HU-IA-05). Legacy values. */
export type AiInterestLevel = 'frio' | 'tibio' | 'caliente';

/** AI summary of the conversation (HU-OMNI-03). */
export interface SummaryDTO {
  texto: string;
  generadoAt: string;
  desactualizado: boolean;
}

/** Latest purchase-intent classification of the conversation (HU-IA-05). */
export interface AiTrafficLightDTO {
  slug: TagTrafficLight;
  /** `[0, 1]`. Never rendered as a percentage: it does not tell the advisor what to do. */
  confianza: number;
  /** One-sentence justification; what the strip shows next to the chip. */
  motivo: string;
  nivelInteres: AiInterestLevel;
  objecion: string | null;
  at: string;
  /** `null` = the AI only suggested it. */
  aplicado: TagTrafficLight | null;
  /** The tenant's tag, hydrated; `null` if the admin deleted it. */
  tag: TagDTO | null;
  /** There is an unapplied suggestion and its tag still exists. Decided by the server. */
  pendiente: boolean;
}

/**
 * What the requesting user may do, resolved on the server (HU-IA-04). The UI hides what the
 * backend decides.
 */
export interface ConversationPermissionsDTO {
  verResumen: boolean;
  generarResumen: boolean;
  verSensibles: boolean;
}

/** `GET /api/conversations/:id/overview`: header, tags, summary and permissions. Not the thread. */
export interface ConversationOverviewDTO {
  conversation: ConversationDTO;
  /** `null` if never generated **or** not visible (see `permisos.verResumen`). */
  resumen: SummaryDTO | null;
  /** `null` if the AI never classified this conversation. */
  semaforoIA: AiTrafficLightDTO | null;
  permisos: ConversationPermissionsDTO;
}
