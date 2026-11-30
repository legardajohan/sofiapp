import type { FiscalDocumentType, InvoiceStatus, PeriodoCobro, TaxResponsibility } from '../../billing/types/index.js';

export type { InvoiceStatus };

/** Mirror of the backend `invoice.types.ts` (HU-BILL-07). Money always travels as a string. */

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

export interface IInvoiceBuyer {
  documentType: FiscalDocumentType;
  documentNumber: string;
  checkDigit: string | null;
  legalName: string;
  billingEmail: string;
  phone: string;
  address: string;
  state: string;
  city: string;
  taxResponsibilities: TaxResponsibility[];
}

export interface IInvoiceIssuer {
  legalName: string;
  nit: string | null;
  checkDigit: string | null;
  address: string | null;
  city: string | null;
  email: string | null;
}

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

export interface IssueInvoicePayload {
  number: string;
  cufe: string;
  pdf: File;
  xml: File;
}
