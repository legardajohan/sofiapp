import type { Types } from 'mongoose';
import { resolverRolEmpresa } from '../users/user.rol-empresa.js';
import type { RolEmpresa, UserRol } from '../users/user.types.js';
import {
  MOBILE_PLATFORMS,
  type ChangeOwnPasswordRequest,
  type MobileChangePasswordRequest,
  type IMobileLoginResponse,
  type IMobileTokens,
  type ISessionUser,
  type LoginRequest,
  type MobileLoginRequest,
  type MobilePlatform,
  type RefreshTokenRequest,
} from '@sofiapp/shared/auth';

// MOB-03: request and session shapes live in `@sofiapp/shared/auth`; legacy names stay as aliases.
export type LoginDTO = LoginRequest;

// ─── Mobile sessions (MOB-01, ADR 0027) ──────────────────────────────────────────

export { MOBILE_PLATFORMS };
export type { MobilePlatform, IMobileTokens };
export type MobileLoginDTO = MobileLoginRequest;
export type RefreshTokenDTO = RefreshTokenRequest;
export type IMobileLoginResult = IMobileLoginResponse;

export type ChangeOwnPasswordDTO = ChangeOwnPasswordRequest;
export type MobileChangePasswordDTO = MobileChangePasswordRequest;

export type { ISessionUser };

/** `GET /api/auth/me` response: the session plus the gating flag (ADR 0025 §6). */
export type { ISessionProfile } from '@sofiapp/shared/auth';

export interface ISessionUserSource {
  _id: Types.ObjectId;
  nombre: string;
  email: string;
  rol: UserRol;
  rolEmpresa?: RolEmpresa;
  /** Solo en documentos aún no migrados (AUTH-02). */
  subrol?: unknown;
  tenantId: Types.ObjectId | null;
  esPrincipal?: boolean;
  puedeGestionarAdministradores?: boolean;
}

export function mapUserToSession(user: ISessionUserSource): ISessionUser {
  return {
    sub: user._id.toString(),
    nombre: user.nombre,
    email: user.email,
    rol: user.rol,
    ...(user.rol === 'admin' ? { rolEmpresa: resolverRolEmpresa(user) } : {}),
    tenantId: user.tenantId ? user.tenantId.toString() : null,
    esPrincipal: user.esPrincipal === true,
    puedeGestionarAdministradores: user.puedeGestionarAdministradores === true,
  };
}
