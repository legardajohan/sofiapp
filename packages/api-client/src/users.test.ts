import { describe, expect, it } from 'vitest';
import { createApiError } from './errors.js';
import { inboxKeys } from './inbox.keys.js';
import type { HttpRequest, HttpTransport } from './transport.js';
import { createUsersApi, userDependenciesFromError } from './users.api.js';
import { usersKeys } from './users.keys.js';

// MOB-18: users management.

function recordingTransport(): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return {} as T;
      },
    },
  };
}

const ID = '64b7f0c2a1b2c3d4e5f60718';

describe('createUsersApi', () => {
  it('reads the list with its filters (activo defaults to todos), the quota and the requests', async () => {
    const { transport, requests } = recordingTransport();
    const api = createUsersApi(transport);

    await api.manage({});
    await api.manage({ activo: 'false', rolEmpresa: 'asesor', coordinadorId: 'ninguno', q: 'ana' });
    await api.get(ID);
    await api.seatUsage();
    await api.deletionRequests();

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /users/manage?activo=todos',
      'GET /users/manage?activo=false&rolEmpresa=asesor&coordinadorId=ninguno&q=ana',
      `GET /users/${ID}`,
      'GET /users/cupo',
      'GET /users/deletion-requests',
    ]);
  });

  it('writes with the right method, path and body, never a tenantId', async () => {
    const { transport, requests } = recordingTransport();
    const api = createUsersApi(transport);

    await api.create({ nombre: 'Ana', email: 'ana@x.co', password: '12345678', rolEmpresa: 'asesor' });
    await api.update(ID, { rolEmpresa: 'asesor', equipo: { accion: 'liberar' } });
    await api.setState(ID, { activo: false, conversaciones: { accion: 'desasignar' } });
    await api.resetPassword(ID, 'nueva-clave');
    await api.remove(ID, { equipo: { accion: 'reasignar', coordinadorDestinoId: ID } });
    await api.dismissDeletionRequest(ID);

    expect(requests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['POST', '/users', { nombre: 'Ana', email: 'ana@x.co', password: '12345678', rolEmpresa: 'asesor' }],
      ['PATCH', `/users/${ID}`, { rolEmpresa: 'asesor', equipo: { accion: 'liberar' } }],
      ['PATCH', `/users/${ID}/estado`, { activo: false, conversaciones: { accion: 'desasignar' } }],
      ['POST', `/users/${ID}/password`, { password: 'nueva-clave' }],
      ['DELETE', `/users/${ID}`, { equipo: { accion: 'reasignar', coordinadorDestinoId: ID } }],
      ['PATCH', `/users/deletion-requests/${ID}/dismiss`, undefined],
    ]);
    expect(JSON.stringify(requests)).not.toContain('tenantId');
  });
});

describe('userDependenciesFromError', () => {
  it('reads the 409 of pending conversations and team', () => {
    const error = createApiError(409, {
      code: 'USER_HAS_DEPENDENCIES',
      asignadas: 3,
      flujos: 1,
      asesores: 2,
      message: 'Tiene conversaciones.',
    });
    expect(userDependenciesFromError(error)).toEqual({ asignadas: 3, flujos: 1, asesores: 2 });
  });

  it('ignores any other error', () => {
    expect(userDependenciesFromError(createApiError(409, { code: 'OTHER' }))).toBeNull();
    expect(userDependenciesFromError(createApiError(400, { code: 'USER_HAS_DEPENDENCIES' }))).toBeNull();
    expect(userDependenciesFromError(new Error('x'))).toBeNull();
  });
});

describe('usersKeys', () => {
  it('keeps every key under the root the inbox pickers share', () => {
    expect(usersKeys.root).toEqual(inboxKeys.users);
    expect(usersKeys.manage({ activo: 'todos' }).slice(0, 2)).toEqual(['users', 'manage']);
    expect(usersKeys.detail(ID)).toEqual(['users', 'detail', ID]);
    expect(usersKeys.seats).toEqual(['users', 'cupo']);
    expect(usersKeys.deletionRequests).toEqual(['users', 'deletion-requests']);
  });
});
