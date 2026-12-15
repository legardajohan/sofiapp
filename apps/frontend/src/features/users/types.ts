// MOB-18: the contracts live in `@sofiapp/shared/users`; the web keeps its names as aliases.
import type {
  CreateUserBody,
  DeleteUserBody,
  ManagedUserDTO,
  ManageUsersFilters as SharedManageUsersFilters,
  MoveConversations,
  MoveTeam,
  SeatUsageDTO,
  SetUserStateBody,
  UpdateUserBody,
  UserActionsDTO,
  UserDependenciesDTO,
  UserStateFilter,
} from '@sofiapp/shared/users';

/** `acciones` solo llega en la gestión: qué puede hacer quien mira sobre esta persona (backend). */
export type UserDTO = ManagedUserDTO;
export type AccionesUsuario = UserActionsDTO;

/** Uso de los puestos. `limite: null` = sin límite. */
export type CupoUsuarios = SeatUsageDTO;

// ── Gestión de usuarios (AUTH-03 / AUTH-04) ──────────────────────────────────────────────────

export type FiltroEstado = UserStateFilter;

/** La web siempre manda el estado. `coordinadorId: 'ninguno'` = asesores sin coordinador. */
export type ManageUsersFilters = SharedManageUsersFilters & { activo: FiltroEstado };

export type CreateUserPayload = CreateUserBody;
/** Qué hacer con los asesores de un coordinador que se desactiva o deja de serlo. */
export type MoverEquipo = MoveTeam;
export type UpdateUserPayload = UpdateUserBody;
export type MoverConversaciones = MoveConversations;
export type SetUserEstadoPayload = SetUserStateBody;

/** Eliminar (borrado lógico, AUTH-05) resuelve lo pendiente igual que la desactivación. */
export type DeleteUserPayload = DeleteUserBody;

/**
 * Lo que pide resolver el 409 antes de desactivar o de cambiar el rol de un coordinador:
 * conversaciones asignadas (y flujos que lo nombran) y asesores a su cargo.
 */
export type DependenciasUsuario = UserDependenciesDTO;
