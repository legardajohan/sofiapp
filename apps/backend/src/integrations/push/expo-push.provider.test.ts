import { describe, it, expect, vi } from 'vitest';
import { createExpoPushProvider } from './expo-push.provider.js';
import { PUSH_MESSAGES } from './push.messages.js';

// MOB-02 (CA-9): what leaves to Expo and how its answers are read.

const T1 = 'ExponentPushToken[aaa]';
const T2 = 'ExponentPushToken[bbb]';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('ExpoPushProvider.send', () => {
  it('sends only the fixed text, type and conversationId', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ data: [{ status: 'ok', id: 'r1' }, { status: 'ok', id: 'r2' }] }));
    const provider = createExpoPushProvider(fetchFn);

    const result = await provider.send([T1, T2], { type: 'conversation.handoff', conversationId: 'c1' });

    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    const messages = JSON.parse(String(init.body)) as Array<Record<string, unknown>>;
    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual({
      to: T1,
      title: 'SofiApp',
      body: PUSH_MESSAGES['conversation.handoff'],
      data: { type: 'conversation.handoff', conversationId: 'c1' },
      channelId: 'assignments',
      sound: 'default',
      priority: 'high',
    });
    expect(result.tickets).toEqual([
      { token: T1, ticketId: 'r1' },
      { token: T2, ticketId: 'r2' },
    ]);
    expect(result.invalidTokens).toEqual([]);
  });

  it('sends the Android channel of each event and the badge when given (MOB-08)', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ data: [{ status: 'ok', id: 'r1' }] }));
    const provider = createExpoPushProvider(fetchFn);

    await provider.send([T1], { type: 'message.new', conversationId: 'c1', badge: 3 });

    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    const [message] = JSON.parse(String(init.body)) as Array<Record<string, unknown>>;
    expect(message).toMatchObject({ channelId: 'messages', badge: 3, data: { type: 'message.new', conversationId: 'c1' } });
  });

  it('MOB-13 — a due reminder: fixed text, reminders channel and only its id as data', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ data: [{ status: 'ok', id: 'r1' }] }));
    const provider = createExpoPushProvider(fetchFn);

    await provider.send([T1], { type: 'pendiente.due', pendienteId: 'n1', badge: 2 });

    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    const [message] = JSON.parse(String(init.body)) as Array<Record<string, unknown>>;
    expect(message).toEqual({
      to: T1,
      title: 'SofiApp',
      body: 'Tienes un pendiente por atender',
      data: { type: 'pendiente.due', pendienteId: 'n1' },
      channelId: 'reminders',
      badge: 2,
      sound: 'default',
      priority: 'high',
    });
  });

  it('reports DeviceNotRegistered tickets and malformed tokens as invalid', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({ data: [{ status: 'ok', id: 'r1' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }] }),
    );
    const provider = createExpoPushProvider(fetchFn);

    const result = await provider.send([T1, T2, 'garbage'], { type: 'message.new', conversationId: 'c1' });
    expect(result.tickets).toEqual([{ token: T1, ticketId: 'r1' }]);
    expect(result.invalidTokens.sort()).toEqual(['garbage', T2].sort());
  });

  it('throws on HTTP errors and request-level errors so the queue retries', async () => {
    const http500 = createExpoPushProvider(vi.fn().mockResolvedValue(jsonResponse({}, 500)));
    await expect(http500.send([T1], { type: 'message.new', conversationId: 'c1' })).rejects.toThrow();

    const rejected = createExpoPushProvider(vi.fn().mockResolvedValue(jsonResponse({ errors: [{ code: 'X' }] })));
    await expect(rejected.send([T1], { type: 'message.new', conversationId: 'c1' })).rejects.toThrow();
  });

  it('does not call Expo when there is no valid token', async () => {
    const fetchFn = vi.fn();
    const result = await createExpoPushProvider(fetchFn).send(['garbage'], { type: 'message.new', conversationId: 'c1' });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.invalidTokens).toEqual(['garbage']);
  });
});

describe('ExpoPushProvider.checkReceipts', () => {
  it('returns the tokens whose receipt is DeviceNotRegistered', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({ data: { r1: { status: 'ok' }, r2: { status: 'error', details: { error: 'DeviceNotRegistered' } } } }),
    );
    const result = await createExpoPushProvider(fetchFn).checkReceipts([
      { token: T1, ticketId: 'r1' },
      { token: T2, ticketId: 'r2' },
    ]);
    expect(result.invalidTokens).toEqual([T2]);
    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ ids: ['r1', 'r2'] });
  });
});
