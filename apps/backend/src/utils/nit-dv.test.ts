import { describe, it, expect } from 'vitest';
import { calculateNitCheckDigit, isCheckDigitValid } from './nit-dv.js';

// Public NITs with their official check digit.
const VECTORS: ReadonlyArray<[string, string]> = [
  ['800197268', '4'], // DIAN
  ['890903938', '8'], // Bancolombia
  ['860002964', '4'], // Banco de Bogotá
  ['899999068', '1'], // Ecopetrol
];

describe('nit-dv', () => {
  it.each(VECTORS)('NIT %s → check digit %s', (nit, checkDigit) => {
    expect(calculateNitCheckDigit(nit)).toBe(checkDigit);
    expect(isCheckDigitValid(nit, checkDigit)).toBe(true);
  });

  it('rejects a wrong check digit', () => {
    expect(isCheckDigitValid('800197268', '5')).toBe(false);
  });

  it('rejects non-numeric input', () => {
    expect(isCheckDigitValid('80019726X', '4')).toBe(false);
    expect(isCheckDigitValid('800197268', 'x')).toBe(false);
    expect(() => calculateNitCheckDigit('abc')).toThrow();
  });
});
