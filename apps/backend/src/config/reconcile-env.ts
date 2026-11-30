import { z } from 'zod';

// HT-PAY-03 (D6): sweep cadence and the age from which a PENDIENTE payment is checked on Wompi.
// Checkout expiry is NOT here: each payment stores its own `expiraEn` (BILLING_CHECKOUT_TTL_MIN).
// Kept in its own module so tests can validate the shape without importing `env.ts`, which parses
// `process.env` on import.
export const reconcileEnvShape = {
  PAYMENTS_RECONCILE_EVERY_MINUTES: z.coerce.number().int().min(1).max(60).default(5),
  PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
} as const;
