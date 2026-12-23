import { describe, it, expect } from 'vitest';
import { createAuthApi } from './auth.api.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-03: auth endpoints, and the tenant never travels from the client (rule 2).

function recordingTransport(): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return undefined as T;
      },
    },
  };
}

describe('createAuthApi', () => {
  it('maps each call to its route and method', async () => {
    const { transport, requests } = recordingTransport();
    const api = createAuthApi(transport);

    await api.login({ email: 'a@b.co', password: 'x' });
    await api.me();
    await api.logout();
    await api.changeOwnPassword({ actual: 'a', nueva: 'bbbbbbbb' });
    await api.mobileLogin({ email: 'a@b.co', password: 'x', deviceId: '0b0c', platform: 'ios' });
    await api.mobileLogout('refresh-1');
    await api.mobileChangePassword({
      actual: 'a',
      nueva: 'bbbbbbbb',
      deviceId: '6f9619ff-8b86-4d11-b42d-00c04fc964ff',
      platform: 'android',
    });

    expect(requests.map((r) => `${r.method} ${r.path} ${r.authenticated ?? true}`)).toEqual([
      'POST /auth/login false',
      'GET /auth/me true',
      'POST /auth/logout true',
      'PATCH /auth/me/password true',
      'POST /auth/mobile/login false',
      'POST /auth/mobile/logout false',
      'POST /auth/mobile/password true',
    ]);
    expect(JSON.stringify(requests[6]?.body)).not.toContain('tenantId');
    expect(requests[5]?.body).toEqual({ refreshToken: 'refresh-1' });
  });

  it('no request carries a tenantId', async () => {
    const { transport, requests } = recordingTransport();
    const api = createAuthApi(transport);
    await api.login({ email: 'a@b.co', password: 'x' });
    await api.mobileLogin({ email: 'a@b.co', password: 'x', deviceId: '0b0c', platform: 'android' });
    expect(JSON.stringify(requests)).not.toMatch(/tenantId/);
  });
});
