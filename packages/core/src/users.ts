import type { CompanyRole } from '@sofiapp/shared/auth';
import type {
  ManageUsersFilters,
  SeatMetric,
  SeatMetricDTO,
  UserActionsDTO,
  UserDependenciesDTO,
} from '@sofiapp/shared/users';

/**
 * MOB-18 — Users management, pure presentation logic. What the viewer may do on each user is NOT
 * decided here: it comes in `acciones`, computed by the API (`user.permisos.ts`).
 * No plan, price or payment wording anywhere (ADR 0027 D6).
 */

const SEAT_TITLE: Readonly<Record<SeatMetric, string>> = {
  usuarios: 'Usuarios activos',
  administradores: 'Administradores',
};

/** «Usuarios activos: 3 de 5»; without a limit, only the count. */
export function seatLabel(metric: SeatMetric, seat: SeatMetricDTO): string {
  const title = SEAT_TITLE[metric];
  return seat.limite === null ? `${title}: ${seat.usado}` : `${title}: ${seat.usado} de ${seat.limite}`;
}

export function isSeatFull(seat: SeatMetricDTO): boolean {
  return seat.limite !== null && seat.usado >= seat.limite;
}

/** Neutral text for a `429 USAGE_LIMIT` on users: how to free a seat, never a plan or an upgrade. */
export const SEAT_LIMIT_MESSAGE: Readonly<Record<SeatMetric, string>> = {
  usuarios:
    'Llegaste al límite de usuarios activos. Desactiva o elimina a alguien para dar de alta a otra persona.',
  administradores:
    'Llegaste al límite de administradores. Cambia el rol de uno o desactívalo para dar de alta a otro.',
};

export function isSeatMetric(value: unknown): value is SeatMetric {
  return value === 'usuarios' || value === 'administradores';
}

export function seatLimitMessage(metric: SeatMetric): string {
  return SEAT_LIMIT_MESSAGE[metric];
}

/** The fields of a managed user these helpers read (legacy field names). */
export interface IManagedUserLike {
  id: string;
  nombre: string;
  activo: boolean;
  rolEmpresa?: CompanyRole;
  esPrincipal: boolean;
  acciones?: UserActionsDTO;
}

export interface ManagedUserSection<TUser extends IManagedUserLike> {
  key: CompanyRole;
  label: string;
  users: TUser[];
}

const ROLE_ORDER: readonly CompanyRole[] = ['administrador', 'coordinador', 'asesor'];

const ROLE_SECTION_LABEL: Readonly<Record<CompanyRole, string>> = {
  administrador: 'Administradores',
  coordinador: 'Coordinadores',
  asesor: 'Asesores',
};

/**
 * Management list by role. Unlike `groupByRole` (selectors), inactive users stay in their role
 * section, after the active ones: the list is where they are reactivated. Principal first.
 */
export function userSectionsByRole<TUser extends IManagedUserLike>(
  users: readonly TUser[],
): ManagedUserSection<TUser>[] {
  return ROLE_ORDER.map((role) => ({
    key: role,
    label: ROLE_SECTION_LABEL[role],
    users: users
      .filter((u) => (u.rolEmpresa ?? 'asesor') === role)
      .sort(
        (a, b) =>
          Number(b.esPrincipal) - Number(a.esPrincipal) ||
          Number(b.activo) - Number(a.activo) ||
          a.nombre.localeCompare(b.nombre, 'es'),
      ),
  })).filter((s) => s.users.length > 0);
}

export type UserAction = 'edit' | 'changeRole' | 'resetPassword' | 'deactivate' | 'reactivate' | 'delete';

/**
 * The actions offered on a row, straight from `acciones` (never recomputed). `editar` covers the
 * data and the role; `estado` is deactivate or reactivate depending on the current state.
 */
export function rowActions(user: Pick<IManagedUserLike, 'activo' | 'acciones'>): UserAction[] {
  const a = user.acciones;
  if (!a) return [];
  const out: UserAction[] = [];
  if (a.editar) out.push('edit', 'changeRole');
  if (a.contrasena) out.push('resetPassword');
  if (a.estado) out.push(user.activo ? 'deactivate' : 'reactivate');
  if (a.eliminar) out.push('delete');
  return out;
}

export type CoordinatorScope = 'all' | 'mine' | 'unassigned';

export const COORDINATOR_SCOPE_LABEL: Readonly<Record<CoordinatorScope, string>> = {
  all: 'Mi equipo y sin coordinador',
  mine: 'Solo mi equipo',
  unassigned: 'Solo sin coordinador',
};

/** `coordinadorId` of the list query for the coordinator's scope (the API already trims the rest). */
export function coordinatorScopeFilter(
  scope: CoordinatorScope,
  selfId: string,
): Pick<ManageUsersFilters, 'coordinadorId'> {
  if (scope === 'mine') return { coordinadorId: selfId };
  if (scope === 'unassigned') return { coordinadorId: 'ninguno' };
  return {};
}

/** What a retirement must resolve before the API accepts it (from the body of the 409). */
export function retireNeeds(dependencies: UserDependenciesDTO): { conversations: boolean; team: boolean } {
  return { conversations: dependencies.asignadas > 0, team: dependencies.asesores > 0 };
}

/** «3 conversaciones asignadas» / «1 asesor a cargo» — what the 409 dialog is resolving. */
export function dependenciesSummary(dependencies: UserDependenciesDTO): string[] {
  const lines: string[] = [];
  const { asignadas, asesores } = dependencies;
  if (asignadas > 0) {
    lines.push(`${asignadas} ${asignadas === 1 ? 'conversación asignada' : 'conversaciones asignadas'}`);
  }
  if (asesores > 0) lines.push(`${asesores} ${asesores === 1 ? 'asesor a cargo' : 'asesores a cargo'}`);
  return lines;
}

/** Same notice as the web: flows that name this person leave those conversations unassigned. */
export function flowsNotice(flows: number): string | null {
  if (flows <= 0) return null;
  return `También aparece en ${flows} ${flows === 1 ? 'flujo' : 'flujos'}. Esos pasos dejarán la conversación sin asignar hasta que edites el flujo.`;
}
