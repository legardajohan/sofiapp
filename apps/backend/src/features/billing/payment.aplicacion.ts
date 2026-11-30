import mongoose from 'mongoose';
import type { EstadoPago } from '@sofiapp/shared';
import type { TransaccionProveedor } from '../../integrations/payments/payment-provider.interface.js';
import { logger } from '../../utils/logger.js';
import { esTerminal } from './payment.estado.js';
import { buildPlanAssignment } from '../tenant/tenant.service.js';
import { createPendingInvoice, requestInvoiceIssue } from '../invoicing/invoice.service.js';
import { activateSubscriptionFromPayment } from './subscription.service.js';
import { completarDatosProveedor, obtenerPago, transicionarPago } from './payment.service.js';
import type {
  AplicarTransaccionResult,
  ContextoTransicion,
  IPaymentResponse,
  ITransicionResult,
  OrigenTransicion,
  ResultadoAplicacion,
} from './billing.types.js';

function resultado(r: ResultadoAplicacion, estadoPago: EstadoPago): AplicarTransaccionResult {
  return { resultado: r, estadoPago };
}

/**
 * ÚNICO lugar que traduce una transacción del proveedor en una transición del pago (HT-PAY-02).
 * Lo comparten el webhook, el polling del retorno (HU-BILL-02) y la conciliación (HT-PAY-03), para
 * que no haya dos caminos que muevan un pago. Todo acceso es scoped con `tenantId`.
 */
export async function aplicarTransaccionProveedor(
  tenantId: string,
  paymentId: string,
  tx: TransaccionProveedor,
  origen: OrigenTransicion,
): Promise<AplicarTransaccionResult> {
  const pago = await obtenerPago(tenantId, paymentId);

  // D4: monto, moneda y referencia deben coincidir con lo guardado. No se negocia.
  if (
    tx.reference !== pago.reference ||
    tx.amountInCents !== pago.amountInCents ||
    tx.currency !== 'COP'
  ) {
    logger.error('payments: la transacción no coincide con el pago', {
      reference: pago.reference,
      transaccionId: tx.id,
      tenantId,
      paymentId,
    });
    return resultado('monto_no_coincide', pago.estado);
  }

  if (tx.estado === null) {
    logger.error('payments: estado de proveedor desconocido', {
      reference: pago.reference,
      transaccionId: tx.id,
      estadoProveedor: tx.estadoProveedor,
    });
    return resultado('error', pago.estado);
  }

  if (tx.estado === 'PENDIENTE') {
    await completarDatosProveedor(tenantId, paymentId, {
      providerTransactionId: tx.id,
      metodo: tx.metodo,
    });
    return resultado('sin_cambio', pago.estado);
  }

  if (esTerminal(pago.estado)) {
    if (pago.estado === tx.estado) return resultado('sin_cambio', pago.estado);
    if (pago.estado === 'APROBADO' && tx.estado === 'ANULADO') {
      logger.error('payments: anulación sobre un pago aprobado, requiere revisión', {
        reference: pago.reference,
        transaccionId: tx.id,
        tenantId,
        paymentId,
      });
      return resultado('requiere_revision', pago.estado);
    }
    return resultado('rechazado_transicion', pago.estado);
  }

  const ctx: ContextoTransicion = {
    origen,
    providerTransactionId: tx.id,
    ...(tx.metodo !== null ? { metodo: tx.metodo } : {}),
    ...(tx.detalle !== null ? { detalleProveedor: tx.detalle } : {}),
  };

  if (tx.estado === 'APROBADO') {
    return aplicarAprobado(tenantId, paymentId, pago, ctx);
  }
  return aResultado(await transicionarPago(tenantId, paymentId, tx.estado, ctx));
}

function aResultado(t: ITransicionResult): AplicarTransaccionResult {
  if (t.resultado === 'aplicada') return resultado('aplicado', t.pago.estado);
  return resultado(
    t.resultado === 'sin_cambio' ? 'sin_cambio' : 'rechazado_transicion',
    t.pago.estado,
  );
}

/**
 * HU-BILL-03 (D1): the transition to APROBADO and the activation of the subscription happen in ONE
 * transaction. If the activation fails the payment stays PENDIENTE and the error bubbles up, so the
 * webhook job, the polling or the reconciliation retry it.
 */
async function aplicarAprobado(
  tenantId: string,
  paymentId: string,
  pago: IPaymentResponse,
  ctx: ContextoTransicion,
): Promise<AplicarTransaccionResult> {
  // Built outside the transaction: TRM and settings reads must not run inside it.
  const assignment = await buildPlanAssignment(pago.planId, {
    requireActive: false,
    planVersion: pago.planVersion,
  });

  const session = await mongoose.startSession();
  try {
    let outcome: AplicarTransaccionResult | undefined;
    let createdInvoiceId: string | null = null;
    await session.withTransaction(async () => {
      createdInvoiceId = null; // reset on `withTransaction` retries
      const t = await transicionarPago(tenantId, paymentId, 'APROBADO', ctx, { session });
      if (t.resultado !== 'aplicada') {
        outcome = aResultado(t);
        return;
      }
      const activation = await activateSubscriptionFromPayment(tenantId, paymentId, {
        session,
        assignment,
      });
      // HU-BILL-07: the invoice is born in this same session, only when the activation really
      // happened (manual activations never go through here, so they never invoice).
      if (activation.outcome === 'activated') {
        const invoice = await createPendingInvoice(tenantId, paymentId, { session });
        if (invoice.created) createdInvoiceId = invoice.invoiceId;
      }
      outcome = aResultado(t);
    });
    if (!outcome) throw new Error('payments: la transacción de aprobación no produjo resultado');
    // After the commit, never inside the transaction (an API provider would call out / enqueue).
    if (createdInvoiceId !== null) await requestInvoiceIssue(tenantId, createdInvoiceId);
    return outcome;
  } finally {
    await session.endSession();
  }
}
