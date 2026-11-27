import { Redis } from 'ioredis';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

// Limita a una consulta a Wompi cada 5 s por pago aunque el frontend haga polling cada 3 s
// (HU-BILL-02, decisión 9). Redis (`SET NX EX`) cuando está disponible; si no, memoria del proceso.

const VENTANA_SEG = 5;
const enMemoria = new Map<string, number>();
let redis: Redis | null = null;

function conexion(): Redis | null {
  if (env.NODE_ENV === 'test') return null;
  if (!redis) {
    redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
    redis.on('error', () => undefined); // el fallo se maneja en cada llamada, con respaldo local
  }
  return redis;
}

function reservarEnMemoria(paymentId: string): boolean {
  const ahora = Date.now();
  const hasta = enMemoria.get(paymentId);
  if (hasta !== undefined && hasta > ahora) return false;
  enMemoria.set(paymentId, ahora + VENTANA_SEG * 1000);
  if (enMemoria.size > 1000) {
    for (const [k, v] of enMemoria) if (v <= ahora) enMemoria.delete(k);
  }
  return true;
}

/** `true` si toca consultar a Wompi ahora; `false` si ya se consultó hace menos de 5 s. */
export async function reservarConsulta(paymentId: string): Promise<boolean> {
  const r = conexion();
  if (!r) return reservarEnMemoria(paymentId);
  try {
    const res = await r.set(`billing:consulta:${paymentId}`, '1', 'EX', VENTANA_SEG, 'NX');
    return res === 'OK';
  } catch {
    logger.warn('billing: Redis no disponible para el throttle de consulta; uso memoria local');
    return reservarEnMemoria(paymentId);
  }
}

/** Solo para tests. */
export function resetThrottleParaTests(): void {
  enMemoria.clear();
}
