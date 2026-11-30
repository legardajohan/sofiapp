import { env } from '../../config/env.js';
import type { IInvoiceProvider } from './invoice-provider.interface.js';
import { manualInvoiceProvider } from './manual-invoice.provider.js';

let override: IInvoiceProvider | null = null;

/** The invoice provider selected by `INVOICE_PROVIDER` (only `manual` is supported today). */
export function getInvoiceProvider(): IInvoiceProvider {
  if (override) return override;
  switch (env.INVOICE_PROVIDER) {
    case 'manual':
      return manualInvoiceProvider;
  }
}

/** Injects a double in tests; pass `null` to restore the configured provider. */
export function setInvoiceProviderForTests(provider: IInvoiceProvider | null): void {
  override = provider;
}
