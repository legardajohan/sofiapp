import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { createActivityApi } from './activity.api.js';
import { createNotificationsApi } from './notifications.api.js';
import { invalidateNotifications, loadedNotifications, type NotificationsData } from './notifications.hooks.js';
import { notificationsKeys } from './notifications.keys.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-10: the bell and the heartbeat. Neither recipient nor tenant travel (rule 2).

function recordingTransport(answer: unknown = {}): { transport: HttpTransport; requests: HttpRequest[] } {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return answer as T;
      },
    },
  };
}

describe('createNotificationsApi', () => {
  it('pages the list with page and limit', async () => {
    const { transport, requests } = recordingTransport({ data: [], page: 2, limit: 10, total: 0 });
    const api = createNotificationsApi(transport);
    await api.list(2, 10);
    await api.list();
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /notifications?page=2&limit=10',
      'GET /notifications?page=1&limit=20',
    ]);
  });

  it('unwraps the unread count', async () => {
    const { transport, requests } = recordingTransport({ count: 4 });
    await expect(createNotificationsApi(transport).unreadCount()).resolves.toBe(4);
    expect(requests[0]).toMatchObject({ method: 'GET', path: '/notifications/unread-count' });
  });

  it('marks one and all as read', async () => {
    const { transport, requests } = recordingTransport();
    const api = createNotificationsApi(transport);
    await api.markRead('64b7f0c2a1b2c3d4e5f60718');
    await api.markAllRead();
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'PATCH /notifications/64b7f0c2a1b2c3d4e5f60718/read',
      'PATCH /notifications/read-all',
    ]);
    expect(JSON.stringify(requests)).not.toContain('tenantId');
  });
});

describe('notifications cache', () => {
  it('keeps the prefixes the web used, with the mobile list under `list`', () => {
    expect(notificationsKeys.unreadCount).toEqual(['notifications', 'unread-count']);
    expect(notificationsKeys.list(1, 20)).toEqual(['notifications', 'list', 1, 20]);
    expect(notificationsKeys.infinite(20).slice(0, 2)).toEqual([...notificationsKeys.listRoot]);
  });

  it('invalidates both lists and the count', () => {
    const client = new QueryClient();
    client.setQueryData(notificationsKeys.list(1, 20), { data: [] });
    client.setQueryData(notificationsKeys.infinite(20), { pages: [], pageParams: [] });
    client.setQueryData(notificationsKeys.unreadCount, 3);
    client.setQueryData(['conversations'], []);

    invalidateNotifications(client);

    const stale = (key: readonly unknown[]): boolean | undefined => client.getQueryState(key)?.isInvalidated;
    expect(stale(notificationsKeys.list(1, 20))).toBe(true);
    expect(stale(notificationsKeys.infinite(20))).toBe(true);
    expect(stale(notificationsKeys.unreadCount)).toBe(true);
    expect(stale(['conversations'])).toBe(false);
  });

  it('flattens the loaded pages', () => {
    const n = { id: 'a' } as NotificationsData['pages'][number]['data'][number];
    const data = { pages: [{ data: [n], page: 1, limit: 1, total: 2 }, { data: [n], page: 2, limit: 1, total: 2 }], pageParams: [1, 2] };
    expect(loadedNotifications(data)).toHaveLength(2);
    expect(loadedNotifications(undefined)).toEqual([]);
  });
});

describe('createActivityApi', () => {
  it('beats with no body', async () => {
    const { transport, requests } = recordingTransport();
    await createActivityApi(transport).heartbeat();
    expect(requests).toEqual([{ method: 'POST', path: '/activity/heartbeat' }]);
  });
});
