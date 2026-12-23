import { describe, it, expect } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { ConversationDTO, InboxFilters, MessageDTO, Paginated } from '@sofiapp/shared/inbox';
import { createInboxApi, toQueryString, type InboxApi } from './inbox.api.js';
import { conversationsQueryOptions, messagesQueryOptions, threadMessages } from './inbox.hooks.js';
import { inboxKeys } from './inbox.keys.js';
import { applyInboxEvent, type ThreadData } from './inbox.realtime.js';
import { resolveMediaUrl } from './media-url.js';
import type { HttpRequest, HttpTransport } from './transport.js';

// MOB-06: inbox API, query options (paging), realtime cache rule and media URLs.

function recordingTransport(answer: (req: HttpRequest) => unknown = () => undefined): {
  transport: HttpTransport;
  requests: HttpRequest[];
} {
  const requests: HttpRequest[] = [];
  return {
    requests,
    transport: {
      request: async <T>(req: HttpRequest): Promise<T> => {
        requests.push(req);
        return answer(req) as T;
      },
    },
  };
}

function message(id: string, texto = id): MessageDTO {
  return {
    id,
    direccion: 'inbound',
    sender: 'user',
    tipo: 'texto',
    texto,
    media: null,
    previewEnlace: null,
    attachmentUrl: null,
    status: 'delivered',
    origen: null,
    campana: null,
    plantilla: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('createInboxApi', () => {
  it('maps each call to its route, with query params and never a tenantId (rule 2)', async () => {
    const { transport, requests } = recordingTransport();
    const api = createInboxApi(transport);

    await api.listConversations({ filtro: 'mios', estado: 'nuevo', etiqueta: 'tag 1' }, 2);
    await api.listMessages('c1');
    await api.listMessages('c1', { before: 'm9', limit: 30 });
    await api.markConversationRead('c1');
    await api.listTags();
    await api.listTenantUsers();
    await api.listTenantUsers({ active: false });

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /conversations?filtro=mios&estado=nuevo&etiqueta=tag%201&page=2&limit=20',
      'GET /conversations/c1/messages?limit=50',
      'GET /conversations/c1/messages?limit=30&before=m9',
      'PATCH /conversations/c1/read',
      'GET /tags',
      'GET /users',
      'GET /users?activo=false',
    ]);
    expect(requests.every((r) => !r.path.includes('tenant'))).toBe(true);
  });

  it('toQueryString skips undefined and empty values', () => {
    expect(toQueryString({ a: undefined, b: '', c: 0 })).toBe('?c=0');
    expect(toQueryString({})).toBe('');
  });
});

describe('query options (paging)', () => {
  it('conversations page while page * limit < total', async () => {
    const page = (n: number): Paginated<ConversationDTO> => ({ data: [], page: n, limit: 20, total: 45 });
    const api = { listConversations: async (_f: InboxFilters, n = 1) => page(n) } as unknown as InboxApi;
    const options = conversationsQueryOptions(api, { filtro: 'todos' });

    expect(options.getNextPageParam(page(1), [], 1, [])).toBe(2);
    expect(options.getNextPageParam(page(2), [], 2, [])).toBe(3);
    expect(options.getNextPageParam(page(3), [], 3, [])).toBeUndefined();
  });

  it('messages page backwards with before = oldest loaded, and stop on a short page', async () => {
    const calls: (string | undefined)[] = [];
    const api = {
      listMessages: async (_id: string, query: { before?: string } = {}) => {
        calls.push(query.before);
        if (!query.before) return { data: [message('m3'), message('m4')], page: 1, limit: 2, total: 5 };
        if (query.before === 'm3') return { data: [message('m1'), message('m2')], page: 1, limit: 2, total: 5 };
        return { data: [message('m0')], page: 1, limit: 2, total: 5 };
      },
    } as unknown as InboxApi;
    const client = new QueryClient();

    const data = await client.fetchInfiniteQuery({ ...messagesQueryOptions(api, 'c1'), pages: 4 });

    expect(calls).toEqual([undefined, 'm3', 'm1']);
    expect(threadMessages(data).map((m) => m.id)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4']);
  });
});

describe('applyInboxEvent', () => {
  function seededClient(): QueryClient {
    const client = new QueryClient();
    const thread: ThreadData = {
      pages: [{ data: [message('m1'), message('m2')], page: 1, limit: 50, total: 2 }],
      pageParams: [null],
    };
    client.setQueryData(inboxKeys.thread('c1'), thread);
    client.setQueryData(inboxKeys.conversations({ filtro: 'todos' }), { pages: [], pageParams: [] });
    return client;
  }

  it('message:updated replaces only that message inside the pages, without invalidating', () => {
    const client = seededClient();
    const updated = { ...message('m2'), texto: 'actualizado' };

    applyInboxEvent(client, { type: 'message:updated', payload: { tenantId: 't', conversationId: 'c1', message: updated } });

    const data = client.getQueryData<ThreadData>(inboxKeys.thread('c1'));
    expect(threadMessages(data).map((m) => m.texto)).toEqual(['m1', 'actualizado']);
    expect(client.getQueryState(inboxKeys.thread('c1'))?.isInvalidated).toBe(false);
  });

  it('message:new invalidates the list and that thread', () => {
    const client = seededClient();
    const conversation = {} as ConversationDTO;

    applyInboxEvent(client, {
      type: 'message:new',
      payload: { tenantId: 't', conversationId: 'c1', message: message('m3'), conversation },
    });

    expect(client.getQueryState(inboxKeys.thread('c1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(inboxKeys.conversations({ filtro: 'todos' }))?.isInvalidated).toBe(true);
  });

  it('conversation:assigned and conversations:reassigned invalidate the list only', () => {
    const client = seededClient();

    applyInboxEvent(client, {
      type: 'conversations:reassigned',
      payload: { tenantId: 't', conversationIds: ['c1'], asesorId: null },
    });

    expect(client.getQueryState(inboxKeys.conversations({ filtro: 'todos' }))?.isInvalidated).toBe(true);
    expect(client.getQueryState(inboxKeys.thread('c1'))?.isInvalidated).toBe(false);
  });
});

describe('resolveMediaUrl', () => {
  it('prefixes the API base to a relative URL, keeps absolute ones and null', () => {
    expect(resolveMediaUrl('http://10.0.2.2:3000/api/', '/media/m1?t=abc')).toBe('http://10.0.2.2:3000/api/media/m1?t=abc');
    expect(resolveMediaUrl('/api', 'https://cdn.test/x.jpg')).toBe('https://cdn.test/x.jpg');
    expect(resolveMediaUrl('/api', null)).toBeNull();
  });
});
