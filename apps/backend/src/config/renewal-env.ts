import { z } from 'zod';

const LANDING_TERMS_URL = 'https://landing-page-sofiapp-final.vercel.app/#terminos';

// HU-BILL-04 (ADR 0026): automatic renewal and the recurring-charge authorization. Kept in its own
// module so tests can validate the shape without importing `env.ts`, which parses `process.env`.
export const renewalEnvShape = {
  RENEWAL_DAYS_BEFORE: z.coerce.number().int().min(1).max(15).default(3),
  RENEWAL_RETRY_AFTER_HOURS: z.coerce.number().int().min(1).max(72).default(24),
  LEGAL_RECURRING_URL: z.string().url().default(LANDING_TERMS_URL),
  LEGAL_RECURRING_VERSION: z.string().min(1).default('2026-12'),
  RATE_LIMIT_PAYMENT_METHOD_MAX: z.coerce.number().int().positive().default(5),
} as const;

/** The retry must fit inside the charge window: otherwise the cycle lapses before it runs. */
export function isRenewalRetryInsideWindow(e: {
  RENEWAL_DAYS_BEFORE: number;
  RENEWAL_RETRY_AFTER_HOURS: number;
}): boolean {
  return e.RENEWAL_RETRY_AFTER_HOURS < e.RENEWAL_DAYS_BEFORE * 24;
}
