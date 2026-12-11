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
