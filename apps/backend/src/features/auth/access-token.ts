import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import type { SafeUser } from '../../types/express.js';
import { resolverRolEmpresa } from '../users/user.rol-empresa.js';
import type { RolEmpresa } from '../users/user.types.js';
import { REFRESH_TOKEN_TYPE } from './refresh-token.service.js';

/** Claims of a verified access token, shared by REST (`authenticateJWT`) and the socket gateway. */
export interface IAccessClaims {
  sub: string;
  /** `null` for the superadmin, who belongs to no tenant. */
  tenantId: string | null;
  rol: SafeUser['rol'];
  /** AUTH-04: translated from legacy tokens with the same table as the migration. */
  rolEmpresa: RolEmpresa;
  /** Seconds; compared against the revocation list (ADR 0016). */
  iat: number | undefined;
}

/**
 * Verifies an access token (MOB-02). Pure, no I/O: the revocation check stays with each caller
 * because it is async and each one reports it differently (HTTP 401 vs socket error).
 * A refresh token is never an access token (MOB-01). Returns `null` when the token is not valid.
 */
export function verifyAccessToken(token: string): IAccessClaims | null {
  let payload: Record<string, unknown>;
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (payload['typ'] === REFRESH_TOKEN_TYPE) return null;

  const tenantRaw = payload['tenantId'];
  return {
    sub: String(payload['sub']),
    tenantId: tenantRaw ? String(tenantRaw) : null,
    rol: payload['rol'] as SafeUser['rol'],
    rolEmpresa: resolverRolEmpresa(payload),
    iat: typeof payload['iat'] === 'number' ? payload['iat'] : undefined,
  };
}
