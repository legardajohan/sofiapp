import { z } from 'zod';
import {
  createUserBodySchema,
  deleteUserBodySchema,
  resetUserPasswordBodySchema,
  setUserStateBodySchema,
  updateUserBodySchema,
} from '@sofiapp/shared/users';
import { objectIdSchema } from '../../utils/validation.js';
import { ROLES_EMPRESA } from './user.types.js';

/**
 * Booleano de query string. **No** usar `z.coerce.boolean()`: es `Boolean(valor)`, y
 * `Boolean("false") === true` — `?activo=false` devolvía los activos (bug corregido en AUTH-03).
 */
const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

const idParams = z.object({ id: objectIdSchema });

const rolEmpresa = z.enum(ROLES_EMPRESA);

// Selector de asignación (HU-OMNI-02): contrato de siempre, admins activos del tenant.
export const listUsersSchema = z.object({
  body: z.object({}),
  params: z.object({}),
  query: z.object({
    activo: booleanQuery.optional().default('true'),
    rol: z.enum(['admin']).optional().default('admin'),
  }),
});

// ── Gestión (AUTH-03) ────────────────────────────────────────────────────────────────────────

export const manageUsersSchema = z.object({
  body: z.object({}),
  params: z.object({}),
  query: z.object({
    activo: z
      .enum(['true', 'false', 'todos'])
      .optional()
      .default('todos')
      .transform((v) => (v === 'todos' ? undefined : v === 'true')),
    rolEmpresa: rolEmpresa.optional(),
    coordinadorId: z.union([objectIdSchema, z.literal('ninguno')]).optional(),
    q: z.string().trim().max(100).optional(),
  }),
});

export const getUserSchema = z.object({
  body: z.object({}),
  params: idParams,
  query: z.object({}),
});

// Bodies come from `@sofiapp/shared/users` (MOB-18): same rules and messages for the API and the apps.
export const createUserSchema = z.object({
  body: createUserBodySchema,
  params: z.object({}),
  query: z.object({}),
});

export const updateUserSchema = z.object({
  body: updateUserBodySchema,
  params: idParams,
  query: z.object({}),
});

export const setUserEstadoSchema = z.object({
  body: setUserStateBodySchema,
  params: idParams,
  query: z.object({}),
});

export const resetUserPasswordSchema = z.object({
  body: resetUserPasswordBodySchema,
  params: idParams,
  query: z.object({}),
});

// AUTH-05: eliminar (borrado lógico) resuelve lo pendiente igual que la desactivación.
export const deleteUserSchema = z.object({
  body: deleteUserBodySchema,
  params: idParams,
  query: z.object({}),
});

// MOB-05: account deletion requests made from the mobile app.
export const listDeletionRequestsSchema = z.object({
  body: z.object({}),
  params: z.object({}),
  query: z.object({}),
});

export const dismissDeletionRequestSchema = z.object({
  body: z.object({}).strict(),
  params: idParams,
  query: z.object({}),
});

export const cupoUsuariosSchema = z.object({
  body: z.object({}),
  params: z.object({}),
  query: z.object({}),
});

export type ListUsersQuery =z.infer<typeof listUsersSchema>['query'];
export type ManageUsersQuery = z.infer<typeof manageUsersSchema>['query'];
export type CreateUserBody = z.infer<typeof createUserSchema>['body'];
export type UpdateUserBody = z.infer<typeof updateUserSchema>['body'];
export type SetUserEstadoBody = z.infer<typeof setUserEstadoSchema>['body'];
export type ResetUserPasswordBody = z.infer<typeof resetUserPasswordSchema>['body'];
export type DeleteUserBody = z.infer<typeof deleteUserSchema>['body'];
