// MOB-16: what the web and the mobile app both read lives in `@sofiapp/shared/campaigns`; it is
// re-exported here with the web's names. The wizard's own types stay below.
export { AUDIENCE_RANGES as RANGOS_AUDIENCIA, CAMPAIGN_STATES as ESTADOS_CAMPANA, CONTACT_PARAM_FIELDS as CAMPOS_CONTACTO, RECIPIENT_STATES as ESTADOS_DESTINATARIO } from '@sofiapp/shared/campaigns';
export type {
  AttributeFilter as FiltroAtributo,
  AttributionWindows as VentanasAtribucion,
  AudienceRange as RangoAudiencia,
  AudienceType as TipoAudiencia,
  CampaignAudienceDTO as AudienciaCampanaDTO,
  CampaignDetailDTO as CampaignDetalleDTO,
  CampaignDTO,
  CampaignImageDTO as ImagenCampanaDTO,
  CampaignMetrics as MetricasCampana,
  CampaignMetricsDTO,
  CampaignRates as TasasMetricas,
  CampaignState as EstadoCampana,
  CampaignTotals as TotalesCampana,
  ContactParamField as CampoContacto,
  DailyPoint as PuntoSerie,
  DynamicParam as ParametroDinamico,
  MessagingTier,
  PurchaseIntent as IntencionCompra,
  QualityRating,
  RecipientState as EstadoDestinatario,
  SegmentCombination as CombinacionSegmento,
  SegmentFilters as SegmentoFiltros,
} from '@sofiapp/shared/campaigns';
import type {
  AudienceRange as RangoAudiencia,
  CampaignMetrics as MetricasCampana,
  CampaignState as EstadoCampana,
  DailyPoint as PuntoSerie,
  AttributionWindows as VentanasAtribucion,
  DynamicParam as ParametroDinamico,
  MessagingTier,
  QualityRating,
  RecipientState as EstadoDestinatario,
  SegmentFilters as SegmentoFiltros,
} from '@sofiapp/shared/campaigns';

/** Tope de exclusiones a mano que acepta el backend. */
export const MAX_EXCLUSIONES = 1000;

/** De dónde sale el total: `coinciden = validos + bajas + bloqueados + excluidosAMano + duplicados`. */
export interface ResumenSegmentoDTO {
  coinciden: number;
  bajas: number;
  /** HU-MARK-07. Opcional: backend anterior. */
  bloqueados?: number;
  excluidosAMano: number;
  duplicados: number;
  validos: number;
}

export interface SegmentFacetasDTO {
  etapas: Array<{ key: string; contactos: number }>;
  etiquetas: Array<{ tagId: string; contactos: number }>;
}

export interface AudienciaContactoDTO extends ContactoResumenDTO {
  excluido: boolean;
}

export interface PresupuestoDTO {
  tier: MessagingTier;
  calidad: QualityRating;
  limiteDiario: number;
  consumido24h: number;
  disponible: number;
  intervaloMs: number;
  bloqueado: boolean;
  motivoBloqueo: string | null;
}

export interface ContactoResumenDTO {
  id: string;
  nombre: string | null;
  telefono: string;
}

export interface SegmentPreviewDTO {
  /** Teléfonos únicos a los que se escribirá. Igual a `resumen.validos`. */
  total: number;
  muestra: ContactoResumenDTO[];
  /** Opcional solo para tolerar un backend anterior al constructor de audiencias. */
  resumen?: ResumenSegmentoDTO;
  presupuesto: PresupuestoDTO;
}

/** Lo que se manda al backend. `desde`/`hasta` son días `YYYY-MM-DD`, solo en `custom`. */
export type AudienciaRecienteInput =
  | { tipo: 'mensajes_recientes'; rango: Exclude<RangoAudiencia, 'custom'> }
  | { tipo: 'mensajes_recientes'; rango: 'custom'; desde: string; hasta: string };

export type AudienciaInput = { tipo: 'segmento' } | AudienciaRecienteInput;

export interface AudiencePreviewDTO extends SegmentPreviewDTO {
  /** El rango resuelto por el servidor en la zona del tenant. El cliente no recalcula fechas. */
  rango: { desde: string; hasta: string; zonaHoraria: string };
}

/** Etiqueta al enviar: una existente o un nombre (nueva, o reutiliza la del mismo nombre). */
export type EtiquetaEnvio = { tagId: string } | { nombre: string };

export interface CampaignRecipientDTO {
  id: string;
  clienteId: string;
  telefono: string;
  estado: EstadoDestinatario;
  error: string | null;
  enviadoAt: string | null;
}

export interface PagedDTO<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}

export interface CreateCampaignPayload {
  nombre: string;
  filtros: SegmentoFiltros;
  templateId: string;
  parametros: string[];
  parametrosDinamicos?: ParametroDinamico[];
  lanzar?: boolean;
  programadaPara?: string;
  /**
   * HT-WA-04: imagen de reemplazo. No viaja en el JSON: `createCampaign` la sube antes con
   * `POST /campaigns/media` y manda su `imagenHeaderUploadId`. Sin ella, la imagen por defecto.
   */
  imagen?: File | null;
  /** HU-MARK-07. Sin ella, audiencia por filtros. */
  audiencia?: AudienciaInput;
  /**
   * HU-MARK-07. Con `lanzar` o `programadaPara`: se le pone a cada destinatario enviado con éxito,
   * ahora o cuando la campaña arranque a su hora.
   */
  etiqueta?: EtiquetaEnvio;
}

/** Programar una campaña (HU-MARK-03). Viaja como multipart: la imagen es un archivo aparte. */
export interface ScheduleCampaignPayload {
  nombre: string;
  filtros: SegmentoFiltros;
  templateId: string;
  parametros: string[];
  parametrosDinamicos?: ParametroDinamico[];
  /** ISO-8601 con offset. */
  programadaPara: string;
  imagen: File | null;
}

/** Cambios sobre una campaña programada. Lo que no viene, no cambia. */
export interface RescheduleCampaignPayload {
  id: string;
  programadaPara?: string;
  imagen?: File;
  /** HT-WA-04: vuelve a la imagen por defecto de la plantilla. Excluyente con `imagen`. */
  quitarImagen?: boolean;
}

export interface CampaignMetricsResumenDTO extends MetricasCampana {
  id: string;
  nombre: string;
  estado: EstadoCampana;
  iniciadaAt: string | null;
}

export interface CampaignsOverviewDTO extends MetricasCampana {
  desde: string;
  hasta: string;
  totalCampanas: number;
  /** Hasta 5, de mayor a menor tasa de respuesta. */
  campanas: CampaignMetricsResumenDTO[];
  ventanas: VentanasAtribucion;
  serie: PuntoSerie[];
  calculadoAt: string;
}
