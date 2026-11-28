import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { invoiceEnvShape } from './invoice-env.js';

const schema = z.object(invoiceEnvShape);

describe('HU-BILL-07 — invoice env shape', () => {
  it('defaults to manual provider, SofiApp issuer and 19% VAT', () => {
    const r = schema.parse({});
    expect(r.INVOICE_PROVIDER).toBe('manual');
    expect(r.INVOICE_ISSUER_LEGAL_NAME).toBe('SofiApp');
    expect(r.INVOICE_VAT_RATE_PCT).toBe('19');
    expect(r.INVOICE_ISSUER_NIT).toBeUndefined();
  });

  it('treats empty optional variables as unset', () => {
    expect(schema.parse({ INVOICE_ISSUER_NIT: '' }).INVOICE_ISSUER_NIT).toBeUndefined();
  });

  it.each([
    [{ INVOICE_PROVIDER: 'factus' }],
    [{ INVOICE_VAT_RATE_PCT: 'abc' }],
    [{ INVOICE_VAT_RATE_PCT: '101' }],
    [{ INVOICE_VAT_RATE_PCT: '19.123' }],
    [{ INVOICE_ISSUER_NIT: '90012345A' }],
    [{ INVOICE_ISSUER_CHECK_DIGIT: '12' }],
  ])('rejects %j', (input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it('accepts a valid issuer and a decimal rate', () => {
    const r = schema.parse({
      INVOICE_ISSUER_NIT: '900123456',
      INVOICE_ISSUER_CHECK_DIGIT: '7',
      INVOICE_VAT_RATE_PCT: '19.5',
    });
    expect(r.INVOICE_VAT_RATE_PCT).toBe('19.5');
  });
});
