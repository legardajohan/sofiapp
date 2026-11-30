import { describe, it, expect } from 'vitest';
import { manualInvoiceProvider } from './manual-invoice.provider.js';

describe('HU-BILL-07 — manual invoice provider', () => {
  it('accepts manual issue and asks for it without side effects', async () => {
    expect(manualInvoiceProvider.kind).toBe('manual');
    expect(manualInvoiceProvider.acceptsManualIssue).toBe(true);
    await expect(
      manualInvoiceProvider.requestIssue({ tenantId: 't', invoiceId: 'i' }),
    ).resolves.toBe('manual_required');
  });
});
