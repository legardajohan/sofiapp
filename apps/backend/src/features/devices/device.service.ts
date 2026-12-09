import { Types, type ClientSession } from 'mongoose';
import {
  deleteManyScoped,
  deleteOneScoped,
  findOneAndUpdateScoped,
  findScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { DeviceToken } from './device.model.js';
import type { IDeviceResponse, IDeviceToken, RegisterDeviceDTO } from './device.types.js';

type TenantId = string | Types.ObjectId;

function toDeviceResponse(doc: IDeviceToken): IDeviceResponse {
  return {
    deviceId: doc.deviceId,
    platform: doc.platform,
    appVersion: doc.appVersion,
    lastSeenAt: doc.lastSeenAt.toISOString(),
  };
}

function isDuplicateKey(err: unknown): boolean {
  return (err as { code?: number } | null)?.code === 11000;
}

async function upsertDevice(
  tenantId: TenantId,
  userId: Types.ObjectId,
  dto: RegisterDeviceDTO,
): Promise<IDeviceToken | null> {
  // The push token belongs to one record per tenant: whoever had it before on another user or
  // another install (shared phone, reinstall) loses it, so a push never reaches the wrong person.
  await deleteManyScoped(DeviceToken, tenantId, {
    token: dto.token,
    $nor: [{ userId, deviceId: dto.deviceId }],
  });
  return findOneAndUpdateScoped(
    DeviceToken,
    tenantId,
    { userId, deviceId: dto.deviceId },
    { $set: { platform: dto.platform, token: dto.token, appVersion: dto.appVersion, lastSeenAt: new Date() } },
    { upsert: true, new: true },
  ).lean<IDeviceToken>();
}

/**
 * Registers or refreshes the caller's device (MOB-02). Idempotent per `deviceId`. A concurrent
 * registration of the same token can hit a unique index between both steps: one retry settles it.
 */
export async function registerDevice(
  tenantId: TenantId,
  userId: string,
  dto: RegisterDeviceDTO,
): Promise<IDeviceResponse> {
  const userOid = new Types.ObjectId(userId);
  let doc: IDeviceToken | null;
  try {
    doc = await upsertDevice(tenantId, userOid, dto);
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    doc = await upsertDevice(tenantId, userOid, dto);
  }
  if (!doc) throw new AppError('No se pudo registrar el dispositivo.', 500);
  return toDeviceResponse(doc);
}

/** Unregisters one of the caller's devices. Idempotent: a missing device is not an error. */
export async function removeDevice(tenantId: TenantId, userId: string, deviceId: string): Promise<void> {
  await deleteOneScoped(DeviceToken, tenantId, { userId: new Types.ObjectId(userId), deviceId });
}

/**
 * Drops every device of a user. Called by `revokeUserSessions` (ADR 0016) inside its transaction:
 * password change, deactivation, deletion and role change stop the pushes too.
 */
export async function removeUserDevices(
  tenantId: TenantId,
  userId: string,
  session?: ClientSession,
): Promise<void> {
  await deleteManyScoped(
    DeviceToken,
    tenantId,
    { userId: new Types.ObjectId(userId) },
    session ? { session } : {},
  );
}

/** Drops tokens the push provider reported as no longer registered (app uninstalled). */
export async function removeTokens(tenantId: TenantId, tokens: readonly string[]): Promise<void> {
  if (tokens.length === 0) return;
  await deleteManyScoped(DeviceToken, tenantId, { token: { $in: [...tokens] } });
}

/** Push tokens of a user, for the push worker. */
export async function listUserTokens(tenantId: TenantId, userId: string): Promise<string[]> {
  if (!Types.ObjectId.isValid(userId)) return [];
  const docs = await findScoped(DeviceToken, tenantId, { userId: new Types.ObjectId(userId) })
    .select('token')
    .lean<Array<Pick<IDeviceToken, 'token'>>>();
  return docs.map((d) => d.token);
}
