import { describe, it, expect } from 'vitest';
import { Decimal } from 'decimal.js';
import { buildInvoiceConcept, computeInvoiceAmounts } from './invoice.amounts.js';

describe('HU-BILL-07 — computeInvoiceAmounts', () => {
  it.each([
    ['119000.00', '19', '100000.00', '19000.00'],
    ['99900.00', '19', '83949.58', '15950.42'],
    ['250000.00', '19', '210084.03', '39915.97'],
    ['1.00', '19', '0.84', '0.16'],
    ['99900.00', '0', '99900.00', '0.00'],
  ])('%s at %s%% gives %s / %s', (total, rate, base, vat) => {
    const r = computeInvoiceAmounts(total, rate);
    expect(r).toEqual({ baseAmount: base, vatAmount: vat, totalAmount: total });
    expect(new Decimal(r.baseAmount).plus(r.vatAmount).toFixed(2)).toBe(r.totalAmount);
  });

  it('normalises the total to 2 decimals', () => {
    expect(computeInvoiceAmounts('119000', '19').totalAmount).toBe('119000.00');
  });
});

describe('HU-BILL-07 — buildInvoiceConcept', () => {
  it.each([
    ['mensual', 'Mensual'],
    ['trimestral', 'Trimestral'],
    ['semestral', 'Semestral'],
    ['anual', 'Anual'],
  ] as const)('%s', (period, label) => {
    expect(buildInvoiceConcept('Pro', period)).toBe(`Suscripción SofiApp — Plan Pro — ${label}`);
  });
});
