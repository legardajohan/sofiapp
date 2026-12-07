import { Schema, model } from 'mongoose';
import { MOBILE_PLATFORMS, type IDeviceTokenDocument } from './device.types.js';

/** Devices that have not registered in this long are considered abandoned and dropped. */
export const DEVICE_IDLE_TTL_SECONDS = 60 * 24 * 60 * 60;

const DeviceTokenSchema = new Schema<IDeviceTokenDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deviceId: { type: String, required: true },
    platform: { type: String, enum: MOBILE_PLATFORMS, required: true },
    token: { type: String, required: true },
    appVersion: { type: String, required: true },
    lastSeenAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// One record per user and device: registering again updates it.
DeviceTokenSchema.index({ tenantId: 1, userId: 1, deviceId: 1 }, { unique: true });
// Inside a tenant a push token belongs to a single user (shared phone, user switch).
DeviceTokenSchema.index({ tenantId: 1, token: 1 }, { unique: true });
DeviceTokenSchema.index({ lastSeenAt: 1 }, { expireAfterSeconds: DEVICE_IDLE_TTL_SECONDS });

export const DeviceToken = model<IDeviceTokenDocument>('DeviceToken', DeviceTokenSchema, 'device_tokens');
