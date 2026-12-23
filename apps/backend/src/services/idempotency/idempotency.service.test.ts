import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createMemoryIdempotencyStore,
  idempotencyScopeOf,
  setIdempotencyStoreForTests,
  storageKeyOf,
  withIdempotency,
  type IdempotencyStore,
} from './idempotency.service.js';

const KEY = '0b7f6c1e-3f7a-4c41-9a39-2a8f7f1f9c11';
const scope = { tenantId: 't1', userId: 'u1', key: KEY };

afterEach(() => setIdempotencyStoreForTests(null));

describe('withIdempotency', () => {
  it('sends once and replays the stored message for a repeated key', async () => {
    setIdempotencyStoreForTests(createMemoryIdempotencyStore());
    const send = vi.fn(async () => ({ id: 'm1' }));
    const replay = vi.fn(async (id: string) => ({ id, replayed: true }));
    await withIdempotency(scope, send, replay);
    const again = await withIdempotency(scope, send, replay);
    expect(send).toHaveBeenCalledTimes(1);
    expect(replay).toHaveBeenCalledWith('m1');
    expect(again).toEqual({ id: 'm1', replayed: true });
  });

  it('answers 409 while the first send is still running', async () => {
    setIdempotencyStoreForTests(createMemoryIdempotencyStore());
    let finish: () => void = () => undefined;
    const slow = withIdempotency(
      scope,
      () => new Promise<{ id: string }>((resolve) => (finish = () => resolve({ id: 'm1' }))),
      async (id) => ({ id }),
    );
    await Promise.resolve();
    await expect(withIdempotency(scope, async () => ({ id: 'm2' }), async (id) => ({ id }))).rejects.toMatchObject({
      statusCode: 409,
    });
    finish();
    await slow;
  });

  it('frees the key when the send fails, so a retry sends', async () => {
    setIdempotencyStoreForTests(createMemoryIdempotencyStore());
    await expect(
      withIdempotency(scope, async () => Promise.reject(new Error('meta down')), async (id) => ({ id })),
    ).rejects.toThrow('meta down');
    const send = vi.fn(async () => ({ id: 'm2' }));
    await withIdempotency(scope, send, async (id) => ({ id }));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('fails open when the store is down', async () => {
    const broken: IdempotencyStore = {
      reserve: () => Promise.reject(new Error('ECONNREFUSED')),
      complete: () => Promise.reject(new Error('ECONNREFUSED')),
      release: () => Promise.reject(new Error('ECONNREFUSED')),
    };
    setIdempotencyStoreForTests(broken);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const send = vi.fn(async () => ({ id: 'm1' }));
    await withIdempotency(scope, send, async (id) => ({ id }));
    await withIdempotency(scope, send, async (id) => ({ id }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls.join(' ')).not.toContain(KEY);
    warn.mockRestore();
  });

  it('runs the send as before when there is no key', async () => {
    const send = vi.fn(async () => ({ id: 'm1' }));
    await withIdempotency(null, send, async (id) => ({ id }));
    await withIdempotency(null, send, async (id) => ({ id }));
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('storageKeyOf', () => {
  it('scopes the key by tenant and user and never stores the raw key', () => {
    const a = storageKeyOf(scope);
    expect(a.startsWith('idem:send:t1:u1:')).toBe(true);
    expect(a).not.toContain(KEY);
    expect(storageKeyOf({ ...scope, userId: 'u2' })).not.toBe(a);
    expect(storageKeyOf({ ...scope, tenantId: 't2' })).not.toBe(a);
  });
});

describe('idempotencyScopeOf', () => {
  it('returns null without a header and rejects a key that is not a UUID', () => {
    expect(idempotencyScopeOf('t1', 'u1', undefined)).toBeNull();
    expect(() => idempotencyScopeOf('t1', 'u1', 'not-a-uuid')).toThrow(/UUID/);
    expect(idempotencyScopeOf('t1', 'u1', KEY.toUpperCase())).toEqual(scope);
  });
});
