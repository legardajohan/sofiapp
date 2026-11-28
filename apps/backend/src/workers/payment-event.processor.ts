import { getPaymentProvider } from '../integrations/payments/payment-provider.factory.js';
import type { TransaccionProveedor } from '../integrations/payments/payment-provider.interface.js';
import { logger } from '../utils/logger.js';
import { registrarEvento, marcarEventoProcesado } from '../features/billing/payment-event.service.js';
import { resolverTenantPorReferencia } from '../features/billing/payment.resolver.js';
import { aplicarTransaccionProveedor } from '../features/billing/payment.aplicacion.js';
import type { ResultadoEvento, WompiEventJobData } from '../features/billing/billing.types.js';

const EVENTO_SOPORTADO = 'transaction.updated';

function discrepa(e: WompiEventJobData['evento'], tx: TransaccionProveedor): boolean {
  return (
    e.estado !== tx.estado ||
    e.amountInCents !== tx.amountInCents ||
    e.reference !== tx.reference
  );
}

/**
 * Concilia un evento ya autenticado con el pago guardado (HT-PAY-02). Manda la API, no el evento.
 * Un fallo de red al consultar se RELANZA para que BullMQ reintente; los de negocio se registran
 * como resultado y el job termina. Solo se loguean ids y referencia, nunca el cuerpo del evento.
 */
export async function processPaymentEventJob(data: WompiEventJobData): Promise<ResultadoEvento> {
  const e = data.evento;
  const reg = await registrarEvento({
    claveIdempotencia: data.claveIdempotencia,
    evento: e.evento,
    transaccionId: e.transaccionId,
    estadoReportado: e.estadoProveedor,
    reference: e.reference,
    amountInCents: e.amountInCents,
    currency: e.currency,
    entorno: e.entorno,
  });

  // Un duplicado ya procesado es un no-op. Uno sin procesar es un reintento tras un fallo: sigue.
  if (!reg.nuevo && reg.procesado) return reg.resultado ?? 'sin_cambio';
  const eventoId = reg.eventoId;
  if (eventoId === null) return 'sin_cambio';

  const cerrar = async (
    resultado: ResultadoEvento,
    ids: { tenantId: string; paymentId: string } | null = null,
  ): Promise<ResultadoEvento> => {
    await marcarEventoProcesado(eventoId, {
      tenantId: ids?.tenantId ?? null,
      paymentId: ids?.paymentId ?? null,
      resultado,
    });
    return resultado;
  };

  if (e.evento !== EVENTO_SOPORTADO) {
    logger.warn('payments: evento no soportado', { evento: e.evento });
    return cerrar('error');
  }

  const ids = await resolverTenantPorReferencia(e.reference);
  if (!ids) {
    logger.warn('payments: referencia desconocida', { reference: e.reference });
    return cerrar('referencia_desconocida');
  }

  // Si lanza (red, 5xx), el evento queda sin `procesadoEn` y BullMQ reintenta.
  const tx = await getPaymentProvider().consultarTransaccion(e.transaccionId);

  if (discrepa(e, tx)) {
    logger.error('payments: el evento discrepa de la API', {
      reference: e.reference,
      transaccionId: e.transaccionId,
      ...ids,
    });
    return cerrar('requiere_revision', ids);
  }

  const { resultado } = await aplicarTransaccionProveedor(ids.tenantId, ids.paymentId, tx, 'webhook');
  logger.info('payments: evento aplicado', { reference: e.reference, ...ids, resultado });
  return cerrar(resultado, ids);
}
