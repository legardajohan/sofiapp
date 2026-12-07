import { z } from 'zod';
import { FISCAL_DOCUMENT_TYPES, PERIODOS_COBRO, TAX_RESPONSIBILITIES } from '@sofiapp/shared';
import { objectIdSchema } from '../../utils/validation.js';
import { isCheckDigitValid } from '../../utils/nit-dv.js';

/** `SOFI-` + 24 base32 characters (RFC 4648, no padding). 120 bits from `randomBytes`. */
export const REFERENCIA_REGEX = /^SOFI-[A-Z2-7]{24}$/;

/** For `GET /api/billing/attempts/:reference` (HU-BILL-02). */
export const referenceParamSchema = z.object({
  params: z.object({ reference: z.string().regex(REFERENCIA_REGEX) }),
});

/** GET routes without input: anything extra in query/body is ignored (`tenantId` never comes from there). */
export const emptySchema = z.object({ body: z.object({}), query: z.object({}) });

const text = (max: number): z.ZodString => z.string().trim().min(1).max(max);

const fiscalProfileBase = z
  .object({
    documentType: z.enum(FISCAL_DOCUMENT_TYPES),
    documentNumber: z.string().trim().min(1).max(20),
    checkDigit: z
      .string()
      .regex(/^\d$/, 'El DV es un solo dígito')
      .nullish(),
    legalName: text(200),
    billingEmail: z.string().trim().toLowerCase().email().max(200),
    phone: z.string().trim().min(7).max(20),
    address: text(200),
    state: text(100),
    city: text(100),
    taxResponsibilities: z
      .array(z.enum(TAX_RESPONSIBILITIES))
      .min(1, 'Elige al menos una responsabilidad fiscal')
      .max(TAX_RESPONSIBILITIES.length),
  })
  .strict();

type FiscalProfileInput = z.infer<typeof fiscalProfileBase>;

/** NIT requires a valid check digit; any other document type must not carry one. */
function validateCheckDigitByType(b: FiscalProfileInput, ctx: z.RefinementCtx): void {
  const doc = b.documentNumber;
  if (b.documentType === 'NIT') {
    if (!/^\d{1,15}$/.test(doc)) {
      ctx.addIssue({
        code: 'custom',
        path: ['documentNumber'],
        message: 'El NIT solo lleva dígitos (sin puntos ni DV)',
      });
      return;
    }
    if (b.checkDigit === null || b.checkDigit === undefined) {
      ctx.addIssue({ code: 'custom', path: ['checkDigit'], message: 'El NIT requiere dígito de verificación' });
    } else if (!isCheckDigitValid(doc, b.checkDigit)) {
      ctx.addIssue({ code: 'custom', path: ['checkDigit'], message: 'El dígito de verificación no coincide' });
    }
    return;
  }
  if (b.checkDigit !== null && b.checkDigit !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['checkDigit'], message: 'Solo el NIT lleva dígito de verificación' });
  }
  if (b.documentType === 'CC' && !/^\d{4,15}$/.test(doc)) {
    ctx.addIssue({ code: 'custom', path: ['documentNumber'], message: 'La cédula solo lleva dígitos' });
  }
  if ((b.documentType === 'CE' || b.documentType === 'PP') && !/^[A-Za-z0-9]{4,20}$/.test(doc)) {
    ctx.addIssue({
      code: 'custom',
      path: ['documentNumber'],
      message: 'El documento es alfanumérico (4 a 20 caracteres)',
    });
  }
}

export const fiscalProfileSchema = z.object({
  body: fiscalProfileBase.superRefine(validateCheckDigitByType).transform((b) => ({
    ...b,
    checkDigit: b.checkDigit ?? null,
    taxResponsibilities: [...new Set(b.taxResponsibilities)],
  })),
});

/** The amount never comes from the client: any extra key (`amountInCents`, `precio`…) → 400. */
export const createAttemptSchema = z.object({
  body: z
    .object({
      planId: objectIdSchema,
      period: z.enum(PERIODOS_COBRO),
      acceptances: z
        .object({
          sofiTermsVersion: z.string().min(1),
          dataPolicyVersion: z.string().min(1),
        })
        .strict(), // a Wompi token here is a 400 (ADR 0024 §6)
    })
    .strict(),
});

export const listPaymentsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

// ─── HU-BILL-04 ──────────────────────────────────────────────────────────────────────

/** Wompi's single-use card token. Its environment is checked again in the service. */
export const CARD_TOKEN_REGEX = /^tok_(test|prod)_[A-Za-z0-9_-]{1,120}$/;

export const savePaymentMethodSchema = z.object({
  body: z
    .object({
      cardToken: z.string().regex(CARD_TOKEN_REGEX),
      recurringAuthorizationVersion: z.string().min(1).max(40),
    })
    .strict(),
  query: z.object({}),
});

export const autoRenewSchema = z.object({
  body: z.object({ enabled: z.boolean() }).strict(),
  query: z.object({}),
});
