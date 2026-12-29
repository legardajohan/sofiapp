/** What the person must type for the erasure to run. */
export const ERASURE_CONFIRMATION = 'ELIMINAR';

export interface IContactErasureReport {
  erasedAt: string;
  deleted: { messages: number; files: number; notes: number };
  anonymized: { leads: number; campaignRecipients: number; auditEvents: number };
}
