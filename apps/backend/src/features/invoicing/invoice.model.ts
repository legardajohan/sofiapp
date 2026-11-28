import { Schema, model } from 'mongoose';
import { PERIODOS_COBRO, FISCAL_DOCUMENT_TYPES, TAX_RESPONSIBILITIES } from '@sofiapp/shared';
import { INVOICE_STATUSES, type IInvoiceDocument } from './invoice.types.js';

// Same fields as the payment fiscal snapshot: what is invoiced does not change afterwards.
const BuyerSchema = new Schema(
  {
    documentType: { type: String, enum: FISCAL_DOCUMENT_TYPES, required: true },
    documentNumber: { type: String, required: true },
    checkDigit: { type: String, default: null },
    legalName: { type: String, required: true },
    billingEmail: { type: String, required: true },
    phone: { type: String, required: true },
    address: { type: String, required: true },
    state: { type: String, required: true },
    city: { type: String, required: true },
    taxResponsibilities: [{ type: String, enum: TAX_RESPONSIBILITIES }],
  },
  { _id: false },
);

const IssuerSchema = new Schema(
  {
    legalName: { type: String, required: true },
    nit: { type: String, default: null },
    checkDigit: { type: String, default: null },
    address: { type: String, default: null },
    city: { type: String, default: null },
    email: { type: String, default: null },
  },
  { _id: false },
);

const InvoiceSchema = new Schema<IInvoiceDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', required: true },
    status: { type: String, enum: INVOICE_STATUSES, required: true, default: 'pending_issue' },
    provider: { type: String, enum: ['manual'], required: true },
    buyer: { type: BuyerSchema, default: null },
    issuer: { type: IssuerSchema, required: true },
    concept: { type: String, required: true, maxlength: 300 },
    planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    planVersion: { type: Number, required: true },
    period: { type: String, enum: PERIODOS_COBRO, required: true },
    paymentReference: { type: String, required: true },
    paidAt: { type: Date, required: true },
    currency: { type: String, enum: ['COP'], default: 'COP', required: true },
    vatRatePct: { type: String, required: true },
    baseAmount: { type: Schema.Types.Decimal128, required: true },
    vatAmount: { type: Schema.Types.Decimal128, required: true },
    totalAmount: { type: Schema.Types.Decimal128, required: true },
    number: { type: String, default: null },
    cufe: { type: String, default: null },
    pdfKey: { type: String, default: null },
    xmlKey: { type: String, default: null },
    issuedAt: { type: Date, default: null },
    issuedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, collection: 'invoices' },
);

// One invoice per approved payment. Global like `payments.reference`: the payment `_id` is already
// unique across the whole database.
InvoiceSchema.index({ paymentId: 1 }, { unique: true });
InvoiceSchema.index({ tenantId: 1, paymentId: 1 });
// There is a single issuer (SofiApp), so its DIAN numbering is unique across the platform.
InvoiceSchema.index(
  { number: 1 },
  { unique: true, partialFilterExpression: { number: { $type: 'string' } } },
);
InvoiceSchema.index(
  { cufe: 1 },
  { unique: true, partialFilterExpression: { cufe: { $type: 'string' } } },
);
// Superadmin queue (docs/multi-tenancy.md §5.3): cross-tenant by nature, so it does NOT start with
// `tenantId`. Only the pending-invoice listing uses it.
InvoiceSchema.index({ status: 1, createdAt: 1 });

export const Invoice = model<IInvoiceDocument>('Invoice', InvoiceSchema);
