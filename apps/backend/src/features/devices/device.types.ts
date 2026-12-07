import type { Document, Types } from 'mongoose';
import type { MobilePlatform } from '../auth/auth.types.js';

export { MOBILE_PLATFORMS, type MobilePlatform } from '../auth/auth.types.js';

/**
 * Push token of a mobile device (MOB-02, ADR 0025 D8). One document per user and device; the
 * device is identified by the same `deviceId` the mobile login uses (MOB-01).
 *
 * Tenant-scoped: read and write only through the `*Scoped` helpers.
 */
export interface IDeviceToken {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  /** Per-install UUID, the same one sent to `POST /api/auth/mobile/login`. */
  deviceId: string;
  platform: MobilePlatform;
  /** Expo push token (`ExponentPushToken[...]`). Never returned by the API. */
  token: string;
  appVersion: string;
  /** Refreshed on every registration; a TTL index drops devices idle for 60 days. */
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDeviceTokenDocument extends IDeviceToken, Document {}

export interface RegisterDeviceDTO {
  deviceId: string;
  platform: MobilePlatform;
  token: string;
  appVersion: string;
}

/** What the API returns: never the push token itself. */
export interface IDeviceResponse {
  deviceId: string;
  platform: MobilePlatform;
  appVersion: string;
  lastSeenAt: string;
}
