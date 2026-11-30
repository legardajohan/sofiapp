import type { PeriodoCobro } from '@sofiapp/shared';
import { desglosarIva, toDecimal } from '../../services/pricing/money.util.js';

export interface IInvoiceAmounts {
  baseAmount: string;
  vatAmount: string;
  totalAmount: string;
}

/**
 * VAT-included total → base / VAT / total as 2-decimal strings (ADR 0005, no floats). The base is
 * rounded ROUND_HALF_UP and the VAT is the remainder, so `base + VAT = total` to the cent.
 */
export function computeInvoiceAmounts(totalCop: string, vatRatePct: string): IInvoiceAmounts {
  const { baseCop, ivaCop } = desglosarIva(totalCop, vatRatePct);
  return { baseAmount: baseCop, vatAmount: ivaCop, totalAmount: toDecimal(totalCop).toFixed(2) };
}

const PERIOD_LABEL: Record<PeriodoCobro, string> = {
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

/** Spanish concept line: it is read by the buyer. */
export function buildInvoiceConcept(planName: string, period: PeriodoCobro): string {
  return `Suscripción SofiApp — Plan ${planName} — ${PERIOD_LABEL[period]}`;
}
