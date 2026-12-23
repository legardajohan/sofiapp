// `@sofiapp/shared/campaigns` (MOB-16): reading and controlling campaigns, for web and mobile.
// Field names are legacy API data (rule 8): they stay as the API sends them. The wizard's types
// (segment preview, recent-messages audience, scheduling payloads) stay in the web: only it creates.
import type { Paginated } from '../inbox/inbox.types.js';

export const CAMPAIGN_STATES = [
  'borrador',
  'programada',
  'en_curso',
  'pausada',
  'completada',
  'cancelada',
  'fallida',
] as const;
export type CampaignState = (typeof CAMPAIGN_STATES)[number];

export const RECIPIENT_STATES = ['pendiente', 'enviado', 'entregado', 'fallido', 'omitido'] as const;
export type RecipientState = (typeof RECIPIENT_STATES)[number];

/** Meta's messaging tier of the number. Not billing: Meta's own daily limit. */
export type MessagingTier = 'TIER_50' | 'TIER_250' | 'TIER_1K' | 'TIER_10K' | 'TIER_100K' | 'TIER_UNLIMITED';
export type QualityRating = 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';

/** Filter by a custom contact attribute. */
export interface AttributeFilter {
  key: string;
  valores: string[];
}

/** Purchase intent the AI classifies (HU-IA-05). */
export type PurchaseIntent = 'frio' | 'tibio' | 'caliente';
export type SegmentCombination = 'y' | 'o';

/** The segment filters a campaign keeps. Old fields stay so old campaigns can be read. */
export interface SegmentFilters {
  atributos?: AttributeFilter[];
  rolContacto?: string[];
  semaforoLead?: string[];
  nivelInteres?: string[];
  intencionCompra?: PurchaseIntent[];
  estadoComercial?: string[];
  tagIds?: string[];
  etapas?: string[];
  combinacion?: SegmentCombination;
  excluirClienteIds?: string[];
}

export const CONTACT_PARAM_FIELDS = ['nombre', 'telefono'] as const;
export type ContactParamField = (typeof CONTACT_PARAM_FIELDS)[number];

/** Parameter `indice` (0 = `{{1}}`) filled with `campo` of each recipient (HU-MARK-05). */
export interface DynamicParam {
  indice: number;
  campo: ContactParamField;
}

/** Header image of a campaign (HU-MARK-03). `url` is relative to the API base. */
export interface CampaignImageDTO {
  url: string;
  mimeType: 'image/jpeg' | 'image/png';
  tamanoBytes: number;
}

export const AUDIENCE_RANGES = ['1d', '3d', '7d', 'custom'] as const;
export type AudienceRange = (typeof AUDIENCE_RANGES)[number];
export type AudienceType = 'segmento' | 'mensajes_recientes';

/** Where the audience came from (HU-MARK-07), kept for traceability. */
export interface CampaignAudienceDTO {
  tipo: AudienceType;
  rango: AudienceRange | null;
  desde: string | null;
  hasta: string | null;
  zonaHoraria: string | null;
}

export interface CampaignTotals {
  destinatarios: number;
  enviados: number;
  entregados: number;
  fallidos: number;
  omitidos: number;
}

export interface CampaignDTO {
  id: string;
  nombre: string;
  estado: CampaignState;
  filtros: SegmentFilters;
  templateId: string;
  parametros: string[];
  parametrosDinamicos: DynamicParam[];
  imagen: CampaignImageDTO | null;
  totales: CampaignTotals;
  /** Meta's pacing of the number. The mobile app never shows it (MOB-16 D9). */
  presupuesto: {
    tier: MessagingTier;
    calidad: QualityRating;
    limiteDiario: number;
    intervaloMs: number;
  } | null;
  programadaPara: string | null;
  iniciadaAt: string | null;
  finalizadaAt: string | null;
  /** HU-CONF-01: still `en_curso`, but waiting for the sending hours to open until this instant. */
  retenidaHasta: string | null;
  motivo: string | null;
  /** HU-MARK-07. Optional: older backend. */
  audiencia?: CampaignAudienceDTO;
  etiqueta?: { id: string; nombre: string; color: string } | null;
  createdAt: string;
}

export interface CampaignDetailDTO extends CampaignDTO {
  plantilla: { id: string; name: string; language: string; cuerpo: string | null } | null;
  desglose: Record<RecipientState, number>;
}

export type CampaignPage = Paginated<CampaignDTO>;

// ─── Metrics (HU-MARK-04) ───────────────────────────────────────────────────────

/** Fractions in [0, 1]; `null` when there is no base yet (nothing delivered). */
export interface CampaignRates {
  entrega: number | null;
  apertura: number | null;
  respuesta: number | null;
  conversion: number | null;
}

export interface CampaignMetrics {
  destinatarios: number;
  enviados: number;
  entregados: number;
  leidos: number;
  respondidos: number;
  convertidos: number;
  fallidos: number;
  tasas: CampaignRates;
}

export interface AttributionWindows {
  respuestaHoras: number;
  conversionDias: number;
}

/** What happened on one day (`YYYY-MM-DD` in the zone asked for). */
export interface DailyPoint {
  dia: string;
  enviados: number;
  respondidos: number;
  convertidos: number;
}

export interface CampaignMetricsDTO extends CampaignMetrics {
  campaignId: string;
  ventanas: AttributionWindows;
  /** From launch to the end of the conversion window. Empty if it has not started. */
  serie: DailyPoint[];
  calculadoAt: string;
}

/** `campaign:progress`: emitted to the tenant room once per batch by the broadcast worker. */
export interface CampaignProgressEvent {
  campaignId: string;
  estado: CampaignState;
  totales: CampaignTotals;
  retenidaHasta: string | null;
}
