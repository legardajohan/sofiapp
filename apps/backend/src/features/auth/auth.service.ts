import { randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { findByIdScoped, findOneAndUpdateScoped } from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { User } from '../users/user.model.js';
import { parseDurationToMs } from '../../utils/cookies.util.js';
import { notifySessionsRevoked, revokeUserSessions } from './session.service.js';
import {
  issueRefreshToken,
  revokeDeviceFamilies,
  findFamilyDevice,
  revokeFamily,
  rotateRefreshToken,
  tryVerifyRefreshJwt,
} from './refresh-token.service.js';
import { mapUserToSession } from './auth.types.js';
import { removeDevice } from '../devices/device.service.js';
import type {
  IMobileLoginResult,
  IMobileTokens,
  ISessionProfile,
  ISessionUser,
  ISessionUserSource,
  MobileChangePasswordDTO,
  MobileLoginDTO,
} from './auth.types.js';
import { isTenantEnabled } from '../billing/tenant-enablement.service.js';

const CREDENTIALS_ERROR = 'Credenciales inválidas.';
const BCRYPT_ROUNDS = 10;

interface ILoginResult {
  token: string;
  csrfToken: string;
  session: ISessionUser;
}

export interface IAuthCookies {
  token: string;
  csrfToken: string;
}

type UserWithPassword = ISessionUserSource & {
  passwordHash: string;
  activo: boolean;
  eliminado?: boolean;
};
type UserActivo = ISessionUserSource & { activo: boolean; eliminado?: boolean };

/**
 * Firma el JWT de sesión. `iat` explícito solo tras una revocación (ver `changeOwnPassword`).
 * `expiresIn` solo lo pasa el móvil (MOB-01); la web sigue con `JWT_EXPIRES_IN`.
 */
function firmarSesion(session: ISessionUser, iat?: number, expiresIn?: string): string {
  // AUTH-04: el claim es `rolEmpresa` (ya traducido si el documento aún no estaba migrado).
  return jwt.sign(
    {
      sub: session.sub,
      tenantId: session.tenantId,
      rol: session.rol,
      rolEmpresa: session.rolEmpresa,
      ...(iat !== undefined ? { iat } : {}),
    },
    env.JWT_SECRET,
    { expiresIn: (expiresIn ?? env.JWT_EXPIRES_IN) as jwt.SignOptions['expiresIn'] },
  );
}

function nuevoCsrf(): string {
  return randomBytes(32).toString('hex');
}

/** Credenciales válidas de un usuario activo y no eliminado; si no, el mismo `401` genérico. */
async function verifyCredentials(email: string, password: string): Promise<UserWithPassword> {
  // Excepción documentada: el login resuelve el tenant por email (ADR 0003), sin repositorio scoped.
  const user = await User.findOne({ email }).select('+passwordHash').lean<UserWithPassword>();

  if (!user || !user.activo || user.eliminado) {
    throw new AppError(CREDENTIALS_ERROR, 401);
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError(CREDENTIALS_ERROR, 401);
  }
  return user;
}

export async function login(email: string, password: string): Promise<ILoginResult> {
  const user = await verifyCredentials(email, password);
  const session = mapUserToSession(user);
  return { token: firmarSesion(session), csrfToken: nuevoCsrf(), session };
}

// ─── Mobile sessions (MOB-01, ADR 0027 D4–D5) ───────────────────────────────────

function mobileAccessTokens(session: ISessionUser, refreshToken: string): IMobileTokens {
  return {
    accessToken: firmarSesion(session, undefined, env.JWT_MOBILE_ACCESS_EXPIRES_IN),
    refreshToken,
    accessTokenExpiresIn: Math.floor(parseDurationToMs(env.JWT_MOBILE_ACCESS_EXPIRES_IN) / 1000),
  };
}

/** Tokens in the body, never cookies. The superadmin has no mobile app (ADR 0027 D9). */
export async function mobileLogin(dto: MobileLoginDTO): Promise<IMobileLoginResult> {
  const user = await verifyCredentials(dto.email, dto.password);
  if (user.rol !== 'admin' || !user.tenantId) {
    throw new AppError('La app móvil es solo para usuarios de empresa.', 403);
  }
  const tenantId = user.tenantId.toString();
  const userId = user._id.toString();

  await revokeDeviceFamilies(tenantId, userId, dto.deviceId);
  const refreshToken = await issueRefreshToken(tenantId, userId, {
    deviceId: dto.deviceId,
    platform: dto.platform,
  });
  const session = mapUserToSession(user);
  return { ...mobileAccessTokens(session, refreshToken), user: session };
}

export async function refreshMobileSession(refreshToken: string): Promise<IMobileTokens> {
  const rotation = await rotateRefreshToken(refreshToken);
  return mobileAccessTokens(mapUserToSession(rotation.user), rotation.refreshToken);
}

/** Idempotent: an expired, revoked or unknown token still ends in 204. */
export async function mobileLogout(refreshToken: string): Promise<void> {
  const claims = tryVerifyRefreshJwt(refreshToken, { ignoreExpiration: true });
  if (!claims) return;
  await revokeFamily(claims.tenantId, claims.fam);
  // MOB-02: the device that logs out stops receiving pushes.
  const device = await findFamilyDevice(claims.tenantId, claims.fam);
  if (device) await removeDevice(claims.tenantId, device.userId, device.deviceId);
}

export async function getProfile(sub: string, tenantId: string | null): Promise<ISessionProfile> {
  const user = await User.findById(sub).lean<UserActivo>();

  if (!user || !user.activo || user.eliminado) {
    throw new AppError(CREDENTIALS_ERROR, 401);
  }

  // ADR 0025 §6: tells the UI to block; `tenantId` comes from the token (null for the superadmin).
  const subscriptionRequired = tenantId ? !(await isTenantEnabled(tenantId)) : false;
  return { ...mapUserToSession(user), subscriptionRequired };
}

interface IPasswordChange {
  user: UserWithPassword;
  /** `iat` (seconds) for a token that must survive the revocation just made. */
  freshIat: number;
}

/**
 * AUTH-05 / MOB-10: verifies the current password, stores the new one and revokes **every** session of
 * the user (web, mobile refresh tokens and push devices) in one transaction, then audits and cuts the
 * live sockets. Each caller then hands a new session to the client that asked.
 *
 * `isTokenRevoked` compares `iat <= revokedAt` by the second: a token signed in the same second as the
 * revocation would be born revoked, so the new one is dated the next second.
 */
async function applyOwnPasswordChange(
  tenantId: string,
  sub: string,
  actual: string,
  nueva: string,
): Promise<IPasswordChange> {
  const user = await findByIdScoped(User, tenantId, sub)
    .select('+passwordHash')
    .lean<UserWithPassword>();
  if (!user || !user.activo || user.eliminado) throw new AppError(CREDENTIALS_ERROR, 401);

  if (!(await bcrypt.compare(actual, user.passwordHash))) {
    throw new AppError('La contraseña actual no es correcta.', 400);
  }

  const passwordHash = await bcrypt.hash(nueva, BCRYPT_ROUNDS);
  const revokedAt = await mongoose.connection.transaction(async (session) => {
    await findOneAndUpdateScoped(User, tenantId, { _id: user._id }, { $set: { passwordHash } }, { session });
    return revokeUserSessions(tenantId, sub, session);
  });

  await recordAuditEvent(tenantId, {
    actorId: sub,
    accion: 'user.password_changed',
    entidad: 'user',
    entidadId: sub,
    antes: {},
    despues: {},
  });
  // Corta los sockets de las demás sesiones; el cliente actual reconecta con la cookie nueva.
  await notifySessionsRevoked(tenantId, sub);

  return { user, freshIat: Math.floor(revokedAt.getTime() / 1000) + 1 };
}

/** AUTH-05: web. The request in flight stays signed in with new cookies. */
export async function changeOwnPassword(
  tenantId: string,
  sub: string,
  actual: string,
  nueva: string,
): Promise<IAuthCookies> {
  const { user, freshIat } = await applyOwnPasswordChange(tenantId, sub, actual, nueva);
  return { token: firmarSesion(mapUserToSession(user), freshIat), csrfToken: nuevoCsrf() };
}

/**
 * MOB-10 D8: the same change from the app. Every other session ends (web, other phones), and this
 * device gets a new refresh token (issued after the revocation) and an access token dated after it,
 * so the app stays signed in. Tenant and user always come from the token, never from the body.
 */
export async function changeOwnPasswordMobile(
  tenantId: string,
  sub: string,
  dto: MobileChangePasswordDTO,
): Promise<IMobileTokens> {
  const { user, freshIat } = await applyOwnPasswordChange(tenantId, sub, dto.actual, dto.nueva);
  const refreshToken = await issueRefreshToken(tenantId, sub, { deviceId: dto.deviceId, platform: dto.platform });
  return {
    accessToken: firmarSesion(mapUserToSession(user), freshIat, env.JWT_MOBILE_ACCESS_EXPIRES_IN),
    refreshToken,
    accessTokenExpiresIn: Math.floor(parseDurationToMs(env.JWT_MOBILE_ACCESS_EXPIRES_IN) / 1000),
  };
}
