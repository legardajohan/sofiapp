/**
 * NIT check digit (modulus 11, DIAN weights). Same rule as `apps/backend/src/utils/nit-dv.ts`:
 * here it only warns inline; the backend decides.
 */
const DIAN_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const;

/** `null` unless the NIT is 1 to 15 digits. */
export function calculateNitCheckDigit(nit: string): string | null {
  if (!/^\d{1,15}$/.test(nit)) return null;
  let sum = 0;
  for (let i = 0; i < nit.length; i += 1) {
    sum += Number(nit[nit.length - 1 - i]) * (DIAN_WEIGHTS[i] as number);
  }
  const remainder = sum % 11;
  return String(remainder > 1 ? 11 - remainder : remainder);
}

export function isCheckDigitValid(nit: string, checkDigit: string): boolean {
  return /^\d$/.test(checkDigit) && calculateNitCheckDigit(nit) === checkDigit;
}
