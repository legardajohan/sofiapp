import type { RecipientState } from '../campaigns/campaigns.types.js';
import type { StageDTO, SummaryDTO, TagDTO } from '../inbox/inbox.types.js';

// Lead and pipeline contracts (MOB-14), shared by the API, the web and the mobile app. Legacy field
// names in Spanish (`estado`, `semaforo`, `etiquetas`, `campanas`, `columnas`, `etapa`) are kept as
// the API sends them (rule 8); everything defined here is named in English.

/** A reference the backend already resolved: cards show names, never ids. */
export interface RefDTO {
  id: string;
  nombre: string | null;
}

/**
 * A commercial traffic light of the tenant's catalog (`GET /semaforos`, HU-CRM-04). `key` is what
 * `Lead.semaforo` stores.
 */
export interface TrafficLightDTO {
  id: string;
  key: string;
  label: string;
  /** `#RRGGBB` chosen by the company: data, not a design token. */
  color: string;
  orden: number;
  activo: boolean;
  esDefecto: boolean;
}

/** A pipeline stage as `GET /pipeline` sends it: the catalog stage plus its flags (HU-PIPE-01). */
export interface PipelineStageDTO extends StageDTO {
  esDefecto: boolean;
  /** Terminal stage («Perdido», «Declinado»): descriptive, it does not block moves. */
  esSalida: boolean;
  esConversion: boolean;
}

/** A campaign as the lead's contact received it (HU-MARK-07). */
export interface LeadCampaignDTO {
  id: string;
  nombre: string;
  estado: RecipientState;
  enviadoAt: string | null;
  etiqueta: { id: string; nombre: string; color: string } | null;
}

/** The lead detail (`GET /leads/:id`). */
export interface LeadDTO {
  id: string;
  nombre: string;
  telefono: string;
  correo: string | null;
  /** `key` of a stage of the tenant's catalog. */
  estado: string;
  /** Resolved traffic light; `null` = not classified. */
  semaforo: TrafficLightDTO | null;
  contacto: { id: string; nombre: string | null; telefono: string };
  responsable: RefDTO | null;
  origen: {
    conversacionId: string;
    convertidoPor: RefDTO | null;
    convertidoAt: string;
  };
  /** Contact tags, campaign ones included (HU-MARK-07). Optional: older backend. */
  etiquetas?: TagDTO[];
  /** Campaigns the contact received, newest first. */
  campanas?: LeadCampaignDTO[];
  createdAt: string;
}

/** A row of the list and a card of the pipeline (`GET /leads`, `GET /pipeline`). */
export interface LeadListItemDTO {
  id: string;
  nombre: string;
  telefono: string;
  correo: string | null;
  estado: string;
  responsable: RefDTO | null;
  /** Opens the conversation in the inbox. */
  conversacionId: string;
  semaforo: TrafficLightDTO | null;
  resumen: SummaryDTO | null;
  etiquetas?: TagDTO[];
  ultimoMensajeAt: string | null;
  createdAt: string;
}

/** `POST /leads`: a lead is always born from a conversation (HU-CRM-01). */
export interface CreateLeadPayload {
  nombre: string;
  telefono: string;
  correo?: string;
  clienteId: string;
}

/** Closed and mandatory: deleting is final and the audit needs the reason. */
export const DELETE_REASONS = ['duplicado', 'spam', 'prueba', 'sin_respuesta', 'no_interesado'] as const;
export type DeleteReason = (typeof DELETE_REASONS)[number];

/** The list filters, without paging. All optional and combinable. */
export interface LeadsFilters {
  /** Free text: name or phone (MOB-14 D3). */
  q?: string;
  /** `key` of a stage of the tenant's catalog. */
  estado?: string;
  /** A userId matched against `responsableId`. */
  asesor?: string;
  /** `key` of a traffic light of the tenant's catalog. */
  semaforo?: string;
  /** `tagId` of the contact. */
  etiqueta?: string;
  /** `YYYY-MM-DD`. */
  desde?: string;
  hasta?: string;
}

/** What `GET /leads` receives: the filters plus the page. */
export interface LeadListParams extends LeadsFilters {
  page: number;
  limit?: number;
}

/** The board filters: the list ones minus `q`, `estado` and `etiqueta`, which `/pipeline` rejects. */
export type PipelineFilters = Omit<LeadsFilters, 'q' | 'estado' | 'etiqueta'>;

/** One column of the board: the stage, its real total and its first page (HU-PIPE-01). */
export interface PipelineColumnDTO {
  etapa: PipelineStageDTO;
  /** Leads in the stage with the filters applied. Not `leads.length`. */
  total: number;
  leads: LeadListItemDTO[];
}

export interface PipelineDTO {
  columnas: PipelineColumnDTO[];
  /** Cap per column the backend applied. */
  limit: number;
}

/** One entry of the traffic light history (HU-CRM-04). */
export interface TrafficLightHistoryDTO {
  id: string;
  /** Previous `key`; `null` = not classified. */
  de: string | null;
  a: string | null;
  actor: RefDTO | null;
  at: string;
}

/** Realtime event published when a lead changes stage (`lead:stage-changed`). */
export const LEAD_STAGE_CHANGED = 'lead:stage-changed' as const;

export interface LeadStageChangedEvent {
  leadId: string;
  de: string;
  a: string;
  lead: LeadDTO;
}
