import { z } from 'zod';
import { COMPANY_ROLES, type CompanyRole, type UserRole } from '../auth/roles.js';

/**
 * Users management (AUTH-03..06), shared by the API, the web and the mobile app (MOB-18).
 * Field names are legacy Spanish (root rule 8): they are the API contract.
 */

/** `code` of the 409 that asks what to do with conversations and/or team before retiring someone. */
export const USER_HAS_DEPENDENCIES_CODE = 'USER_HAS_DEPENDENCIES';

/** Quota metrics a users write can hit (`429 USAGE_LIMIT` carries one of them in `metric`). */
export const SEAT_METRICS = ['usuarios', 'administradores'] as const;
export type SeatMetric = (typeof SEAT_METRICS)[number];

const objectId = z.string().length(24).regex(/^[0-9a-f]{24}$/i, 'ID inválido');

const nombre = z.string().trim().min(2, 'El nombre es muy corto.').max(100);
const email = z.string().trim().toLowerCase().email('Email inválido.').max(254);
const password = z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128);
const companyRole = z.enum(COMPANY_ROLES);
const coordinatorId = objectId.nullable();

/** Where the advisors of a coordinator go when the coordinator leaves or changes role. */
export const moveTeamSchema = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('reasignar'), coordinadorDestinoId: objectId }).strict(),
  z.object({ accion: z.literal('liberar') }).strict(),
]);

/** Where the assigned conversations of someone who leaves go. */
export const moveConversationsSchema = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('reasignar'), destinoId: objectId }).strict(),
  z.object({ accion: z.literal('desasignar') }).strict(),
]);

// `.strict()`: `tenantId`, `rol` or `activo` in a body are a 400, never silently ignored.
export const createUserBodySchema = z
  .object({
    nombre,
    email,
    password,
    rolEmpresa: companyRole,
    coordinadorId: coordinatorId.optional(),
    puedeGestionarAdministradores: z.boolean().optional(),
  })
  .strict()
  .refine((b) => !b.coordinadorId || b.rolEmpresa === 'asesor', {
    message: 'Solo un asesor puede tener coordinador.',
    path: ['coordinadorId'],
  })
  .refine((b) => !b.puedeGestionarAdministradores || b.rolEmpresa === 'administrador', {
    message: 'Solo un Administrador puede gestionar a otros administradores.',
    path: ['puedeGestionarAdministradores'],
  });

export const updateUserBodySchema = z
  .object({
    nombre: nombre.optional(),
    email: email.optional(),
    rolEmpresa: companyRole.optional(),
    coordinadorId: coordinatorId.optional(),
    puedeGestionarAdministradores: z.boolean().optional(),
    equipo: moveTeamSchema.optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).some((k) => k !== 'equipo'), 'Indica al menos un campo a modificar.');

export const setUserStateBodySchema = z
  .object({
    activo: z.boolean(),
    conversaciones: moveConversationsSchema.optional(),
    equipo: moveTeamSchema.optional(),
  })
  .strict();

export const resetUserPasswordBodySchema = z.object({ password }).strict();

/** Deleting (logical) resolves what is pending exactly like deactivating. */
export const deleteUserBodySchema = z
  .object({ conversaciones: moveConversationsSchema.optional(), equipo: moveTeamSchema.optional() })
  .strict();

export type MoveTeam = z.infer<typeof moveTeamSchema>;
export type MoveConversations = z.infer<typeof moveConversationsSchema>;
export type CreateUserBody = z.infer<typeof createUserBodySchema>;
export type UpdateUserBody = z.infer<typeof updateUserBodySchema>;
export type SetUserStateBody = z.infer<typeof setUserStateBodySchema>;
export type ResetUserPasswordBody = z.infer<typeof resetUserPasswordBodySchema>;
export type DeleteUserBody = z.infer<typeof deleteUserBodySchema>;

/** What the viewer may do on a user. Computed by the backend (`user.permisos.ts`); never rebuilt. */
export interface UserActionsDTO {
  editar: boolean;
  contrasena: boolean;
  estado: boolean;
  eliminar: boolean;
}

export interface ManagedUserDTO {
  id: string;
  tenantId: string | null;
  nombre: string;
  email: string;
  rol: UserRole;
  rolEmpresa?: CompanyRole;
  coordinadorId: string | null;
  activo: boolean;
  esPrincipal: boolean;
  puedeGestionarAdministradores: boolean;
  createdAt?: string;
  /** Only in management reads (`GET /users/manage`, `GET /users/:id`). */
  acciones?: UserActionsDTO;
}

export interface SeatMetricDTO {
  usado: number;
  /** `null` = no limit. */
  limite: number | null;
}

/** `GET /api/users/cupo`. */
export interface SeatUsageDTO {
  usuarios: SeatMetricDTO;
  administradores: SeatMetricDTO;
}

/** `activo` as the API reads it: `'todos'` = active and inactive. */
export type UserStateFilter = 'true' | 'false' | 'todos';

/** Query of `GET /api/users/manage`. `coordinadorId: 'ninguno'` = advisors without a coordinator. */
export interface ManageUsersFilters {
  activo?: UserStateFilter;
  rolEmpresa?: CompanyRole;
  coordinadorId?: string;
  q?: string;
}

/** What is pending on someone being retired (body of the 409). */
export interface UserDependenciesDTO {
  asignadas: number;
  flujos: number;
  asesores: number;
}
