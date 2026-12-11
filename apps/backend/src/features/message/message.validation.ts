import { z } from 'zod';
import { templateSendBodySchema } from '@sofiapp/shared/inbox';

export const sendSchema = z.object({
  body: z.object({
    clienteId: z.string().min(1),
    texto: z.string().min(1).max(4096),
  }),
  params: z.object({}),
  query: z.object({}),
});

export const sendTemplateSchema = z.object({
  // MOB-07: shared with the web and mobile (`@sofiapp/shared/inbox`). HT-WA-04: `imagenHeaderUploadId`
  // is a replacement image uploaded with `POST /templates/media`; without it, the default one.
  body: templateSendBodySchema,
});
