import { describe, it, expect } from 'vitest';
import { groupByRole, groupForBackend, groupOptions, membersOf, type IGroupableUser } from './user-groups.js';

const COORD = '64b000000000000000000001';

function user(id: string, nombre: string, extra: Partial<IGroupableUser> = {}): IGroupableUser {
  return { id, nombre, activo: true, rolEmpresa: 'asesor', esPrincipal: false, coordinadorId: null, ...extra };
}

const users: IGroupableUser[] = [
  user('a1', 'Zoe', { rolEmpresa: 'administrador' }),
  user('a2', 'Ana', { rolEmpresa: 'administrador', esPrincipal: false }),
  user('p', 'Pedro', { rolEmpresa: 'administrador', esPrincipal: true }),
  user(COORD, 'Carla', { rolEmpresa: 'coordinador' }),
  user('s1', 'Beto', { coordinadorId: COORD }),
  user('s2', 'Alba'),
  user('x', 'Xavi', { activo: false }),
];

describe('user groups (AUTH-06)', () => {
  it('orders sections by hierarchy, the principal first, then by name; inactive at the end', () => {
    const sections = groupByRole(users, { includeInactive: true });
    expect(sections.map((s) => s.key)).toEqual(['administrador', 'coordinador', 'asesor', 'inactive']);
    expect(sections[0]?.users.map((u) => u.id)).toEqual(['p', 'a2', 'a1']);
    expect(sections[2]?.users.map((u) => u.id)).toEqual(['s2', 's1']);
    expect(groupByRole(users).some((s) => s.key === 'inactive')).toBe(false);
  });

  it('offers the four role options and one team per active coordinator', () => {
    const { roles, teams } = groupOptions(users);
    expect(roles).toHaveLength(4);
    expect(teams).toHaveLength(1);
    expect(membersOf(users, teams[0]?.value).map((u) => u.id).sort()).toEqual([COORD, 's1'].sort());
  });

  it('the person wins over the group', () => {
    expect(groupForBackend({ group: 'rol:asesor', person: 's1' })).toBe('usuario:s1');
    expect(groupForBackend({ group: 'rol:asesor', person: undefined })).toBe('rol:asesor');
  });
});
