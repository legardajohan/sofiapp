import { ACCEPTED_MIMES, ATTACHMENT_KINDS, MEDIA_LIMITS, type AttachmentKind } from '@sofiapp/shared/inbox';
import { formatFileSize } from './media.js';

// MOB-07: what the composer accepts, checked before uploading. Generic over `{ type, size }` so it
// fits a browser `File` and an Expo picker asset alike.

export interface FileLike {
  /** MIME type; parameters (`; charset=…`) are ignored. */
  type: string;
  /** Bytes. */
  size: number;
}

export type FileValidation = { ok: true; kind: AttachmentKind } | { ok: false; reason: string };

/** The attachment kind of a MIME type, or `null` if WhatsApp does not take it from the composer. */
export function classifyFile(file: Pick<FileLike, 'type'>): AttachmentKind | null {
  const mime = file.type.toLowerCase().split(';')[0]?.trim() ?? '';
  return ATTACHMENT_KINDS.find((kind) => ACCEPTED_MIMES[kind].includes(mime)) ?? null;
}

/**
 * Validates a file before it is uploaded. The reason is ready for a toast: what happened and what to
 * do, without MIME types or bytes, which are not the advisor's vocabulary.
 */
export function validateFile(file: FileLike): FileValidation {
  const kind = classifyFile(file);
  if (!kind) {
    return {
      ok: false,
      reason: 'WhatsApp no admite ese tipo de archivo. Envía una imagen, un video o un documento.',
    };
  }
  if (file.size > MEDIA_LIMITS[kind]) {
    return {
      ok: false,
      reason: `El archivo pesa ${formatFileSize(file.size)} y el máximo es ${formatFileSize(MEDIA_LIMITS[kind])}.`,
    };
  }
  return { ok: true, kind };
}
