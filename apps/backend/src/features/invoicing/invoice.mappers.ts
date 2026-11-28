import type { Types } from 'mongoose';
import type {
  IAdminInvoiceDetail,
  IAdminInvoiceListItem,
  IInvoice,
  IInvoiceSummary,
} from './invoice.types.js';

export type InvoiceLean = IInvoice & { _id: Types.ObjectId };

const HOUR_MS = 3_600_000;

/** Whole hours elapsed since `createdAt` (never negative). */
export function computeAgeHours(createdAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - createdAt.getTime()) / HOUR_MS));
}

export function toInvoiceSummary(
  invoice: Pick<InvoiceLean, '_id' | 'status' | 'number' | 'issuedAt'>,
): IInvoiceSummary {
  return {
    id: invoice._id.toString(),
    status: invoice.status,
    number: invoice.number,
    issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
  };
}

/** Minimal projection for the cross-tenant queue: no tax id, email, phone or address. */
export function toAdminInvoiceListItem(
  invoice: Pick<InvoiceLean, '_id' | 'tenantId' | 'createdAt' | 'totalAmount' | 'buyer'>,
  tenantName: string,
  now: Date,
): IAdminInvoiceListItem {
  return {
    id: invoice._id.toString(),
    tenantId: invoice.tenantId.toString(),
    tenantName,
    buyerLegalName: invoice.buyer?.legalName ?? null,
    totalAmount: invoice.totalAmount.toString(),
    createdAt: invoice.createdAt.toISOString(),
    ageHours: computeAgeHours(invoice.createdAt, now),
  };
}

/** Decimal128 → string (ADR 0005 §3). `pdfKey` / `xmlKey` are deliberately NOT mapped. */
export function toInvoiceDetail(
  invoice: InvoiceLean,
  tenantName: string,
  now: Date,
): IAdminInvoiceDetail {
  return {
    id: invoice._id.toString(),
    tenantId: invoice.tenantId.toString(),
    tenantName,
    status: invoice.status,
    buyer: invoice.buyer
      ? { ...invoice.buyer, taxResponsibilities: [...invoice.buyer.taxResponsibilities] }
      : null,
    buyerMissing: invoice.buyer === null || invoice.buyer === undefined,
    issuer: {
      legalName: invoice.issuer.legalName,
      nit: invoice.issuer.nit,
      checkDigit: invoice.issuer.checkDigit,
      address: invoice.issuer.address,
      city: invoice.issuer.city,
      email: invoice.issuer.email,
    },
    issuerIncomplete: !invoice.issuer.nit,
    concept: invoice.concept,
    period: invoice.period,
    planId: invoice.planId.toString(),
    planVersion: invoice.planVersion,
    paymentReference: invoice.paymentReference,
    paidAt: invoice.paidAt.toISOString(),
    currency: invoice.currency,
    vatRatePct: invoice.vatRatePct,
    baseAmount: invoice.baseAmount.toString(),
    vatAmount: invoice.vatAmount.toString(),
    totalAmount: invoice.totalAmount.toString(),
    number: invoice.number,
    cufe: invoice.cufe,
    issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
    issuedBy: invoice.issuedBy ? invoice.issuedBy.toString() : null,
    createdAt: invoice.createdAt.toISOString(),
    ageHours: computeAgeHours(invoice.createdAt, now),
  };
}
