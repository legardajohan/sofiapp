import { z } from 'zod';
import {
  assignBodySchema,
  conversationListQuerySchema,
  replyBodySchema,
  tagsBodySchema,
  threadQuerySchema,
} from '@sofiapp/shared/inbox';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'ID inválido.');
// No hace falta `.optional()`: `validate.middleware` normaliza `req.body ?? {}` antes de parsear,
// que es donde se resolvió el cambio de Express 5 (deja `req.body` en `undefined` sin cuerpo).
const empty = z.object({});

export const listConversationsSchema = z.object({
  body: empty,
  params: empty,
  // MOB-06: the query lives in `@sofiapp/shared/inbox` so web and mobile send the same params.
  query: conversationListQuerySchema,
});

export const threadSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  // MOB-06 D2: optional `before` cursor; without it, the same offset paging as before.
  query: threadQuerySchema,
});

export const replySchema = z.object({
  // MOB-07: the body schemas live in `@sofiapp/shared/inbox`, shared with the web and mobile.
  body: replyBodySchema,
  params: z.object({ id: objectId }),
  query: empty,
});

export const readSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: empty,
});

/**
 * Vista unificada de la conversación (HU-IA-04). La única entrada es el `id`: el `tenantId` y el
 * rol que decide qué se devuelve salen del token, nunca del cliente.
 */
export const overviewSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: empty,
});

export const iaSchema = z.object({
  body: z.object({ habilitada: z.boolean() }),
  params: z.object({ id: objectId }),
  query: empty,
});

export const summarySchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: empty,
});

export const assignSchema = z.object({
  body: assignBodySchema,
  params: z.object({ id: objectId }),
  query: empty,
});

export const assignmentsSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  }),
});

/**
 * Aplicar la sugerencia de semáforo (HU-IA-05). SIN cuerpo a propósito: el destino es el que la IA
 * ya guardó en `semaforoIA`. Aceptar un slug del cliente convertiría esto en un segundo camino para
 * etiquetar a mano, que ya existe (`PATCH /:id/tags`) y con otra semántica.
 */
export const aplicarSemaforoSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: empty,
});

/** Bitácora de clasificaciones (HU-IA-05). Misma paginación que `assignmentsSchema`. */
export const classificationsSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  }),
});

// El PATCH reemplaza el conjunto completo: aplicar y quitar varias etiquetas es una sola
// operación. `[]` es válido y significa "sin etiquetas".
export const tagsSchema = z.object({
  body: tagsBodySchema,
  params: z.object({ id: objectId }),
  query: empty,
});

export type ListConversationsQuery = z.infer<typeof listConversationsSchema>['query'];
export type TagsBody = z.infer<typeof tagsSchema>['body'];
export type ThreadQuery = z.infer<typeof threadSchema>['query'];
export type ReplyBody = z.infer<typeof replySchema>['body'];
export type IaBody = z.infer<typeof iaSchema>['body'];
export type AssignBody = z.infer<typeof assignSchema>['body'];
export type AssignmentsQuery = z.infer<typeof assignmentsSchema>['query'];
export type ClassificationsQuery = z.infer<typeof classificationsSchema>['query'];

/**
 * Envío de media (HU-OMNI-06). El archivo NO se valida aquí: multer lo deja en `req.file` como
 * `Buffer` y Zod no lo modela. El tipo y el tamaño los comprueba `media.service` contra
 * `LIMITES_MEDIA`, que es donde vive la regla.
 */
export const replyMediaSchema = z.object({
  body: z.object({
    texto: z
      .string()
      .trim()
      .max(1024, 'El pie de foto no puede pasar de 1024 caracteres.')
      .optional(),
  }),
  params: z.object({ id: objectId }),
  query: empty,
});

/**
 * Nota de voz (HU-OMNI-07). Igual que en `replyMediaSchema`, la grabación la deja multer en
 * `req.file` y Zod no la modela. `duracionSegundos` es solo la **pista** del navegador: la duración
 * que se persiste y contra la que se aplica el límite la mide el servidor al transcodificar.
 */
export const replyAudioSchema = z.object({
  body: z.object({
    duracionSegundos: z.coerce.number().positive().max(3600).optional(),
  }),
  params: z.object({ id: objectId }),
  query: empty,
});

/** Límite de grabación del tenant del token (HU-OMNI-07). Sin entrada: el tenant sale del JWT. */
/** `GET /api/conversations/unread-count` (MOB-08): no input; user and tenant come from the token. */
export const unreadCountSchema = z.object({
  body: empty,
  params: empty,
  query: empty,
});

export const configAudioSchema = z.object({
  body: empty,
  params: empty,
  query: empty,
});

export type ReplyAudioBody = z.infer<typeof replyAudioSchema>['body'];
