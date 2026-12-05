import { describe, expect, it } from 'vitest';
import { brandFromBin, mapPaymentSourceStatus, normalizeBrand } from './wompi.payment-source.js';

describe('HU-BILL-04 — brandFromBin', () => {
  it.each([
    ['424242', 'VISA'],
    ['411111', 'VISA'],
    ['510000', 'MASTERCARD'],
    ['555555', 'MASTERCARD'],
    ['222100', 'MASTERCARD'],
    ['272099', 'MASTERCARD'],
    ['272100', null],
    ['222099', null],
    ['378282', null],
    ['340000', null],
    ['601100', null],
  ] as const)('%s → %s', (bin, brand) => {
    expect(brandFromBin(bin)).toBe(brand);
  });

  it('missing or malformed BIN → null', () => {
    expect(brandFromBin(null)).toBeNull();
    expect(brandFromBin('4x')).toBeNull();
  });
});

describe('HU-BILL-04 — normalizeBrand and mapPaymentSourceStatus', () => {
  it('accepts Visa and Mastercard spellings only', () => {
    expect(normalizeBrand('Visa')).toBe('VISA');
    expect(normalizeBrand('MASTER_CARD')).toBe('MASTERCARD');
    expect(normalizeBrand('AMEX')).toBeNull();
    expect(normalizeBrand(null)).toBeNull();
  });

  it('maps the five known statuses; anything else → null', () => {
    for (const s of ['AVAILABLE', 'PENDING', 'DECLINED', 'ERROR', 'VOIDED']) {
      expect(mapPaymentSourceStatus(s)).toBe(s);
    }
    expect(mapPaymentSourceStatus('NEW')).toBeNull();
  });
});
