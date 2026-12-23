import { buildUrl } from './transport.js';

/**
 * Absolute URL of a message file (MOB-06 D9). The backend signs `urlArchivo` relative to the API
 * (`/media/<id>?t=…`), without repeating `/api`: the client puts its API base in front, as it does for
 * every request. An absolute URL is returned as is; `null` stays `null` (media not available yet).
 */
export function resolveMediaUrl(apiBaseUrl: string, urlArchivo: string | null): string | null {
  if (!urlArchivo) return null;
  if (/^https?:\/\//i.test(urlArchivo)) return urlArchivo;
  return buildUrl(apiBaseUrl, urlArchivo);
}
