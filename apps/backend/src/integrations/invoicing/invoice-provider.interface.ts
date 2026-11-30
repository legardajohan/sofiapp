export type InvoiceProviderKind = 'manual';

/** The growth phase will add 'queued' (an API provider enqueues `invoice-issue`). */
export type InvoiceIssueRequestOutcome = 'manual_required';

export interface IInvoiceIssueRef {
  tenantId: string;
  invoiceId: string;
}

/**
 * Port to whoever turns a `pending_issue` invoice into an issued DIAN invoice (HU-BILL-07).
 * Only the `manual` implementation exists today: the superadmin issues it in the free DIAN portal.
 */
export interface IInvoiceProvider {
  readonly kind: InvoiceProviderKind;
  /** True when a human issues the invoice in the DIAN portal and registers number, CUFE, PDF and XML. */
  readonly acceptsManualIssue: boolean;
  /**
   * Called once, AFTER the activation transaction commits. Must never run inside a Mongo transaction.
   * - manual: no external call, returns 'manual_required' (the invoice waits in the superadmin queue).
   * - API provider (out of scope): enqueue `invoice-issue` and return 'queued'.
   */
  requestIssue(ref: IInvoiceIssueRef): Promise<InvoiceIssueRequestOutcome>;
}
