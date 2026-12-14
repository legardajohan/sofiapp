import { apiClient } from '../../api/apiClient.js';
import { campaignsApi } from '../../api/inbox-client.js';
import { uploadHeaderImage } from '../../api/whatsapp-templates.js';
import type {
  CampaignDTO,
  CampaignDetalleDTO,
  CampaignMetricsDTO,
  CampaignsOverviewDTO,
  CampaignRecipientDTO,
  CreateCampaignPayload,
  EstadoCampana,
  EstadoDestinatario,
  AudienciaContactoDTO,
  AudiencePreviewDTO,
  AudienciaRecienteInput,
  EtiquetaEnvio,
  PagedDTO,
  SegmentFacetasDTO,
  RescheduleCampaignPayload,
  ScheduleCampaignPayload,
  SegmentPreviewDTO,
  SegmentoFiltros,
} from './types.js';

// Las rutas NO llevan el prefijo `/api`: lo aporta el baseURL del apiClient.

/**
 * Cuánta gente cae en el segmento y cuánto cupo hay hoy para alcanzarla.
 *
 * Va por `POST` y no por query params porque los filtros son un objeto anidado con listas
 * (atributos con varios valores cada uno); serializarlo en la URL sería ilegible y frágil.
 */
export async function previewSegmento(filtros: SegmentoFiltros): Promise<SegmentPreviewDTO> {
  const { data } = await apiClient.post<SegmentPreviewDTO>('/campaigns/segmento/preview', {
    filtros,
  });
  return data;
}

/** HU-MARK-07 — a quién se le escribió en el rango, y el rango resuelto en la zona del tenant. */
export async function previewAudiencia(audiencia: AudienciaRecienteInput): Promise<AudiencePreviewDTO> {
  const { data } = await apiClient.post<AudiencePreviewDTO>('/campaigns/audience/preview', {
    audiencia,
  });
  return data;
}

/** HU-MARK-07 — lanza la campaña; con `etiqueta`, se la pone a cada destinatario enviado con éxito. */
export async function sendCampaign(id: string, etiqueta?: EtiquetaEnvio): Promise<CampaignDTO> {
  const { data } = await apiClient.post<CampaignDTO>(`/campaigns/${id}/send`, {
    ...(etiqueta ? { etiqueta } : {}),
  });
  return data;
}

/** Contactos alcanzables (sin baja) por etapa y por etiqueta, para pintarlos junto a cada opción. */
export async function fetchSegmentFacetas(): Promise<SegmentFacetasDTO> {
  const { data } = await apiClient.get<SegmentFacetasDTO>('/campaigns/segmento/facetas');
  return data;
}

/** La audiencia de unos filtros, paginada y con búsqueda por nombre o teléfono. */
export async function fetchAudiencia(params: {
  filtros: SegmentoFiltros;
  busqueda?: string;
  page: number;
  limit?: number;
}): Promise<PagedDTO<AudienciaContactoDTO>> {
  const { data } = await apiClient.post<PagedDTO<AudienciaContactoDTO>>(
    '/campaigns/segmento/contactos',
    params,
  );
  return data;
}

export async function fetchCampaigns(params: {
  page?: number;
  limit?: number;
  estado?: EstadoCampana;
}): Promise<PagedDTO<CampaignDTO>> {
  return campaignsApi.list({ page: params.page ?? 1, limit: params.limit, estado: params.estado });
}

export async function fetchCampaign(id: string): Promise<CampaignDetalleDTO> {
  return campaignsApi.get(id);
}

export async function fetchRecipients(
  id: string,
  params: { page?: number; limit?: number; estado?: EstadoDestinatario },
): Promise<PagedDTO<CampaignRecipientDTO>> {
  const { data } = await apiClient.get<PagedDTO<CampaignRecipientDTO>>(
    `/campaigns/${id}/destinatarios`,
    { params },
  );
  return data;
}

/**
 * Crea una campaña. Con imagen de reemplazo (HT-WA-04) la sube primero y manda solo su
 * `uploadId`: el alta sigue siendo JSON y la imagen queda ligada a esta campaña.
 */
export async function createCampaign({
  imagen,
  etiqueta,
  ...payload
}: CreateCampaignPayload): Promise<CampaignDTO> {
  const imagenHeaderUploadId = imagen ? (await uploadHeaderImage(imagen)).uploadId : undefined;
  // HU-MARK-07: la etiqueta viaja en el alta, tanto si se lanza ya como si queda programada. Un
  // borrador no la lleva: se elige al enviarlo.
  const conEtiqueta = Boolean((payload.lanzar || payload.programadaPara) && etiqueta);
  const { data } = await apiClient.post<CampaignDTO>('/campaigns', {
    ...payload,
    ...(conEtiqueta ? { etiqueta } : {}),
    ...(imagenHeaderUploadId ? { imagenHeaderUploadId } : {}),
  });
  return data;
}

/**
 * Subir una imagen tarda más que un JSON: el `timeout` general de 10 s cortaría una foto de 5 MB en
 * una conexión lenta a medio camino. (Reprogramar lleva el suyo en `campaignsApi`.)
 */
const TIMEOUT_SUBIDA_MS = 60_000;

/**
 * Programa una campaña con su imagen (HU-MARK-03). Multipart porque la imagen es un archivo; los
 * campos con estructura (`filtros`, `parametros`) viajan como JSON dentro del formulario.
 */
export async function scheduleCampaign(payload: ScheduleCampaignPayload): Promise<CampaignDTO> {
  const form = new FormData();
  form.append('nombre', payload.nombre);
  form.append('filtros', JSON.stringify(payload.filtros));
  form.append('templateId', payload.templateId);
  form.append('parametros', JSON.stringify(payload.parametros));
  if (payload.parametrosDinamicos?.length) {
    form.append('parametrosDinamicos', JSON.stringify(payload.parametrosDinamicos));
  }
  form.append('programadaPara', payload.programadaPara);
  if (payload.imagen) form.append('imagen', payload.imagen);

  const { data } = await apiClient.post<CampaignDTO>('/campaigns/schedule', form, {
    timeout: TIMEOUT_SUBIDA_MS,
  });
  return data;
}

export async function rescheduleCampaign({
  id,
  programadaPara,
  imagen,
  quitarImagen,
}: RescheduleCampaignPayload): Promise<CampaignDTO> {
  return campaignsApi.reschedule(id, {
    ...(programadaPara ? { programadaPara } : {}),
    ...(imagen ? { imagen } : {}),
    ...(quitarImagen ? { quitarImagen } : {}),
  });
}

/** Lanzar sigue en la web (solo la web crea); pausar, reanudar y cancelar son compartidas (MOB-16). */
export async function launchCampaign(id: string): Promise<CampaignDTO> {
  const { data } = await apiClient.post<CampaignDTO>(`/campaigns/${id}/launch`);
  return data;
}

export const pauseCampaign = (id: string): Promise<CampaignDTO> => campaignsApi.pause(id);
export const resumeCampaign = (id: string): Promise<CampaignDTO> => campaignsApi.resume(id);
export const cancelCampaign = (id: string): Promise<CampaignDTO> => campaignsApi.cancel(id);

/** Resultados de una campaña: envío, entrega, lectura, respuesta y conversión (HU-MARK-04). */
export async function fetchCampaignMetrics(id: string): Promise<CampaignMetricsDTO> {
  return campaignsApi.metrics(id);
}

/** Lo mismo, sumado sobre las campañas que arrancaron en el período. */
export async function fetchCampaignsOverview(params: {
  desde: string;
  hasta?: string;
  zona: string;
}): Promise<CampaignsOverviewDTO> {
  const { data } = await apiClient.get<CampaignsOverviewDTO>('/campaigns/metrics', { params });
  return data;
}
