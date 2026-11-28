import { z } from 'zod';
import { objectIdSchema } from '../../utils/validation.js';
import { INVOICE_FILE_KINDS } from './invoice.types.js';

export const listPendingInvoicesSchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    })
    .strict(),
});

export const invoiceDetailSchema = z.object({
  params: z.object({ tenantId: objectIdSchema, invoiceId: objectIdSchema }),
});

export const issueInvoiceSchema = z.object({
  params: z.object({ tenantId: objectIdSchema, invoiceId: objectIdSchema }),
  body: z
    .object({
      number: z
        .string()
        .transform((v) => v.replace(/\s+/g, '').toUpperCase())
        .pipe(z.string().regex(/^[A-Z0-9-]{1,20}$/, 'Número de factura inválido.')),
      cufe: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.string().regex(/^[a-f0-9]{96}$/, 'El CUFE debe tener 96 caracteres hexadecimales.')),
    })
    .strict(),
});

export const invoiceFileSchema = z.object({
  params: z.object({ invoiceId: objectIdSchema, kind: z.enum(INVOICE_FILE_KINDS) }),
});

export type IssueInvoiceInput = z.infer<typeof issueInvoiceSchema>['body'];
