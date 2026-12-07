import type { CompanyRole } from '@sofiapp/shared/auth';
import {
  etiquetaGrupo,
  grupoDeCoordinador,
  parsearGrupoQuery,
  perteneceAlGrupo,
  serializarGrupoQuery,
  type DestinoAsignacion,
  type GrupoUsuarios,
} from '@sofiapp/shared/groups';

/**
 * AUTH-06 — Grouping users by role for selectors and filters. Single presentation rule:
 * Administrators (the principal first) → Coordinators → Advisors, each section by name and, if
 * asked, the inactive ones at the end. Who belongs to a group for ASSIGNING is decided by the API.
 */

/** The fields of an API user these helpers read (legacy field names). */
export interface IGroupableUser {
  id: string;
  nombre: string;
  activo: boolean;
  rolEmpresa?: CompanyRole;
  esPrincipal: boolean;
  coordinadorId: string | null;
}

export interface UserSection<TUser extends IGroupableUser> {
  key: CompanyRole | 'inactive';
  label: string;
  users: TUser[];
}

const ORDER: readonly CompanyRole[] = ['administrador', 'coordinador', 'asesor'];

const SECTION_LABEL: Readonly<Record<CompanyRole, string>> = {
  administrador: 'Administradores',
  coordinador: 'Coordinadores',
  asesor: 'Asesores',
};

const byName = (a: IGroupableUser, b: IGroupableUser): number => a.nombre.localeCompare(b.nombre, 'es');

export function groupByRole<TUser extends IGroupableUser>(
  users: readonly TUser[],
  options: { includeInactive?: boolean } = {},
): UserSection<TUser>[] {
  const active = users.filter((u) => u.activo);
  const sections: UserSection<TUser>[] = ORDER.map((role) => ({
    key: role,
    label: SECTION_LABEL[role],
    users: active
      .filter((u) => (u.rolEmpresa ?? 'asesor') === role)
      .sort((a, b) => Number(b.esPrincipal) - Number(a.esPrincipal) || byName(a, b)),
  }));
  if (options.includeInactive) {
    sections.push({
      key: 'inactive',
      label: 'Inactivos',
      users: users.filter((u) => !u.activo).sort(byName),
    });
  }
  return sections.filter((s) => s.users.length > 0);
}

/** One sentence with the whole assignment target, to confirm the choice at a glance. */
export function describeAssignmentTarget(d: DestinoAsignacion, names: ReadonlyMap<string, string>): string {
  const fallback =
    d.reserva.tipo === 'cualquiera'
      ? 'si no hay nadie, a cualquier usuario activo'
      : d.reserva.tipo === 'sin_asignar'
        ? 'si no hay nadie, queda sin asignar'
        : `si no hay nadie, a ${etiquetaGrupo(d.reserva.grupo, names).toLowerCase()}`;
  if (d.modo === 'usuario') return `Siempre a ${names.get(d.usuarioId) ?? 'la persona elegida'}; ${fallback}.`;
  const who = etiquetaGrupo(d.grupo, names);
  const how =
    d.criterio === 'menor_carga'
      ? 'quien tenga menos conversaciones activas'
      : d.criterio === 'mas_ventas'
        ? 'quien tenga más ventas cerradas en los últimos 30 días'
        : 'el primero por nombre';
  return `${who}: ${how}${d.soloEnLinea ? ', solo entre quienes están en línea' : ''}; ${fallback}.`;
}

/** One option of the «role or group» filter: its serialized value (`?grupo=` syntax) and its group. */
export interface GroupOption {
  value: string;
  label: string;
  group: GrupoUsuarios;
}

/**
 * AUTH-06 — Options of the role filter, in the same order across the app: the roles (with
 * «Administradores excepto el principal») and then one «Grupo de [coordinator]» per coordinator,
 * which includes the coordinator and their advisors. «Todos» is added by each filter.
 */
export function groupOptions(users: readonly IGroupableUser[]): { roles: GroupOption[]; teams: GroupOption[] } {
  const roles: GrupoUsuarios[] = [
    { tipo: 'rol', rol: 'administrador' },
    { tipo: 'rol', rol: 'administrador', excluirPrincipal: true },
    { tipo: 'rol', rol: 'coordinador' },
    { tipo: 'rol', rol: 'asesor' },
  ];
  const names = new Map(users.map((u) => [u.id, u.nombre]));
  const teams = users
    .filter((u) => u.rolEmpresa === 'coordinador' && u.activo)
    .sort(byName)
    .map((c) => grupoDeCoordinador(c.id));
  const toOption = (group: GrupoUsuarios): GroupOption => ({
    value: serializarGrupoQuery(group),
    label: etiquetaGrupo(group, names),
    group,
  });
  return { roles: roles.map(toOption), teams: teams.map(toOption) };
}

/** Users of the serialized group `value`, by name. Without `value`, everyone. */
export function membersOf<TUser extends IGroupableUser>(users: readonly TUser[], value: string | undefined): TUser[] {
  const filter = value ? parsearGrupoQuery(value) : null;
  const list = !filter
    ? [...users]
    : filter.tipo === 'usuario'
      ? users.filter((u) => u.id === filter.usuarioId)
      : users.filter((u) => perteneceAlGrupo({ ...u, rolEmpresa: u.rolEmpresa ?? null }, filter));
  return list.sort(byName);
}

export interface UserRoleFilter {
  /** Serialized role or group (`rol:asesor`, `equipo:<id>`…); `undefined` = everyone. */
  group: string | undefined;
  /** A specific user inside the group; only meaningful with a `group`. */
  person: string | undefined;
}

/** The filter sent to the API: the person wins over the group. */
export function groupForBackend(v: UserRoleFilter): string | undefined {
  return v.person ? `usuario:${v.person}` : v.group;
}
