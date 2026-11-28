import type { Readable } from 'node:stream';
import type { Document, Types } from 'mongoose';
import type { PeriodoCobro } from '@sofiapp/shared';
import type { InvoiceProviderKind } from '../../integrations/invoicing/invoice-provider.interface.js';
import type { IFiscalData } from '../billing/billing.types.js';

export const INVOICE_STATUSES = ['pending_issue', 'issued'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_FILE_KINDS = ['pdf', 'xml'] as const;
export type InvoiceFileKind = (typeof INVOICE_FILE_KINDS)[number];

/** Lifetime of the signed download URL (decision of the product owner, not configurable). */
export const INVOICE_SIGNED_URL_TTL_S = 300;
/** Per-file cap of the invoice PDF and XML. */
export const INVOICE_MAX_FILE_BYTES = 5 * 1024 * 1024;

export type IInvoiceBuyer = IFiscalData;

export interface IInvoiceIssuer {
  legalName: string;
  nit: string | null;
  checkDigit: string | null;
  address: string | null;
  city: string | null;
  email: string | null;
}

export interface IInvoice {
  tenantId: Types.ObjectId;
  paymentId: Types.ObjectId;
  status: InvoiceStatus;
  provider: InvoiceProviderKind;
  /** Null only for payments created before HU-BILL-02 (no fiscal snapshot). */
  buyer: IInvoiceBuyer | null;
  issuer: IInvoiceIssuer;
  /** Spanish: read by the buyer. */
  concept: string;
  planId: Types.ObjectId;
  planVersion: number;
  /** Legacy values ('mensual', …) copied from `payment.periodo`. */
  period: PeriodoCobro;
  paymentReference: string;
  paidAt: Date;
  currency: 'COP';
  vatRatePct: string;
  baseAmount: Types.Decimal128;
  vatAmount: Types.Decimal128;
  totalAmount: Types.Decimal128;
  number: string | null;
  cufe: string | null;
  pdfKey: string | null;
  xmlKey: string | null;
  issuedAt: Date | null;
  /** Superadmin userId. */
  issuedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}
export interface IInvoiceDocument extends IInvoice, Document {}

export interface ICreatePendingInvoiceResult {
  created: boolean;
  invoiceId: string;
}

/** Tenant side (payment history). Never carries the CUFE, storage keys or issuer data. */
export interface IInvoiceSummary {
  id: string;
  status: InvoiceStatus;
  number: string | null;
  issuedAt: string | null;
}

export interface IAdminInvoiceListItem {
  id: string;
  tenantId: string;
  tenantName: string;
  buyerLegalName: string | null;
  totalAmount: string;
  createdAt: string;
  ageHours: number;
}

export interface IPaginatedAdminInvoices {
  data: IAdminInvoiceListItem[];
  page: number;
  limit: number;
  total: number;
}

/** `pdfKey` / `xmlKey` never leave the backend (ADR 0008: the key is not a URL and is not exposed). */
export interface IAdminInvoiceDetail {
  id: string;
  tenantId: string;
  tenantName: string;
  status: InvoiceStatus;
  buyer: IInvoiceBuyer | null;
  buyerMissing: boolean;
  issuer: IInvoiceIssuer;
  issuerIncomplete: boolean;
  concept: string;
  period: PeriodoCobro;
  planId: string;
  planVersion: number;
  paymentReference: string;
  paidAt: string;
  currency: 'COP';
  vatRatePct: string;
  baseAmount: string;
  vatAmount: string;
  totalAmount: string;
  number: string | null;
  cufe: string | null;
  issuedAt: string | null;
  issuedBy: string | null;
  createdAt: string;
  ageHours: number;
}

export interface IssueInvoiceDTO {
  number: string;
  cufe: string;
}

export interface IInvoiceUploadedFiles {
  pdf: Express.Multer.File;
  xml: Express.Multer.File;
}

export type InvoiceFileAccess =
  | { mode: 'redirect'; url: string }
  | { mode: 'stream'; stream: Readable; mimeType: string; sizeBytes: number; fileName: string };
