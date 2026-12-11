import { createHash } from 'node:crypto';
import { Redis } from 'ioredis';
import { idempotencyKeySchema } from '@sofiapp/shared/inbox';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';

// Idempotent sends (MOB-07, ADR 0027 D11). On a flaky network the mobile app retries a send with the
// same `Idempotency-Key`; the retry must never send a second WhatsApp, which costs the tenant money
// and confuses the contact. The key is scoped by tenant and user, both taken from the token: the
// client only chooses the last segment, so it cannot reach anyone else's sends.

/** One day: covers any in-memory retry queue and matches the conversation window. */
export const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;

export interface IdempotencyScope {
  tenantId: string;
  userId: string;
  /** Client key (a UUID, validated by the controller). */
  key: string;
}

export type Reservation = { state: 'reserved' } | { state: 'pending' } | { state: 'done'; messageId: string };

/** Where reservations live. Redis in production; an in-memory twin in tests. */
export interface IdempotencyStore {
  reserve(storageKey: string, ttlSeconds: number): Promise<Reservation>;
  complete(storageKey: string, messageId: string, ttlSeconds: number): Promise<void>;
  release(storageKey: string): Promise<void>;
}

const PENDING = 'pending';

function parseStored(value: string | null): Reservation {
  if (value === null || value === PENDING) return { state: 'pending' };
  return { state: 'done', messageId: value };
}

export function createRedisIdempotencyStore(client: Redis): IdempotencyStore {
  return {
    async reserve(storageKey, ttlSeconds) {
      const result = await client.set(storageKey, PENDING, 'EX', ttlSeconds, 'NX');
      if (result === 'OK') return { state: 'reserved' };
      return parseStored(await client.get(storageKey));
    },
    async complete(storageKey, messageId, ttlSeconds) {
      await client.set(storageKey, messageId, 'EX', ttlSeconds, 'XX');
    },
    async release(storageKey) {
      await client.del(storageKey);
    },
  };
}

/** Same semantics as the Redis store, in process memory. Tests and local runs without Redis. */
export function createMemoryIdempotencyStore(): IdempotencyStore {
  const entries = new Map<string, { value: string; expiresAt: number }>();
  const live = (key: string): string | null => {
    const entry = entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      entries.delete(key);
      return null;
    }
    return entry.value;
  };
  return {
    async reserve(storageKey, ttlSeconds) {
      const current = live(storageKey);
      if (current !== null) return parseStored(current);
      entries.set(storageKey, { value: PENDING, expiresAt: Date.now() + ttlSeconds * 1000 });
      return { state: 'reserved' };
    },
    async complete(storageKey, messageId, ttlSeconds) {
      if (live(storageKey) === null) return;
      entries.set(storageKey, { value: messageId, expiresAt: Date.now() + ttlSeconds * 1000 });
    },
    async release(storageKey) {
      entries.delete(storageKey);
    },
  };
}

let store: IdempotencyStore | null = null;

function defaultStore(): IdempotencyStore {
  if (!store) {
    if (env.NODE_ENV === 'test') {
      store = createMemoryIdempotencyStore();
    } else {
      const client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
      client.on('error', () => undefined); // failures are handled per call: the send fails open
      store = createRedisIdempotencyStore(client);
    }
  }
  return store;
}

/** Tests only: swap the store (for example, one that throws like a Redis outage). */
export function setIdempotencyStoreForTests(next: IdempotencyStore | null): void {
  store = next;
}

/** The client key is hashed: a long or odd key never reaches Redis as is. */
export function storageKeyOf(scope: IdempotencyScope): string {
  const hashed = createHash('sha256').update(scope.key).digest('hex');
  return `idem:send:${scope.tenantId}:${scope.userId}:${hashed}`;
}

interface HasId {
  id: string;
}

/**
 * Runs `send` once per (tenant, user, key).
 *
 * - No scope (no header): runs `send` as before MOB-07.
 * - A finished repeat: `replay(messageId)` returns the message already sent, without sending again.
 * - A repeat while the first is still running: 409.
 * - `send` throws: the key is freed so the client can retry, and the error goes on.
 * - The store is down: fails open, like the rate limiters. A duplicate during an outage is better
 *   than an advisor who cannot answer. Logged without the key or any personal data.
 */
export async function withIdempotency<T extends HasId>(
  scope: IdempotencyScope | null,
  send: () => Promise<T>,
  replay: (messageId: string) => Promise<T>,
): Promise<T> {
  if (!scope) return send();
  const idempotency = defaultStore();
  const storageKey = storageKeyOf(scope);

  let reservation: Reservation;
  try {
    reservation = await idempotency.reserve(storageKey, IDEMPOTENCY_TTL_SECONDS);
  } catch {
    logger.warn('idempotency: store unavailable; sending without a reservation', { event: 'idempotency.unavailable' });
    return send();
  }

  if (reservation.state === 'done') return replay(reservation.messageId);
  if (reservation.state === 'pending') {
    throw new AppError('Este envío ya está en curso. Espera un momento.', 409);
  }

  let result: T;
  try {
    result = await send();
  } catch (error) {
    await idempotency.release(storageKey).catch(() => undefined);
    throw error;
  }
  await idempotency.complete(storageKey, result.id, IDEMPOTENCY_TTL_SECONDS).catch(() => {
    logger.warn('idempotency: could not store the sent message', { event: 'idempotency.complete_failed' });
  });
  return result;
}

/**
 * The scope of a send from its `Idempotency-Key` header, or `null` without one (the web before
 * MOB-07). Tenant and user come from the token; only the key comes from the client.
 */
export function idempotencyScopeOf(
  tenantId: string,
  userId: string,
  header: string | undefined,
): IdempotencyScope | null {
  if (header === undefined || header === '') return null;
  if (!idempotencyKeySchema.safeParse(header).success) {
    throw new AppError('La cabecera Idempotency-Key debe ser un UUID.', 400);
  }
  return { tenantId, userId, key: header.toLowerCase() };
}
