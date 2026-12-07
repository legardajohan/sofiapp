import { Schema, model, type Document, type Types } from 'mongoose';
import { MOBILE_PLATFORMS, type MobilePlatform } from './auth.types.js';

/**
 * Mobile refresh tokens (MOB-01, ADR 0025 D5). One document per issued token; every rotation of
 * the same login shares `family`. Only the SHA-256 of the token is stored, never the token itself.
 *
 * Tenant-scoped like any other collection: read and write only through the `*Scoped` helpers.
 */
export interface IRefreshToken {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  deviceId: string;
  platform: MobilePlatform;
  family: string;
  tokenHash: string;
  expiresAt: Date;
  /** Set when the token is rotated; a second use is a reuse and revokes the family. */
  usedAt: Date | null;
  /** Set on reuse, logout, re-login on the same device or session revocation (ADR 0016). */
  revokedAt: Date | null;
  createdAt: Date;
}

export interface IRefreshTokenDocument extends IRefreshToken, Document {}

const RefreshTokenSchema = new Schema<IRefreshTokenDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deviceId: { type: String, required: true },
    platform: { type: String, enum: MOBILE_PLATFORMS, required: true },
    family: { type: String, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

RefreshTokenSchema.index({ tenantId: 1, tokenHash: 1 }, { unique: true });
RefreshTokenSchema.index({ tenantId: 1, userId: 1 });
RefreshTokenSchema.index({ tenantId: 1, family: 1 });
RefreshTokenSchema.index({ tenantId: 1, userId: 1, deviceId: 1 });
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = model<IRefreshTokenDocument>(
  'RefreshToken',
  RefreshTokenSchema,
  'refresh_tokens',
);
