import { Types, type ClientSession } from 'mongoose';
import { env } from '../../config/env.js';
import { getInvoiceProvider } from '../../integrations/invoicing/invoice-provider.factory.js';
import { getMediaStorage } from '../../integrations/storage/index.js';
import {
  findByIdScoped,
  findOneAndUpdateScoped,
  findScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { Payment } from '../billing/payment.model.js';
import type { IPayment } from '../billing/billing.types.js';
import { Plan } from '../plan/plan.model.js';
import { buildInvoiceConcept, computeInvoiceAmounts } from './invoice.amounts.js';
import { toInvoiceSummary, type InvoiceLean } from './invoice.mappers.js';
import { Invoice } from './invoice.model.js';
import {
  INVOICE_SIGNED_URL_TTL_S,
  type ICreatePendingInvoiceResult,
  type IInvoiceIssuer,
  type IInvoiceSummary,
  type InvoiceFileAccess,
  type InvoiceFileKind,
} from './invoice.types.js';

type PaymentLean = IPayment & { _id: Types.ObjectId };

function currentIssuer(): IInvoiceIssuer {
  return {
    legalName: env.INVOICE_ISSUER_LEGAL_NAME,
    nit: env.INVOICE_ISSUER_NIT ?? null,
    checkDigit: env.INVOICE_ISSUER_CHECK_DIGIT ?? null,
    address: env.INVOICE_ISSUER_ADDRESS ?? null,
    city: env.INVOICE_ISSUER_CITY ?? null,
    email: env.INVOICE_ISSUER_EMAIL ?? null,
  };
}

/**
 * Creates the `pending_issue` invoice of an approved payment. Runs INSIDE the activation
 * transaction (HU-BILL-07): the invoice is born with the activation or not at all.
 *
 * Idempotent per `paymentId` through an upsert with `$setOnInsert`: a duplicate-key error inside a
 * transaction would abort it whole (and the activation with it), so this never throws on repeats.
 * An existing invoice, in any status, is left untouched.
 */
export async function createPendingInvoice(
  tenantId: string,
  paymentId: string,
  options: { session: ClientSession; now?: Date },
): Promise<ICreatePendingInvoiceResult> {
  const { session } = options;
  const now = options.now ?? new Date();

  const payment = await findByIdScoped(Payment, tenantId, paymentId)
    .session(session)
    .lean<PaymentLean>()
    .exec();
  if (!payment) throw new AppError('Pago no encontrado', 404);
  if (payment.estado !== 'APROBADO') throw new AppError('El pago no está aprobado', 409);

  // Global collection (plans are not tenant data).
  const plan = await Plan.findById(payment.planId)
    .select('nombre')
    .session(session)
    .lean<{ nombre: string }>()
    .exec();

  const vatRatePct = env.INVOICE_VAT_RATE_PCT;
  if (vatRatePct !== payment.precio.ivaPct) {
    logger.warn('billing: invoice VAT rate differs from the payment snapshot', {
      tenantId,
      paymentId,
    });
  }
  const amounts = computeInvoiceAmounts(payment.precio.totalCop.toString(), vatRatePct);

  const draft = {
    status: 'pending_issue',
    provider: getInvoiceProvider().kind,
    buyer: payment.fiscalData
      ? { ...payment.fiscalData, taxResponsibilities: [...payment.fiscalData.taxResponsibilities] }
      : null,
    issuer: currentIssuer(),
    concept: buildInvoiceConcept(plan?.nombre ?? '—', payment.periodo),
    planId: payment.planId,
    planVersion: payment.planVersion,
    period: payment.periodo,
    paymentReference: payment.reference,
    paidAt: payment.finalizadoEn ?? now,
    currency: 'COP',
    vatRatePct,
    baseAmount: Types.Decimal128.fromString(amounts.baseAmount),
    vatAmount: Types.Decimal128.fromString(amounts.vatAmount),
    totalAmount: Types.Decimal128.fromString(amounts.totalAmount),
    number: null,
    cufe: null,
    pdfKey: null,
    xmlKey: null,
    issuedAt: null,
    issuedBy: null,
  };

  // `tenantId` and `paymentId` come from the (scoped) filter; the upsert inserts them.
  const result = await findOneAndUpdateScoped(
    Invoice,
    tenantId,
    { paymentId: payment._id },
    { $setOnInsert: draft },
    { upsert: true, new: true, session, includeResultMetadata: true, lean: true },
  ).exec();

  const raw = result as unknown as {
    value: { _id: Types.ObjectId } | null;
    lastErrorObject?: { updatedExisting?: boolean };
  };
  if (!raw.value) throw new AppError('No se pudo crear la factura', 500);
  const created = raw.lastErrorObject?.updatedExisting !== true;
  if (created) logger.info('billing: invoice created', { tenantId, paymentId, invoiceId: raw.value._id.toString() });
  return { created, invoiceId: raw.value._id.toString() };
}

/**
 * Asks the configured provider to issue the invoice. Runs AFTER the activation transaction commits,
 * never inside it. Swallows and logs any failure: the invoice already exists and waits in the
 * superadmin queue, so a provider error must never undo or fail the payment.
 */
export async function requestInvoiceIssue(tenantId: string, invoiceId: string): Promise<void> {
  try {
    await getInvoiceProvider().requestIssue({ tenantId, invoiceId });
    logger.info('billing: invoice pending manual issue', { tenantId, invoiceId });
  } catch {
    logger.warn('billing: invoice issue request failed', { tenantId, invoiceId });
  }
}

/** Invoice summaries of a page of payments, keyed by payment id (one scoped query). */
export async function getInvoiceSummariesByPayment(
  tenantId: string,
  paymentIds: Types.ObjectId[],
): Promise<Map<string, IInvoiceSummary>> {
  if (paymentIds.length === 0) return new Map();
  const docs = await findScoped(Invoice, tenantId, { paymentId: { $in: paymentIds } })
    .select('paymentId status number issuedAt')
    .lean<(Pick<InvoiceLean, '_id' | 'paymentId' | 'status' | 'number' | 'issuedAt'>)[]>()
    .exec();
  return new Map(docs.map((d) => [d.paymentId.toString(), toInvoiceSummary(d)]));
}

/**
 * Resolves how the principal user downloads an invoice file. The scoped lookup runs BEFORE the
 * storage is touched: an invoice of another tenant is a 404 and never reaches the bucket.
 */
export async function getInvoiceFileAccess(
  tenantId: string,
  invoiceId: string,
  kind: InvoiceFileKind,
): Promise<InvoiceFileAccess> {
  const invoice = await findByIdScoped(Invoice, tenantId, invoiceId)
    .select('status number pdfKey xmlKey')
    .lean<Pick<InvoiceLean, '_id' | 'status' | 'number' | 'pdfKey' | 'xmlKey'>>()
    .exec();
  if (!invoice) throw new AppError('Factura no encontrada.', 404);
  if (invoice.status !== 'issued') throw new AppError('La factura aún no se ha emitido.', 409);

  const key = kind === 'pdf' ? invoice.pdfKey : invoice.xmlKey;
  if (!key) throw new AppError('Archivo de factura no disponible.', 404);

  const storage = getMediaStorage();
  logger.info('billing: invoice file downloaded', { tenantId, invoiceId, kind });

  const url = await storage.urlFirmada(key, INVOICE_SIGNED_URL_TTL_S);
  if (url) return { mode: 'redirect', url };

  const file = await storage.leer(key);
  return {
    mode: 'stream',
    stream: file.stream,
    mimeType: kind === 'pdf' ? 'application/pdf' : 'application/xml',
    sizeBytes: file.tamanoBytes,
    fileName: `factura-${invoice.number ?? invoiceId}.${kind}`,
  };
}
