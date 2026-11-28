import { createHash } from 'node:crypto';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { EventoProveedor } from '../../integrations/payments/payment-provider.interface.js';
import { PAYMENT_EVENT_JOB, PAYMENT_EVENT_JOB_OPTS, paymentsQueue } from '../../config/queues.js';
import { AppError } from '../../utils/AppError.js';
import type { WompiEventJobData } from './billing.types.js';

/** `sha256(evento | transaccionId | estadoProveedor)`: un reintento del mismo cambio deduplica. */
export function claveIdempotenciaEvento(e: EventoProveedor): string {
  return createHash('sha256')
    .update(`${e.evento}|${e.transaccionId}|${e.estadoProveedor}`)
    .digest('hex');
}

/** Sin `:` ni enteros puros, que BullMQ rechaza. */
export function jobIdEvento(clave: string): string {
  return `wompi-${clave}`;
}

/**
 * Autentica el evento y lo encola. Si Redis falla, el error sube y la ruta responde 500 para que
 * Wompi reintente (HT-PAY-02, decisión 2). El job lleva solo el `EventoProveedor`, nunca el body.
 */
export async function recibirEventoWompi(
  body: unknown,
  checksum: string | undefined,
): Promise<void> {
  const r = getPaymentProvider().verificarEvento(body, checksum);
  if (!r.valido) throw new AppError('Evento no válido', 401);

  const claveIdempotencia = claveIdempotenciaEvento(r.evento);
  const data: WompiEventJobData = { claveIdempotencia, evento: r.evento };
  await paymentsQueue.add(PAYMENT_EVENT_JOB, data, {
    ...PAYMENT_EVENT_JOB_OPTS,
    jobId: jobIdEvento(claveIdempotencia),
  });
}
