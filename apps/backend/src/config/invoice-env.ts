import { z } from 'zod';

// HU-BILL-07: DIAN invoice provider, issuer data and VAT regime. Kept in its own module so tests can
// validate the shape without importing `env.ts`, which parses `process.env` on import.

/** An empty variable (`INVOICE_ISSUER_NIT=`) is treated as not set. */
const optionalText = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

export const invoiceEnvShape = {
  INVOICE_PROVIDER: z.enum(['manual']).default('manual'),
  INVOICE_ISSUER_LEGAL_NAME: z.string().trim().min(1).max(200).default('SofiApp'),
  INVOICE_ISSUER_NIT: optionalText(z.string().regex(/^\d{5,15}$/)),
  INVOICE_ISSUER_CHECK_DIGIT: optionalText(z.string().regex(/^\d$/)),
  INVOICE_ISSUER_ADDRESS: optionalText(z.string().trim().max(200)),
  INVOICE_ISSUER_CITY: optionalText(z.string().trim().max(100)),
  INVOICE_ISSUER_EMAIL: optionalText(z.string().email()),
  // VAT is always INCLUDED in the charged price: the rate only splits it into base + VAT.
  INVOICE_VAT_RATE_PCT: z
    .string()
    .regex(/^\d{1,3}(\.\d{1,2})?$/)
    .refine((v) => Number(v) <= 100, 'La tarifa de IVA no puede superar 100.') // comparison only
    .default('19'),
} as const;
