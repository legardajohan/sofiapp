// Contact card, catalogs, AI extraction and notes (MOB-12). Shared by the web and the mobile app.
// Type names are English (rule 8); the backend's legacy Spanish fields are kept as they are.
import type { MessageDTO, Paginated, SummaryDTO, TagDTO } from '../inbox/inbox.types.js';

/** A custom attribute of the contact. `oculto` marks the ones that arrived masked. */
export interface ContactAttributeDTO {
  key: string;
  label: string;
  valor: string;
  sensible: boolean;
  oculto: boolean;
}

/** The contact card. Sensitive values arrive in clear or masked: the backend decides, never the UI. */
export interface ContactCardDTO {
  id: string;
  nombre: string | null;
  telefono: string;
  canalOrigen: string;
  estadoComercial: string;
  /** Keys of the tenant's catalogs (`ContactOptionDTO.key`), not closed unions. */
  nivelInteres: string | null;
  objecionPrincipal: string | null;
  rolContacto: string | null;
  tags: TagDTO[];
  asesorId: string | null;
  ultimoMensajeAt: string | null;
  createdAt: string;
  /** Lead this contact was converted into, or `null` (HU-CRM-01). */
  leadId: string | null;
  /** In clear or masked (`d••••@dominio.com`) depending on the role. */
  correo: string | null;
  /** In clear or masked (`••••1234`). */
  documento: string | null;
  atributos: ContactAttributeDTO[];
  /** Whether the user sees sensitive data in clear. A masked and a real value are both strings. */
  puedeVerSensibles: boolean;
  /** Opted out of campaigns (HU-MARK-01). Optional: older backend. */
  marketingOptOut?: boolean;
  /** Blocked or inactive: out of every campaign (HU-MARK-07). Optional: older backend. */
  bloqueado?: boolean;
}

/** `conversacion` = the contact typed it in a message; `whatsapp` = the number they write from. */
export type PhoneSource = 'conversacion' | 'whatsapp';

/** The four fields the AI extracts (HU-IA-06), in display order. */
export const EXTRACTED_FIELDS = ['nombreCompleto', 'correo', 'telefono', 'interes'] as const;
export type ExtractedField = (typeof EXTRACTED_FIELDS)[number];

/**
 * Contact data extracted by the AI. `nombreCompleto`, `correo` and `interes` are `null` when the
 * conversation does not mention them; `telefono` always has a value (falls back to the WhatsApp number).
 */
export interface ExtractedDataDTO {
  nombreCompleto: string | null;
  correo: string | null;
  telefono: string;
  telefonoOrigen: PhoneSource;
  /** What the contact asks for, in their words. NOT the interest level. */
  interes: string | null;
  /** Fields already applied to the card. A field with a value that is not here is only suggested. */
  confirmados: ExtractedField[];
  extraidoAt: string;
}

/** Response of confirming: what went into the card and what was left as it was (HU-IA-06). */
export interface ConfirmExtractionResultDTO {
  contacto: ContactCardDTO;
  datosExtraidos: ExtractedDataDTO;
  aplicados: ExtractedField[];
  omitidos: ExtractedField[];
}

/** `GET /clientes/:id/history`: the card, the summary status and the paginated messages. */
export interface ContactHistoryDTO {
  contacto: ContactCardDTO;
  resumen: SummaryDTO | null;
  datosExtraidos: ExtractedDataDTO | null;
  mensajes: Paginated<MessageDTO>;
}

/** Query of `GET /clientes/:id/history`. */
export interface ContactHistoryQuery {
  page?: number;
  limit?: number;
}

/** What is saved for an attribute: the catalog field (`key`) and its value. */
export interface ContactAttributePatch {
  key: string;
  valor: string;
}

/**
 * Patch of the card. `undefined` = untouched; `null` = cleared. The same semantics the backend
 * applies, so a form sends only what changed.
 */
export interface ContactPatchBody {
  nombre?: string | null;
  /** Digits only with the country code, no `+` or separators. */
  telefono?: string | null;
  correo?: string | null;
  documento?: string | null;
  nivelInteres?: string | null;
  objecionPrincipal?: string | null;
  rolContacto?: string | null;
  atributos?: ContactAttributePatch[];
  marketingOptOut?: boolean;
  bloqueado?: boolean;
}

// ─── Interest / objection / role catalogs (HU-CRM-02) ────────────────────────────

export const CONTACT_OPTION_TYPES = ['interes', 'objecion', 'rol'] as const;
export type ContactOptionType = (typeof CONTACT_OPTION_TYPES)[number];

export interface ContactOptionDTO {
  id: string;
  tipo: ContactOptionType;
  /** What is stored in the contact. Does not change when the option is renamed. */
  key: string;
  label: string;
  /** `#RRGGBB` chosen by the company. Always painted through the tag palette, never raw. */
  color: string;
  orden: number;
  /** `false` = archived: out of the picker, but still resolves its label on older cards. */
  activo: boolean;
  esDefecto: boolean;
}

export type ContactOptionsByType = Record<ContactOptionType, ContactOptionDTO[]>;

// ─── Custom fields per company (HU-FLOW-05) ──────────────────────────────────────

export const CONTACT_FIELD_TYPES = ['texto', 'numero', 'fecha', 'booleano'] as const;
export type ContactFieldType = (typeof CONTACT_FIELD_TYPES)[number];

/** A field of the company's catalog, shared by the contact card and the flows' `captura` node. */
export interface ContactFieldDTO {
  id: string;
  key: string;
  label: string;
  tipoDato: ContactFieldType;
  sensible: boolean;
  orden: number;
  /** `false` = archived: not offered, but contacts that have it keep it. */
  activo: boolean;
}

// ─── Notes and pending items (HU-CRM-02, HU-PDF-01, HU-PDF-02) ───────────────────

/** «Remind me N minutes before» (HU-PDF-02 A1). `0` = at the time of the pending item. */
export const REMINDER_LEAD_MINUTES = [0, 5, 10] as const;
export type ReminderLeadMinutes = (typeof REMINDER_LEAD_MINUTES)[number];

/** Lifecycle of a pending item: closed = done and archived in the history. */
export type PendingStatus = 'abierto' | 'cerrado';

export interface NoteDTO {
  id: string;
  texto: string;
  autor: { id: string; nombre: string | null };
  /** The note is also a pending item of the pipeline (HU-PDF-01). */
  pendiente: boolean;
  /** Civil day `YYYY-MM-DD`; `null` if the note is not pending. */
  programadoDia: string | null;
  /** `HH:mm`, or `null` for all day. */
  programadoHora: string | null;
  estadoPendiente: PendingStatus | null;
  cerradoAt: string | null;
  avisoAntesMin?: ReminderLeadMinutes;
  createdAt: string;
  updatedAt: string;
}

/** Creating a note. Without a day, the backend schedules a pending note for today. */
export interface NewNoteBody {
  texto: string;
  pendiente: boolean;
  programadoDia?: string;
  programadoHora?: string;
  avisoAntesMin?: ReminderLeadMinutes;
}

/** What can change in an existing note. At least one field. */
export interface NoteChangesBody {
  texto?: string;
  pendiente?: boolean;
  programadoDia?: string;
  /** `null` removes the time: the pending item becomes all day. */
  programadoHora?: string | null;
  avisoAntesMin?: ReminderLeadMinutes;
}
