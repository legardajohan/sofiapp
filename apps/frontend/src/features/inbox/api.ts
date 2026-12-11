import { uploadHeaderImage } from '../../api/whatsapp-templates.js';
import { apiClient } from '../../api/apiClient.js';
import { conversationActionsApi, inboxApi } from '../../api/inbox-client.js';
import type {
  CampoExtraido,
  ConfigAudioDTO,
  ConfirmarExtraccionDTO,
  ContactHistoryDTO,
  ConversationDTO,
  ConversationOverviewDTO,
  DatosExtraidosDTO,
  InboxFiltros,
  MessageDTO,
  Paginated,
  ResumenDTO,
} from './types.js';

/** First page of the inbox (MOB-06: through `@sofiapp/api-client`, same as the mobile app). */
export function fetchConversations(filtros: InboxFiltros, page = 1): Promise<Paginated<ConversationDTO>> {
  return inboxApi.listConversations(filtros, page);
}

/** Reemplaza el conjunto de etiquetas: aplicar y quitar varias es una sola llamada. */
export function setConversationTags(conversationId: string, tagIds: string[]): Promise<ConversationDTO> {
  return conversationActionsApi.setTags(conversationId, tagIds);
}

export function assignConversation(conversationId: string, asignadoA: string | null): Promise<ConversationDTO> {
  return conversationActionsApi.assign(conversationId, asignadoA);
}

/**
 * Vista unificada de la conversación (HU-IA-04): cabecera, etiquetas, resumen y permisos.
 * NO trae el hilo: los mensajes paginan por `fetchThread` y llegan en vivo por Socket.IO.
 */
export async function fetchConversationOverview(
  conversationId: string,
): Promise<ConversationOverviewDTO> {
  const { data } = await apiClient.get<ConversationOverviewDTO>(
    `/conversations/${conversationId}/overview`,
  );
  return data;
}

/**
 * Aplica la sugerencia de semáforo que dejó la IA (HU-IA-05).
 *
 * Sin cuerpo: el destino es el que la IA ya guardó. Devuelve el overview recalculado para que la
 * franja pase a "aplicado" sin esperar a la invalidación.
 */
export async function aplicarSemaforo(conversationId: string): Promise<ConversationOverviewDTO> {
  const { data } = await apiClient.post<ConversationOverviewDTO>(
    `/conversations/${conversationId}/semaforo`,
  );
  return data;
}

/** Newest page of the thread (MOB-06: through `@sofiapp/api-client`). */
export function fetchThread(conversationId: string): Promise<Paginated<MessageDTO>> {
  return inboxApi.listMessages(conversationId);
}

// MOB-07: sends go through `@sofiapp/api-client`, the same code the mobile app uses (with its
// long upload timeout and the XHR upload that reports progress).
export function sendReply(conversationId: string, texto: string): Promise<MessageDTO> {
  return conversationActionsApi.sendText(conversationId, texto);
}

export function sendMediaReply(
  conversationId: string,
  archivo: File,
  caption: string,
  onProgress?: (porcentaje: number) => void,
): Promise<MessageDTO> {
  return conversationActionsApi.sendMedia(conversationId, archivo, caption, { onUploadProgress: onProgress });
}

/**
 * Envía una nota de voz grabada en el navegador (HU-OMNI-07). El servidor la transcodifica a
 * `ogg/opus` y mide su duración; `duracionSegundos` es solo la pista del navegador.
 */
export function sendAudioReply(
  conversationId: string,
  grabacion: Blob,
  duracionSegundos: number,
  onProgress?: (porcentaje: number) => void,
): Promise<MessageDTO> {
  return conversationActionsApi.sendAudio(conversationId, grabacion, duracionSegundos, {
    onUploadProgress: onProgress,
  });
}

/** Límite de grabación del tenant: el navegador corta la nota de voz al llegar a él. */
export function fetchConfigAudio(): Promise<ConfigAudioDTO> {
  return conversationActionsApi.getAudioConfig();
}

export async function reintentarMedia(messageId: string): Promise<void> {
  await apiClient.post(`/media/${messageId}/reintentar`);
}

export function markConversationRead(conversationId: string): Promise<ConversationDTO> {
  return inboxApi.markConversationRead(conversationId);
}

export async function setSofiEnabled(
  conversationId: string,
  habilitada: boolean,
): Promise<ConversationDTO> {
  const { data } = await apiClient.patch<ConversationDTO>(
    `/conversations/${conversationId}/ia`,
    { habilitada },
  );
  return data;
}

/** Ficha del contacto: historial completo + estado del resumen (HU-OMNI-03). */
export async function fetchContactHistory(
  clienteId: string,
  page = 1,
): Promise<ContactHistoryDTO> {
  const { data } = await apiClient.get<ContactHistoryDTO>(`/clientes/${clienteId}/history`, {
    params: { page },
  });
  return data;
}

/**
 * Las dos llamadas de IA son síncronas y esperan al modelo, así que no caben en el timeout global
 * de 10 s del `apiClient` (pensado para peticiones normales). Medido contra la API real, un resumen
 * tarda entre 7 y 26 s porque `gemini-3.6-flash` razona antes de responder. Se sube solo aquí:
 * bajarle la guardia a toda la app por estos dos endpoints sería peor.
 *
 * Va por encima de `LLM_TIMEOUT_MS` del backend (45 s) a propósito — quien debe cortar es el
 * backend, que sabe traducir el fallo a un error con mensaje; si cortara antes el navegador, el
 * usuario vería un error de red genérico y la petición seguiría viva en el servidor.
 */
const TIMEOUT_IA_MS = 60_000;

/** Genera/actualiza el resumen por IA de la conversación (bajo demanda). */
export async function generateSummary(clienteId: string): Promise<ResumenDTO> {
  const { data } = await apiClient.post<ResumenDTO>(
    `/conversations/${clienteId}/summary`,
    undefined,
    { timeout: TIMEOUT_IA_MS },
  );
  return data;
}

/** Extrae nombre, correo, teléfono e interés de la conversación con IA (bajo demanda). */
export async function extractContactData(clienteId: string): Promise<DatosExtraidosDTO> {
  const { data } = await apiClient.post<DatosExtraidosDTO>(
    `/clientes/${clienteId}/extract`,
    undefined,
    { timeout: TIMEOUT_IA_MS },
  );
  return data;
}

/**
 * Pasa a la ficha los datos que la IA propuso (HU-IA-06). El cuerpo dice QUÉ campos, no con qué
 * valor: el valor es el que ya está persistido tras la extracción.
 *
 * Sin `TIMEOUT_IA_MS`: confirmar no llama al modelo, es una escritura en la base.
 */
export async function confirmarDatosExtraidos(
  clienteId: string,
  campos: CampoExtraido[],
): Promise<ConfirmarExtraccionDTO> {
  const { data } = await apiClient.post<ConfirmarExtraccionDTO>(
    `/clientes/${clienteId}/extract/confirm`,
    { campos },
  );
  return data;
}

/**
 * Envía una plantilla aprobada al contacto de la conversación (HT-WA-04, criterio 12). Es la única
 * forma de escribirle con la ventana de 24 h cerrada. `imagen` es la de reemplazo: si viene, se sube
 * antes y viaja solo su `uploadId`; si no, sale la imagen por defecto de la plantilla.
 */
export async function sendTemplateMessage(params: {
  clienteId: string;
  templateId: string;
  parametros: string[];
  imagen?: File | null;
}): Promise<{ id: string; status: string }> {
  const { imagen, ...cuerpo } = params;
  const imagenHeaderUploadId = imagen ? (await uploadHeaderImage(imagen)).uploadId : undefined;
  return conversationActionsApi.sendTemplate({
    ...cuerpo,
    ...(imagenHeaderUploadId ? { imagenHeaderUploadId } : {}),
  });
}
