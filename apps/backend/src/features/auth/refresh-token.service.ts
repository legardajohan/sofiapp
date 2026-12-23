import { createHash, randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { Types, type ClientSession } from 'mongoose';
import { env } from '../../config/env.js';
import {
  createScoped,
  findByIdScoped,
  findOneAndUpdateScoped,
  findOneScoped,
  updateManyScoped,
} from '../../repositories/base.repository.js';
import { SESSION_REVOKED_CODE } from '@sofiapp/shared/auth';
import { AppError } from '../../utils/AppError.js';
import { User } from '../users/user.model.js';
import type { ISessionUserSource, MobilePlatform } from './auth.types.js';
import { RefreshToken, type IRefreshToken } from './refresh-token.model.js';

// Mobile refresh tokens (MOB-01, ADR 0027 D5). The refresh token is a JWT signed by the server, so
// the tenantId used by /refresh comes from a server-signed token (rule 2) and not from the client.

type TenantId = string | Types.ObjectId;

const REFRESH_AUDIENCE = 'sofiapp-refresh';
export const REFRESH_TOKEN_TYPE = 'refresh';
const INVALID_SESSION = 'Sesión inválida o expirada.';

/**
 * MOB-05 D6: a session revoked on purpose (ADR 0016) or a user no longer active. Same message, plus
 * `code: 'SESSION_REVOKED'` so the app shows "access unavailable" instead of the login.
 */
function revokedSession(): AppError {
  return new AppError(INVALID_SESSION, 401, { code: SESSION_REVOKED_CODE });
}
const DAY_MS = 24 * 60 * 60 * 1000;

export interface IRefreshClaims {
  sub: string;
  tenantId: string;
  fam: string;
  jti: string;
}

export interface IIssueRefreshOptions {
  deviceId: string;
  platform: MobilePlatform;
  /** Omitted on login (new family); given on rotation (same family). */
  family?: string;
}

export interface IRefreshRotation {
  tenantId: string;
  user: ISessionUserSource;
  refreshToken: string;
}

type RefreshableUser = ISessionUserSource & { activo: boolean; eliminado?: boolean };

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function parseClaims(payload: unknown): IRefreshClaims | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Record<string, unknown>;
  const { sub, tenantId, fam, jti, typ } = p;
  if (typ !== REFRESH_TOKEN_TYPE) return null;
  if (typeof sub !== 'string' || !Types.ObjectId.isValid(sub)) return null;
  if (typeof tenantId !== 'string' || !Types.ObjectId.isValid(tenantId)) return null;
  if (typeof fam !== 'string' || typeof jti !== 'string') return null;
  return { sub, tenantId, fam, jti };
}

/** Verifies signature, audience and shape. Returns `null` instead of throwing. */
export function tryVerifyRefreshJwt(
  token: string,
  opts: { ignoreExpiration?: boolean } = {},
): IRefreshClaims | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      audience: REFRESH_AUDIENCE,
      ignoreExpiration: opts.ignoreExpiration === true,
    });
    return parseClaims(payload);
  } catch {
    return null;
  }
}

export function verifyRefreshJwt(token: string): IRefreshClaims {
  const claims = tryVerifyRefreshJwt(token);
  if (!claims) throw new AppError(INVALID_SESSION, 401);
  return claims;
}

/** Signs a refresh token and stores only its hash. The plain token is returned once. */
export async function issueRefreshToken(
  tenantId: string,
  userId: string,
  opts: IIssueRefreshOptions,
  session?: ClientSession,
): Promise<string> {
  const family = opts.family ?? randomUUID();
  const ttlSeconds = env.MOBILE_REFRESH_TTL_DAYS * (DAY_MS / 1000);
  const token = jwt.sign(
    { sub: userId, tenantId, fam: family, jti: randomUUID(), typ: REFRESH_TOKEN_TYPE },
    env.JWT_SECRET,
    { audience: REFRESH_AUDIENCE, expiresIn: ttlSeconds },
  );
  await createScoped(
    RefreshToken,
    tenantId,
    {
      userId: new Types.ObjectId(userId),
      deviceId: opts.deviceId,
      platform: opts.platform,
      family,
      tokenHash: hashRefreshToken(token),
      expiresAt: new Date(Date.now() + env.MOBILE_REFRESH_TTL_DAYS * DAY_MS),
    },
    session ? { session } : {},
  );
  return token;
}

/**
 * Single access check for refresh (ADR 0027 D5). Active and not deleted user of the tenant.
 * A tenant that is not enabled (no plan, expired or suspended) does not block the refresh, as it
 * does not block the web login: every tenant route answers 402 SUBSCRIPTION_REQUIRED (ADR 0025 §3,
 * ADR 0027 D14).
 */
export async function assertRefreshAccess(tenantId: string, userId: string): Promise<ISessionUserSource> {
  const user = await findByIdScoped(User, tenantId, userId).lean<RefreshableUser | null>();
  if (!user || !user.activo || user.eliminado) throw revokedSession();
  return user;
}

export async function revokeFamily(tenantId: TenantId, family: string): Promise<void> {
  await updateManyScoped(RefreshToken, tenantId, { family, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

/** User and device a refresh family was issued to (MOB-02: logout drops that device's push token). */
export async function findFamilyDevice(
  tenantId: TenantId,
  family: string,
): Promise<{ userId: string; deviceId: string } | null> {
  const doc = await findOneScoped(RefreshToken, tenantId, { family })
    .select('userId deviceId')
    .lean<Pick<IRefreshToken, 'userId' | 'deviceId'> | null>();
  return doc ? { userId: doc.userId.toString(), deviceId: doc.deviceId } : null;
}

/** A new login on the same device ends the previous logins of that device. */
export async function revokeDeviceFamilies(tenantId: string, userId: string, deviceId: string): Promise<void> {
  await updateManyScoped(
    RefreshToken,
    tenantId,
    { userId: new Types.ObjectId(userId), deviceId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

/** Called by `revokeUserSessions` (ADR 0016), inside its transaction when there is one. */
export async function revokeUserRefreshTokens(
  tenantId: TenantId,
  userId: string,
  session?: ClientSession,
): Promise<void> {
  if (!Types.ObjectId.isValid(userId)) return;
  await updateManyScoped(
    RefreshToken,
    tenantId,
    { userId: new Types.ObjectId(userId), revokedAt: null },
    { $set: { revokedAt: new Date() } },
    session ? { session } : {},
  );
}

/**
 * Consumes a refresh token and issues the next one of the same family. The consumption is a
 * conditional write: of two concurrent calls with the same token only one wins, and the loser is
 * handled as a reuse, which revokes the whole family.
 */
export async function rotateRefreshToken(token: string): Promise<IRefreshRotation> {
  const claims = verifyRefreshJwt(token);
  const tokenHash = hashRefreshToken(token);
  const now = new Date();

  const consumed = await findOneAndUpdateScoped(
    RefreshToken,
    claims.tenantId,
    { tokenHash, usedAt: null, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
    { new: true },
  ).lean<IRefreshToken | null>();

  if (!consumed) {
    const known = await findOneScoped(RefreshToken, claims.tenantId, { tokenHash })
      .select('family usedAt revokedAt')
      .lean<Pick<IRefreshToken, 'family' | 'usedAt' | 'revokedAt'> | null>();
    if (known?.usedAt) {
      // Reuse: revoke the family. No code: it is not the user's access that changed.
      await revokeFamily(claims.tenantId, known.family);
      throw new AppError(INVALID_SESSION, 401);
    }
    // Never used but revoked: logout elsewhere, re-login on the device or ADR 0016 revocation.
    if (known?.revokedAt) throw revokedSession();
    throw new AppError(INVALID_SESSION, 401);
  }
  if (consumed.userId.toString() !== claims.sub) throw new AppError(INVALID_SESSION, 401);

  const user = await assertRefreshAccess(claims.tenantId, claims.sub);
  const refreshToken = await issueRefreshToken(claims.tenantId, claims.sub, {
    deviceId: consumed.deviceId,
    platform: consumed.platform,
    family: consumed.family,
  });

  // A concurrent reuse may have revoked the family before the new token existed. Any revocation
  // that lands after this check also covers the new token (it matches `revokedAt: null`).
  const familyRevoked = await findOneScoped(RefreshToken, claims.tenantId, {
    family: consumed.family,
    revokedAt: { $ne: null },
  })
    .select('_id')
    .lean();
  if (familyRevoked) {
    await revokeFamily(claims.tenantId, consumed.family);
    throw new AppError(INVALID_SESSION, 401);
  }
  return { tenantId: claims.tenantId, user, refreshToken };
}
