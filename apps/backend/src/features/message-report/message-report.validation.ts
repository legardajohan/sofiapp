import { z } from 'zod';
import { MESSAGE_REPORT_STATUSES, messageReportBodySchema } from '@sofiapp/shared/inbox';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'ID inválido.');
const empty = z.object({});

export const reportMessageSchema = z.object({
  body: messageReportBodySchema,
  params: z.object({ id: objectId }),
  query: empty,
});

export const listMessageReportsSchema = z.object({
  body: empty,
  params: empty,
  query: z.object({
    status: z.enum(MESSAGE_REPORT_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const reviewMessageReportSchema = z.object({
  // Only one move exists today: an open report becomes reviewed.
  body: z.object({ status: z.literal('reviewed') }),
  params: z.object({ id: objectId }),
  query: empty,
});
