// `@sofiapp/shared/auth` (MOB-03): what `core` and `api-client` may import from `shared`.
// Never billing (ADR 0027 D6).
export { USER_ROLES, COMPANY_ROLES, MOBILE_PLATFORMS } from './roles.js';
export type { UserRole, CompanyRole, MobilePlatform } from './roles.js';
export {
  loginBodySchema,
  mobileLoginBodySchema,
  refreshTokenBodySchema,
  changeOwnPasswordBodySchema,
  mobileChangePasswordBodySchema,
  PASSWORD_MIN_LENGTH,
} from './auth.schemas.js';
export type {
  LoginRequest,
  MobileLoginRequest,
  RefreshTokenRequest,
  ChangeOwnPasswordRequest,
  MobileChangePasswordRequest,
  ISessionUser,
  ISessionProfile,
  IMobileTokens,
  IMobileLoginResponse,
} from './auth.schemas.js';
export {
  SUBSCRIPTION_REQUIRED_CODE,
  SESSION_REVOKED_CODE,
  SOCKET_ERROR_CODES,
  USAGE_LIMIT_CODE,
} from '../access-errors.js';
export type { AccessErrorCode, SocketErrorCode } from '../access-errors.js';
