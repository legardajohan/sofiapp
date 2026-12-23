import { z } from 'zod';

/** `GET /api/notifications` query. The API composes it in its `validation`; the clients page with it. */
export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
