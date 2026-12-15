import { z } from 'zod';
import { ESTADOS_COMERCIALES } from './inbox.types.js';
import { searchTextSchema } from '../leads/leads.schemas.js';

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
  /** Free text: contact name or phone (MOB-14 D3). The API escapes it before querying. */
  q: searchTextSchema.optional(),
});

export const threadQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
  /** Pages backwards: the `limit` messages before this one (MOB-06 D2). Ignores `page`. */
  before: objectId.optional(),
});

export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>;
export type ThreadQueryParams = z.infer<typeof threadQuerySchema>;

// ─── Bodies of sends and conversation actions (MOB-07) ───────────────────────────────────────────
// Legacy Spanish field names (`texto`, `asignadoA`, `parametros`…) are the API contract; renaming
// them is its own spec (rule 8).

export const replyBodySchema = z.object({ texto: z.string().min(1).max(4096) });

export const tagsBodySchema = z.object({ tagIds: z.array(objectId).max(20) });

export const assignBodySchema = z.object({ asignadoA: objectId.nullable() });

/** Same rules the API had before MOB-07 (HT-WA-04), so no client breaks. */
export const templateSendBodySchema = z.object({
  clienteId: z.string().min(1),
  templateId: z.string().regex(/^[0-9a-f]{24}$/i, 'ID inválido'),
  parametros: z.array(z.string()).default([]),
  /** Replacement header image uploaded with `POST /templates/media`; without it, the default one. */
  imagenHeaderUploadId: z.string().regex(/^[0-9a-f]{24}$/i, 'ID inválido').optional(),
});

export const MESSAGE_REPORT_REASONS = ['offensive', 'incorrect'] as const;
export const MESSAGE_REPORT_STATUSES = ['open', 'reviewed'] as const;

export const messageReportBodySchema = z.object({
  reason: z.enum(MESSAGE_REPORT_REASONS),
  comment: z.string().trim().max(500).optional(),
});

/** `Idempotency-Key` header of the sends (MOB-07, ADR 0027 D11): a client-generated UUID. */
export const idempotencyKeySchema = z.string().uuid('Idempotency-Key inválida.');

export type ReplyBody = z.infer<typeof replyBodySchema>;
export type TagsBody = z.infer<typeof tagsBodySchema>;
export type AssignBody = z.infer<typeof assignBodySchema>;
export type TemplateSendBody = z.input<typeof templateSendBodySchema>;
export type MessageReportBody = z.infer<typeof messageReportBodySchema>;
export type MessageReportReason = (typeof MESSAGE_REPORT_REASONS)[number];
export type MessageReportStatus = (typeof MESSAGE_REPORT_STATUSES)[number];
