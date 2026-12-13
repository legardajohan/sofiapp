/**
 * TanStack Query keys of the contact card (MOB-12). They are the keys the web already used
 * (`['contact-history', id]`, `['contact-notas', id]`, `['contact-options']`, `['contact-fields']`):
 * many web features invalidate those prefixes, and changing them would silently stop the refresh.
 */
export const contactKeys = {
  historyRoot: ['contact-history'] as const,
  history: (contactId: string) => ['contact-history', contactId] as const,
  notes: (contactId: string) => ['contact-notas', contactId] as const,
  options: ['contact-options'] as const,
  fieldsRoot: ['contact-fields'] as const,
  fields: (includeArchived = false) => ['contact-fields', { incluirArchivados: includeArchived }] as const,
  /** The pipeline's «Pendientes» column (HU-PDF-01) and the Organizer (HU-PDF-02): a note feeds both. */
  pending: ['pendientes'] as const,
  organizer: ['organizador'] as const,
};
