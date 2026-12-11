import { Schema, model } from 'mongoose';
import { DELETION_REQUEST_STATUSES, type IAccountDeletionRequestDocument } from './account.types.js';

// Tenant-scoped (MOB-05 D1). Read and write only through the `*Scoped` helpers.
const AccountDeletionRequestSchema = new Schema<IAccountDeletionRequestDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: DELETION_REQUEST_STATUSES, required: true, default: 'pending' },
    requestedAt: { type: Date, required: true },
    source: { type: String, enum: ['mobile'], required: true, default: 'mobile' },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'account_deletion_requests' },
);

// At most one pending request per user: requesting again returns the same one.
AccountDeletionRequestSchema.index(
  { tenantId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_per_user' },
);
// Pending list of the administrators, newest first.
AccountDeletionRequestSchema.index({ tenantId: 1, status: 1, requestedAt: -1 });

export const AccountDeletionRequest = model<IAccountDeletionRequestDocument>(
  'AccountDeletionRequest',
  AccountDeletionRequestSchema,
);
