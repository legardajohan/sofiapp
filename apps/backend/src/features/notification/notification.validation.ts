import { z } from 'zod';
import { listNotificationsQuerySchema } from '@sofiapp/shared/notifications';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'ID inválido.');
// No hace falta `.optional()`: `validate.middleware` normaliza `req.body ?? {}` antes de parsear.
const empty = z.object({});

export const listNotificationsSchema = z.object({
  body: empty,
  params: empty,
  query: listNotificationsQuerySchema,
});

/** MOB-10: the count takes no input; validated like every other route of the feature. */
export const unreadCountSchema = z.object({
  body: empty,
  params: empty,
  query: empty,
});

export const readOneSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: empty,
});

export const readAllSchema = z.object({
  body: empty,
  params: empty,
  query: empty,
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsSchema>['query'];
