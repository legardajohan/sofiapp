import { Schema, model } from 'mongoose';
import { CARD_BRANDS, PAYMENT_METHOD_STATUSES } from './billing.types.js';
import type { IPaymentMethodDocument } from './billing.types.js';

// HU-BILL-04 (ADR 0026 §4): the minimum about a saved card. Never the card token, the BIN, the
// holder or Wompi's body. `strict: 'throw'` makes an unexpected field fail instead of being dropped.

const AcceptanceSchema = new Schema(
  {
    recurringVersion: { type: String, required: true },
    acceptedAt: { type: Date, required: true },
    ip: { type: String, required: true },
    wompiAcceptanceToken: { type: String, required: true },
    wompiPersonalDataAuthToken: { type: String, required: true },
  },
  { _id: false, strict: 'throw' },
);

const PaymentMethodSchema = new Schema<IPaymentMethodDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    provider: { type: String, enum: ['wompi'], default: 'wompi', required: true },
    type: { type: String, enum: ['CARD'], default: 'CARD', required: true },
    providerPaymentSourceId: { type: String, required: true },
    brand: { type: String, enum: CARD_BRANDS, required: true },
    last4: { type: String, required: true, match: /^\d{4}$/ },
    expMonth: { type: Number, min: 1, max: 12, default: null },
    expYear: { type: Number, min: 2000, max: 2100, default: null },
    status: { type: String, enum: PAYMENT_METHOD_STATUSES, default: 'active', required: true },
    acceptance: { type: AcceptanceSchema, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    removedAt: { type: Date, default: null },
    removedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, collection: 'payment_methods', strict: 'throw' },
);

// One active card per tenant: the database enforces it even with two concurrent saves.
PaymentMethodSchema.index(
  { tenantId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } },
);
PaymentMethodSchema.index({ providerPaymentSourceId: 1 }, { unique: true });

export const PaymentMethod = model<IPaymentMethodDocument>('PaymentMethod', PaymentMethodSchema);
