import { classifyFile, fileFormatLabel, formatFileSize, hasFile, validateFile } from '@sofiapp/core';
import { ACCEPTED_MIMES, MEDIA_LIMITS, type AttachmentKind } from '@sofiapp/shared/inbox';
import { apiUrl } from '@/api/apiClient';
import type { TipoMensaje } from '../types.js';

// MOB-07: the accepted types and caps live in `@sofiapp/shared/inbox` and the check in
// `@sofiapp/core`, the same ones the mobile app and the backend use. Validating here spares an
// advisor uploading 20 MB over a mobile network only to get a 413; the server checks again anyway.
// The web keeps its Spanish names so the components do not change.

type KindName = 'imagen' | 'video' | 'documento';

const KIND_BY_NAME: Readonly<Record<KindName, AttachmentKind>> = {
  imagen: 'image',
  video: 'video',
  documento: 'document',
};

const NAME_BY_KIND: Readonly<Record<AttachmentKind, KindName>> = {
  image: 'imagen',
  video: 'video',
  document: 'documento',
};

export const MIMES_ACEPTADOS: Readonly<Record<KindName, readonly string[]>> = {
  imagen: ACCEPTED_MIMES[KIND_BY_NAME.imagen],
  video: ACCEPTED_MIMES[KIND_BY_NAME.video],
  documento: ACCEPTED_MIMES[KIND_BY_NAME.documento],
};

export const LIMITES_BYTES: Readonly<Record<KindName, number>> = {
  imagen: MEDIA_LIMITS.image,
  video: MEDIA_LIMITS.video,
  documento: MEDIA_LIMITS.document,
};

/**
 * Valores de `accept` por entrada del menú de adjuntar, derivados de los mimes aceptados.
 *
 * Separados a propósito: es lo que hace que «Fotos y videos» y «Documento» se comporten distinto de
 * verdad —el diálogo del sistema filtra por cada uno— en vez de ser dos etiquetas que abren lo
 * mismo. `ACCEPT_ARCHIVOS` se queda para cuando no hay que distinguir.
 */
export const ACCEPT_IMAGENES_VIDEOS = [...MIMES_ACEPTADOS.imagen, ...MIMES_ACEPTADOS.video].join(',');

export const ACCEPT_DOCUMENTOS = MIMES_ACEPTADOS.documento.join(',');

export const ACCEPT_ARCHIVOS = Object.values(MIMES_ACEPTADOS).flat().join(',');

export type TipoArchivo = KindName;

export function clasificarArchivo(file: File): TipoArchivo | null {
  const kind = classifyFile(file);
  return kind ? NAME_BY_KIND[kind] : null;
}

export type ResultadoValidacion = { ok: true; tipo: TipoArchivo } | { ok: false; motivo: string };

/** Valida un archivo antes de subirlo; el motivo sale ya redactado para el toast. */
export function validarArchivo(file: File): ResultadoValidacion {
  const result = validateFile(file);
  return result.ok ? { ok: true, tipo: NAME_BY_KIND[result.kind] } : { ok: false, motivo: result.reason };
}

// MOB-06: size and format label are shared with the mobile app (`@sofiapp/core`); the web keeps
// its names so the components do not change.
export const formatearTamano: (bytes: number) => string = formatFileSize;

/** Etiqueta corta del formato, para la tarjeta de documento. Lo que el asesor reconoce de un vistazo. */
export const etiquetaFormato: (mimeType: string, nombreArchivo: string | null) => string = fileFormatLabel;

/** Dominio legible de una URL, sin `www.`. Devuelve `null` si la URL no se puede interpretar. */
export function dominioDe(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Tipos de mensaje que se renderizan con un archivo en el hilo. */
export function llevaArchivo(tipo: TipoMensaje): boolean {
  return hasFile(tipo);
}

/**
 * URL lista para el `src` de un `<img>`, un `<video>` o el `href` de una descarga.
 *
 * El backend devuelve la ruta **relativa al API** (`/media/<id>?t=…`), siguiendo la convención del
 * proyecto de no repetir el prefijo `/api`. Ponerlo es responsabilidad del cliente, igual que hace
 * `apiClient` con su `baseURL` — solo que un `<img>` no pasa por axios y hay que hacerlo a mano.
 */
export function urlDeArchivo(urlArchivo: string, descargar = false): string {
  return apiUrl(descargar ? `${urlArchivo}&descargar=1` : urlArchivo);
}
