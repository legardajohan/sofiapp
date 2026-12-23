import { COMPANY_ROLES, type CompanyRole, type UserRole } from '@sofiapp/shared/auth';
import {
  USER_HAS_DEPENDENCIES_CODE,
  type CreateUserBody,
  type DeleteUserBody,
  type MoveConversations,
  type MoveTeam,
  type SeatMetricDTO,
  type SeatUsageDTO,
  type SetUserStateBody,
  type UpdateUserBody,
  type UserActionsDTO,
  type UserDependenciesDTO,
} from '@sofiapp/shared/users';
import type { Document, Types } from 'mongoose';

/** MOB-03: alias of the shared `UserRole` (legacy name kept in the API code). */
export type UserRol = UserRole;

/**
 * Roles dentro de una empresa (AUTH-04, ADR 0017). Jerarquía: administrador > coordinador > asesor.
 * Fuente única: Zod, Mongoose y el frontend leen de aquí (el frontend tiene su gemelo).
 */
export const ROLES_EMPRESA = COMPANY_ROLES;
export type RolEmpresa = CompanyRole;

/**
 * Subroles de AUTH-02, ya retirados. Solo los leen la migración y la traducción de los JWT que se
 * emitieron antes del despliegue (`user.rol-empresa.ts`).
 */
export const SUBROLES_LEGADOS = ['director', 'manager', 'coordinator', 'secretary'] as const;
export type SubrolLegado = (typeof SUBROLES_LEGADOS)[number];

/** Traducción subrol → rol de empresa. Sin subrol (el propietario) → `administrador`. */
export const MAPEO_SUBROL_LEGADO: Readonly<Record<SubrolLegado, RolEmpresa>> = {
  director: 'administrador',
  manager: 'administrador',
  coordinator: 'coordinador',
  secretary: 'asesor',
};

export interface IUser {
  tenantId: Types.ObjectId | null;
  nombre: string;
  email: string;
  passwordHash: string;
  rol: UserRol;
  /** Obligatorio cuando `rol === 'admin'`. El superadmin no pertenece a ninguna empresa. */
  rolEmpresa?: RolEmpresa;
  /** Coordinador del asesor (su equipo). Solo con `rolEmpresa === 'asesor'`; si no, `null`. */
  coordinadorId: Types.ObjectId | null;
  activo: boolean;
  /** Usuario principal (AUTH-05): el que crea el superadmin al dar de alta la empresa. Uno por tenant. */
  esPrincipal: boolean;
  /** Administrador no principal que puede gestionar a otros administradores. Lo concede el principal. */
  puedeGestionarAdministradores: boolean;
  /** Borrado lógico (AUTH-05). Un eliminado siempre está además inactivo. */
  eliminado: boolean;
  eliminadoEn?: Date;
  eliminadoPor?: Types.ObjectId;
  /** Email antes de reescribirlo al eliminar (libera el original, ADR 0003). */
  emailOriginal?: string;
}

export interface IUserDocument extends IUser, Document {}

export interface IUserResponse {
  id: string;
  tenantId: string | null;
  nombre: string;
  email: string;
  rol: UserRol;
  rolEmpresa?: RolEmpresa;
  coordinadorId: string | null;
  activo: boolean;
  esPrincipal: boolean;
  puedeGestionarAdministradores: boolean;
  /** Presente cuando el documento lo trae (listados de gestión, AUTH-03). */
  createdAt?: string;
  /** Solo en `GET /manage` y `GET /:id`: lo que el actor puede hacer sobre este usuario (AUTH-05). */
  acciones?: IAccionesUsuario;
}

/** Acciones de gestión que el actor puede ejecutar sobre un usuario (AUTH-05, `user.permisos.ts`). */
export type IAccionesUsuario = UserActionsDTO;

/**
 * Actor de gestión: rol del token + flags leídos de BD en cada petición (`cargarActor`). El permiso
 * y la marca de principal no viajan en el JWT para que retirarlos tenga efecto inmediato.
 */
export interface IActorGestion {
  sub: string;
  rolEmpresa: RolEmpresa;
  esPrincipal: boolean;
  puedeGestionarAdministradores: boolean;
}

export type ICupoMetrica = SeatMetricDTO;

/** Uso de los límites de usuarios (AUTH-05, `GET /api/users/cupo`). */
export type ICupoUsuarios = SeatUsageDTO;

/** Datos del usuario principal que ve el superadmin (AUTH-05). */
export interface IPrincipalResponse {
  id: string;
  nombre: string;
  email: string;
}

// ── Gestión de usuarios (AUTH-03 / AUTH-04) ──────────────────────────────────────────────────

/** Qué hacer con las conversaciones asignadas al usuario que se desactiva. */
export type MoverConversaciones = MoveConversations;

/** Qué hacer con los asesores de un coordinador que se desactiva o deja de ser coordinador. */
export type MoverEquipo = MoveTeam;

// MOB-18: the bodies are aliases of `@sofiapp/shared/users` (derived from its Zod schemas).
export type CreateUserDTO = CreateUserBody;
export type UpdateUserDTO = UpdateUserBody;
/** Qué hacer con lo pendiente del usuario que se elimina (mismas opciones que al desactivar). */
export type DeleteUserDTO = DeleteUserBody;
export type SetUserEstadoDTO = SetUserStateBody;

export interface IManageUsersQuery {
  /** `undefined` = activos e inactivos. */
  activo?: boolean;
  rolEmpresa?: RolEmpresa;
  /** Id de un coordinador, o `'ninguno'` para los asesores sin coordinador. */
  coordinadorId?: string;
  q?: string;
}

/** `code` del 409 que pide resolver conversaciones y/o equipo antes de desactivar o degradar. */
export const USER_HAS_DEPENDENCIES = USER_HAS_DEPENDENCIES_CODE;

export type IDependenciasUsuario = UserDependenciesDTO;
