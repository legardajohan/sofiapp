import { SESSION_REVOKED_CODE } from '@sofiapp/shared/auth';
import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';
import { isTokenRevoked } from '../features/auth/session.service.js';
import { verifyAccessToken } from '../features/auth/access-token.js';
import type { SafeUser } from '../types/express.js';

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * MOB-01: if the `Authorization` header exists only the Bearer counts (a malformed header never
 * falls back to the cookie, because CSRF was skipped for it). Otherwise, the `token` cookie (web).
 */
export function readAccessToken(req: Request): string | undefined {
  const header = req.get('Authorization');
  if (header !== undefined) return BEARER.exec(header)?.[1];
  return req.cookies?.token as string | undefined;
}

/**
 * Autentica por Bearer (móvil, MOB-01) o por la cookie `token` (web). Desde AUTH-03 además rechaza
 * los JWT revocados (usuario desactivado, rol cambiado o contraseña restablecida). No consulta
 * `User`: solo la lista de revocación, donde la ausencia de documento significa sesión válida
 * (ADR 0016). Un refresh token nunca sirve como access token.
 */
export const authenticateJWT: RequestHandler = async (req, res, next) => {
  const token = readAccessToken(req);
  if (!token) {
    res.status(401).json({ message: 'No autenticado.' });
    return;
  }
  const claims = verifyAccessToken(token);
  if (!claims) {
    res.status(401).json({ message: 'Token inválido o expirado.' });
    return;
  }

  const user: SafeUser = {
    sub: claims.sub,
    tenantId: claims.tenantId ? new Types.ObjectId(claims.tenantId) : null,
    rol: claims.rol,
  };
  // AUTH-04: un token emitido antes del despliegue trae `subrol` (o nada); se traduce con la misma
  // tabla que la migración, así nadie pierde la sesión ni gana permisos (ADR 0017).
  if (user.rol === 'admin') user.rolEmpresa = claims.rolEmpresa;

  // El superadmin no pertenece a ningún tenant ni se gestiona desde uno: no tiene revocaciones.
  if (user.tenantId) {
    if (await isTokenRevoked(user.tenantId, user.sub, claims.iat)) {
      // MOB-05 D6: the code lets the mobile app tell a revoked session from an expired one.
      res.status(401).json({ message: 'Sesión revocada.', code: SESSION_REVOKED_CODE });
      return;
    }
  }

  req.user = user;
  next();
};
