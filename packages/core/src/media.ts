// Media formatting for the thread (MOB-06): ported from the web's `inbox/lib/media.ts` and
// `audio.ts` with the same results. No DOM, no React Native.

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/** `1.4 MB`, `13 MB`, `512 B`. One decimal only below 10: "13.7 MB" is noise. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${SIZE_UNITS[unit]}`;
}

/** `m:ss`, as WhatsApp shows it. Non-finite or negative values show as `0:00`. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

const FORMAT_BY_MIME: Readonly<Record<string, string>> = {
  'application/pdf': 'PDF',
  'application/msword': 'DOC',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.ms-excel': 'XLS',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'text/plain': 'TXT',
  'text/csv': 'CSV',
};

/** Short format label for a document card: the extension when it looks like one, else by MIME. */
export function fileFormatLabel(mimeType: string, fileName: string | null): string {
  const extension = fileName?.split('.').pop()?.toUpperCase();
  if (extension && extension.length <= 4 && extension !== fileName?.toUpperCase()) return extension;
  return FORMAT_BY_MIME[mimeType] ?? 'Archivo';
}

/** Message types rendered with a file in the thread. */
export function hasFile(tipo: string): boolean {
  return tipo === 'imagen' || tipo === 'video' || tipo === 'audio' || tipo === 'documento' || tipo === 'sticker';
}

/**
 * Readable host of a URL without `www.`, or `null`. Parsed by hand instead of `new URL`, which is
 * incomplete on some React Native engines (MOB-06 open question 2).
 */
export function linkDomain(url: string): string | null {
  const match = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?([^:/?#]+)/i.exec(url.trim());
  const host = match?.[1]?.toLowerCase();
  return host ? host.replace(/^www\./, '') : null;
}
