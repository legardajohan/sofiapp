import { Schema, model } from 'mongoose';
import { MOBILE_PLATFORMS } from '../auth/auth.types.js';
import type { IAiConsentDocument } from './account.types.js';

// Tenant-scoped (MOB-05 D4). Read and write only through the `*Scoped` helpers.
const AiConsentSchema = new Schema<IAiConsentDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    textVersion: { type: String, required: true },
    acceptedAt: { type: Date, required: true },
    platform: { type: String, enum: MOBILE_PLATFORMS, required: true },
    appVersion: { type: String, required: true },
  },
  { collection: 'ai_consents' },
);

// One acceptance per user and text version; accepting again is a no-op.
AiConsentSchema.index({ tenantId: 1, userId: 1, textVersion: 1 }, { unique: true });
// Latest acceptance of a user.
AiConsentSchema.index({ tenantId: 1, userId: 1, acceptedAt: -1 });

export const AiConsent = model<IAiConsentDocument>('AiConsent', AiConsentSchema);
