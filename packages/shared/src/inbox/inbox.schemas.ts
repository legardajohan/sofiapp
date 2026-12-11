import { z } from 'zod';
import { ESTADOS_COMERCIALES } from './inbox.types.js';

// Query schemas of the inbox and the thread (MOB-06). The API composes them in its `validation`
// (`z.object({ body, params, query })`); the clients send the same params.

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'ID inválido.');

export const conversationListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  filtro: z.enum(['todos', 'mios', 'sin_asignar', 'sofi']).default('todos'),
  asignadoA: z.union([objectId, z.literal('sin_asignar')]).optional(),
  estado: z.enum(ESTADOS_COMERCIALES).optional(),
  etiqueta: objectId.optional(),
});

export const threadQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
  /** Pages backwards: the `limit` messages before this one (MOB-06 D2). Ignores `page`. */
  before: objectId.optional(),
});

export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>;
export type ThreadQueryParams = z.infer<typeof threadQuerySchema>;
