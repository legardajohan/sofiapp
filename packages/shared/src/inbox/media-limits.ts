// What an advisor can attach from the composer, and up to which size (MOB-07). One definition for
// the web and the mobile app, which validate before uploading so nobody waits minutes on a mobile
// connection to get a 413 at the end. The API keeps its own caps (`LIMITES_MEDIA`, plus the env
// limits) and revalidates anyway: this is courtesy, not security.

export type AttachmentKind = 'image' | 'video' | 'document';

export const ATTACHMENT_KINDS: readonly AttachmentKind[] = ['image', 'video', 'document'];

/** WhatsApp Cloud API formats; SVG and HTML stay out on purpose (stored XSS from our origin). */
export const ACCEPTED_MIMES: Readonly<Record<AttachmentKind, readonly string[]>> = {
  image: ['image/jpeg', 'image/png'],
  video: ['video/mp4', 'video/3gpp'],
  document: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'text/csv',
  ],
};

/** Client-side caps in bytes. */
export const MEDIA_LIMITS: Readonly<Record<AttachmentKind, number>> = {
  image: 5 * 1024 * 1024,
  video: 16 * 1024 * 1024,
  document: 16 * 1024 * 1024,
};

/** Voice notes recorded on the device; the API transcodes them to ogg/opus. */
export const VOICE_NOTE_MIME = 'audio/mp4';
