import { describe, it, expect } from 'vitest';
import { createDevicesApi } from './devices.api.js';
import { createInboxApi } from './inbox.api.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-08: push device registration and the badge count. Neither user nor tenant travel (rule 2).

function recordingTransport(): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return { assignedUnread: 2 } as T;
      },
    },
  };
}

describe('createDevicesApi', () => {
  it('registers and removes this install', async () => {
    const { transport, requests } = recordingTransport();
    const api = createDevicesApi(transport);
    const body = {
      deviceId: '6f9619ff-8b86-4d11-b42d-00c04fc964ff',
      platform: 'android' as const,
      token: 'ExponentPushToken[abc]',
      appVersion: '1.2.0',
    };

    await api.register(body);
    await api.remove(body.deviceId);

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'POST /devices',
      `DELETE /devices/${body.deviceId}`,
    ]);
    expect(requests[0]?.body).toEqual(body);
    expect(JSON.stringify(requests)).not.toContain('tenantId');
  });
});

describe('inboxApi.unreadCount', () => {
  it('reads the assigned unread count', async () => {
    const { transport, requests } = recordingTransport();
    await expect(createInboxApi(transport).unreadCount()).resolves.toEqual({ assignedUnread: 2 });
    expect(requests[0]).toMatchObject({ method: 'GET', path: '/conversations/unread-count' });
  });
});
