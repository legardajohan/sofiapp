import { Redis } from 'ioredis';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

// Caps Wompi lookups at one every 5 s per payment even when the frontend polls every 3 s
// (HU-BILL-02, decision 9). Redis (`SET NX EX`) when available; otherwise process memory.

const WINDOW_SECONDS = 5;
const inMemory = new Map<string, number>();
let redis: Redis | null = null;

function connection(): Redis | null {
  if (env.NODE_ENV === 'test') return null;
  if (!redis) {
    redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
    redis.on('error', () => undefined); // failures are handled per call, with a local fallback
  }
  return redis;
}

function reserveInMemory(paymentId: string): boolean {
  const now = Date.now();
  const until = inMemory.get(paymentId);
  if (until !== undefined && until > now) return false;
  inMemory.set(paymentId, now + WINDOW_SECONDS * 1000);
  if (inMemory.size > 1000) {
    for (const [key, value] of inMemory) if (value <= now) inMemory.delete(key);
  }
  return true;
}

/** `true` if Wompi should be queried now; `false` if it was queried less than 5 s ago. */
export async function reserveStatusCheck(paymentId: string): Promise<boolean> {
  const client = connection();
  if (!client) return reserveInMemory(paymentId);
  try {
    const result = await client.set(`billing:status-check:${paymentId}`, '1', 'EX', WINDOW_SECONDS, 'NX');
    return result === 'OK';
  } catch {
    logger.warn('billing: Redis unavailable for the status-check throttle; using local memory');
    return reserveInMemory(paymentId);
  }
}

/** Tests only. */
export function resetThrottleForTests(): void {
  inMemory.clear();
}
