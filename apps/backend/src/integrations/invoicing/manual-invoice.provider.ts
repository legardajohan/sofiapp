import type { IInvoiceProvider } from './invoice-provider.interface.js';

/** Makes no external call: the invoice stays in the superadmin queue until someone registers it. */
export const manualInvoiceProvider: IInvoiceProvider = {
  kind: 'manual',
  acceptsManualIssue: true,
  requestIssue: () => Promise.resolve('manual_required'),
};
