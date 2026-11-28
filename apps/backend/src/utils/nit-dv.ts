/**
 * NIT (Colombian tax id) check digit, modulus 11 with the DIAN weights (HU-BILL-02).
 * The same rule lives in `apps/frontend/src/features/billing/lib/nit-check-digit.ts` for inline
 * validation; the backend is the one that decides.
 */
const DIAN_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const;

/** Digits only, 1 to 15. Returns the check digit (one digit) or throws if the NIT is not numeric. */
export function calculateNitCheckDigit(nit: string): string {
  if (!/^\d{1,15}$/.test(nit)) throw new Error('NIT must have between 1 and 15 digits');
  let sum = 0;
  for (let i = 0; i < nit.length; i += 1) {
    const digit = Number(nit[nit.length - 1 - i]);
    sum += digit * (DIAN_WEIGHTS[i] as number);
  }
  const remainder = sum % 11;
  return String(remainder > 1 ? 11 - remainder : remainder);
}

export function isCheckDigitValid(nit: string, checkDigit: string): boolean {
  if (!/^\d{1,15}$/.test(nit) || !/^\d$/.test(checkDigit)) return false;
  return calculateNitCheckDigit(nit) === checkDigit;
}
