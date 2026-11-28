import { apiUrl } from '../../../api/apiClient.js';

export type InvoiceFileKind = 'pdf' | 'xml';

/**
 * Download URL of an invoice file. The browser follows the `302` to the signed URL itself and the
 * session cookie travels with the request, so it goes through `apiUrl` and not through axios.
 */
export function invoiceFileUrl(invoiceId: string, kind: InvoiceFileKind): string {
  return apiUrl(`/billing/invoices/${invoiceId}/files/${kind}`);
}
