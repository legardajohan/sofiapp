import { uploadHeaderImage } from '../../api/whatsapp-templates.js';
import { contactsApi, conversationActionsApi, inboxApi } from '../../api/inbox-client.js';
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
export function fetchConversationOverview(conversationId: string): Promise<ConversationOverviewDTO> {
  return conversationActionsApi.getOverview(conversationId);
}

/**
 * Aplica la sugerencia de semáforo que dejó la IA (HU-IA-05).
 *
 * Sin cuerpo: el destino es el que la IA ya guardó. Devuelve el overview recalculado para que la
 * franja pase a "aplicado" sin esperar a la invalidación.
 */
export function aplicarSemaforo(conversationId: string): Promise<ConversationOverviewDTO> {
  return conversationActionsApi.applyTrafficLight(conversationId);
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

/** MOB-11: through `@sofiapp/api-client`, the same call the mobile app makes. */
export function reintentarMedia(messageId: string): Promise<void> {
  return conversationActionsApi.retryMedia(messageId);
}

export function markConversationRead(conversationId: string): Promise<ConversationDTO> {
  return inboxApi.markConversationRead(conversationId);
}

export function setSofiEnabled(conversationId: string, habilitada: boolean): Promise<ConversationDTO> {
  return conversationActionsApi.setAiEnabled(conversationId, habilitada);
}

/**
 * Ficha del contacto: historial completo + estado del resumen (HU-OMNI-03). MOB-12: the card and the
 * two AI calls delegate to `@sofiapp/api-client`, which waits 60 s for the model (above the backend's
 * 45 s `LLM_TIMEOUT_MS`, so the backend is the one that cuts and explains).
 */
export function fetchContactHistory(clienteId: string, page = 1): Promise<ContactHistoryDTO> {
  return contactsApi.getHistory(clienteId, { page });
}

/** Genera/actualiza el resumen por IA de la conversación (bajo demanda). */
export function generateSummary(clienteId: string): Promise<ResumenDTO> {
  return contactsApi.generateSummary(clienteId);
}

/** Extrae nombre, correo, teléfono e interés de la conversación con IA (bajo demanda). */
export function extractContactData(clienteId: string): Promise<DatosExtraidosDTO> {
  return contactsApi.extract(clienteId);
}

/**
 * Pasa a la ficha los datos que la IA propuso (HU-IA-06). El cuerpo dice QUÉ campos, no con qué
 * valor: el valor es el que ya está persistido tras la extracción.
 */
export function confirmarDatosExtraidos(
  clienteId: string,
  campos: CampoExtraido[],
): Promise<ConfirmarExtraccionDTO> {
  return contactsApi.confirmExtraction(clienteId, campos);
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
