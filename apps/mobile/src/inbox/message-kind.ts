import type { MessageDTO, TipoMensaje } from '@sofiapp/shared/inbox';

/**
 * The type a message is DRAWN as. Same as `tipo`, except a template with a media header
 * (HU-MARK-05): stored as `plantilla`, shown as the image, video or document it carries.
 */
export function visualType(m: MessageDTO): TipoMensaje {
  if (m.tipo !== 'plantilla' || !m.media) return m.tipo;
  const mime = m.media.mimeType;
  if (mime.startsWith('image/')) return 'imagen';
  if (mime.startsWith('video/')) return 'video';
  return 'documento';
}

/** Shown while the backend is still downloading the file from WhatsApp. */
export const DOWNLOADING_LABEL: Partial<Record<TipoMensaje, string>> = {
  imagen: 'Descargando imagen…',
  video: 'Descargando video…',
  audio: 'Descargando audio…',
  documento: 'Descargando documento…',
  sticker: 'Descargando sticker…',
};
