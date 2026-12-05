import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { getPaymentProvider } from '../../integrations/payments/payment-provider.factory.js';
import type { DatosCheckout } from '../../integrations/payments/payment-provider.interface.js';
import { countScoped, findOneScoped, findScoped } from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { Plan } from '../plan/plan.model.js';
import { getInvoiceSummariesByPayment } from '../invoicing/invoice.service.js';
import { getTenantStatus } from '../tenant/tenant.service.js';
import { aplicarTransaccionProveedor } from './payment.aplicacion.js';
import { Payment } from './payment.model.js';
import { crearPagoPendiente, obtenerPagoPorReferencia, transicionarPago } from './payment.service.js';
import { toAttemptStatus, toPaymentHistoryItem, aPaymentResponse } from './billing.mappers.js';
import { reserveStatusCheck } from './billing-status-poll.throttle.js';
import { getFiscalSnapshot } from './billing-fiscal-profile.service.js';
import { resolvePlanPrice } from './billing-plan-price.js';
import { validateAcceptances } from './billing-terms.service.js';
import { isLowerTier, isSubscriptionCurrent } from './billing-plan-rules.js';
import { obtenerSuscripcion } from './subscription.service.js';
import type {
  CreateAttemptDTO,
  IAttemptStatus,
  IFiscalData,
  IPaginatedPayments,
  IPayment,
  IPaymentResponse,
} from './billing.types.js';

type PaymentLean = IPayment & { _id: Types.ObjectId };

/** A pending attempt is only reused with more than this left: the widget needs time to pay. */
const MIN_REMAINING_TO_REUSE_MS = 5 * 60_000;

export interface AttemptActor {
  userId: string;
  ip: string;
}

/** The reference travels in the return URL; the transaction id Wompi appends is ignored. */
function withReference(base: string | undefined, reference: string): string {
  const url = new URL(base ?? 'http://localhost/');
  url.searchParams.set('ref', reference);
  return url.toString();
}

function sameSnapshot(a: IFiscalData | undefined, b: IFiscalData): boolean {
  if (!a) return false;
  return (
    a.documentType === b.documentType &&
    a.documentNumber === b.documentNumber &&
    (a.checkDigit ?? null) === (b.checkDigit ?? null) &&
    a.legalName === b.legalName &&
    a.billingEmail === b.billingEmail &&
    a.phone === b.phone &&
    a.address === b.address &&
    a.state === b.state &&
    a.city === b.city &&
    [...a.taxResponsibilities].sort().join() === [...b.taxResponsibilities].sort().join()
  );
}

function signCheckout(payment: IPaymentResponse, expiresAt: Date): Promise<DatosCheckout> {
  return getPaymentProvider().crearIntento({
    reference: payment.reference,
    amountInCents: payment.amountInCents,
    expiraEn: expiresAt,
    redirectUrl: withReference(env.WOMPI_REDIRECT_URL, payment.reference),
  });
}

/**
 * Decision 7: a single PENDIENTE per tenant. Returns the widget data when the pending attempt can
 * be reused, or `null` once it no longer gets in the way (expired or applied) and a new one must be
 * created.
 */
async function resolvePreviousPending(
  tenantId: string,
  wanted: { planId: string; period: string; amountInCents: number; fiscal: IFiscalData },
): Promise<DatosCheckout | null> {
  const previous = await findOneScoped(Payment, tenantId, { estado: 'PENDIENTE' })
    .lean<PaymentLean>()
    .exec();
  if (!previous) return null;
  // HU-BILL-04: an automatic charge in progress is never reused, queried or expired from here.
  if (previous.origin === 'renewal') {
    throw new AppError('Estamos procesando el cobro automático de tu plan. Espera unos minutos', 409);
  }

  const remaining = previous.expiraEn.getTime() - Date.now();
  if (
    previous.planId.toString() === wanted.planId &&
    previous.periodo === wanted.period &&
    previous.amountInCents === wanted.amountInCents &&
    sameSnapshot(previous.fiscalData, wanted.fiscal) &&
    remaining > MIN_REMAINING_TO_REUSE_MS
  ) {
    return signCheckout(aPaymentResponse(previous), previous.expiraEn);
  }

  const tx = await getPaymentProvider().buscarPorReferencia(previous.reference);
  if (!tx) {
    await transicionarPago(tenantId, previous._id.toString(), 'EXPIRADO', { origen: 'consulta' });
    return null;
  }
  if (tx.estado === 'PENDIENTE') throw new AppError('Tienes un pago en proceso', 409);
  await aplicarTransaccionProveedor(tenantId, previous._id.toString(), tx, 'consulta');
  return null;
}

/**
 * ADR 0024 §5: with a current subscription (token's tenant only) a lower-tier plan is a 409.
 * Same or higher tier, or any missing tier, is allowed.
 */
async function assertTierAllowed(
  tenantId: string,
  requestedTier: number | undefined,
  now: Date = new Date(),
): Promise<void> {
  const current = await obtenerSuscripcion(tenantId);
  if (!current.planId || !isSubscriptionCurrent(current, now)) return;
  // `Plan` is a global catalog: it takes no scope.
  const currentPlan = await Plan.findById(current.planId).select('tier').lean<{ tier?: number }>().exec();
  if (isLowerTier(currentPlan?.tier, requestedTier)) {
    throw new AppError('Para bajar de plan, contáctanos', 409);
  }
}

/** Creates the payment attempt. The amount ALWAYS comes from the plan (D3): the DTO has no amount. */
export async function createAttempt(
  tenantId: string,
  actor: AttemptActor,
  dto: CreateAttemptDTO,
): Promise<DatosCheckout> {
  const price = await resolvePlanPrice(dto.planId, dto.period);
  if (!price.ok) {
    throw new AppError(
      price.reason === 'plan_inactive'
        ? 'El plan no está disponible'
        : 'El plan no está disponible en ese periodo',
      409,
    );
  }
  const { totalCop, amountInCents } = price;

  await assertTierAllowed(tenantId, price.tier);

  const fiscal = await getFiscalSnapshot(tenantId);
  if (!fiscal) throw new AppError('Completa tus datos de facturación', 409);

  validateAcceptances(dto.acceptances);

  const reused = await resolvePreviousPending(tenantId, {
    planId: dto.planId,
    period: dto.period,
    amountInCents,
    fiscal,
  });
  if (reused) return reused;

  const expiresAt = new Date(Date.now() + env.BILLING_CHECKOUT_TTL_MIN * 60_000);
  const payment = await crearPagoPendiente(tenantId, {
    planId: dto.planId,
    planVersion: price.planVersion,
    periodo: dto.period,
    precioTotalCop: totalCop,
    // Boundary: the persisted acceptances keep the legacy (HT-PAY-04) field names.
    aceptaciones: {
      versionTerminosSofi: dto.acceptances.sofiTermsVersion,
      versionPoliticaDatos: dto.acceptances.dataPolicyVersion,
      aceptadoEn: new Date(),
      ip: actor.ip,
    },
    fiscalData: fiscal,
    expiraEn: expiresAt,
    intentadoPor: actor.userId,
  });
  return signCheckout(payment, expiresAt);
}

async function planName(planId: string): Promise<string> {
  const plan = await Plan.findById(planId).select('nombre').lean<{ nombre: string }>().exec();
  return plan?.nombre ?? '—';
}

/**
 * Real status of an attempt of the token's tenant. While it is PENDIENTE it queries Wompi (at most
 * every 5 s) and applies the result with the single HT-PAY-02 function. No query param of the return
 * URL decides anything. If Wompi fails, the stored status is returned: polling must not break the page.
 */
export async function getAttemptStatus(tenantId: string, reference: string): Promise<IAttemptStatus> {
  let payment = await obtenerPagoPorReferencia(tenantId, reference);

  if (payment.estado === 'PENDIENTE' && (await reserveStatusCheck(payment._id))) {
    try {
      const tx = await getPaymentProvider().buscarPorReferencia(reference);
      if (tx) {
        await aplicarTransaccionProveedor(tenantId, payment._id, tx, 'consulta');
        payment = await obtenerPagoPorReferencia(tenantId, reference);
      }
    } catch (err) {
      logger.warn('billing: could not query the payment status on the gateway', {
        paymentId: payment._id,
        reason: err instanceof Error ? err.message : 'unknown',
      });
    }
  }
  const pendingReactivation =
    payment.estado === 'APROBADO' && (await getTenantStatus(tenantId)) === 'suspendido';
  return toAttemptStatus(payment, await planName(payment.planId), pendingReactivation);
}

export async function listPayments(
  tenantId: string,
  page: number,
  limit: number,
): Promise<IPaginatedPayments> {
  const [docs, total] = await Promise.all([
    findScoped(Payment, tenantId)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<PaymentLean[]>()
      .exec(),
    countScoped(Payment, tenantId).exec(),
  ]);

  const ids = [...new Set(docs.map((d) => d.planId.toString()))];
  const plans = ids.length
    ? await Plan.find({ _id: { $in: ids } })
        .select('nombre')
        .lean<{ _id: Types.ObjectId; nombre: string }[]>()
        .exec()
    : [];
  const names = new Map(plans.map((p) => [p._id.toString(), p.nombre]));
  const invoices = await getInvoiceSummariesByPayment(
    tenantId,
    docs.map((d) => d._id),
  );

  return {
    data: docs.map((d) =>
      toPaymentHistoryItem(
        aPaymentResponse(d),
        names.get(d.planId.toString()) ?? '—',
        invoices.get(d._id.toString()) ?? null,
      ),
    ),
    page,
    limit,
    total,
  };
}
