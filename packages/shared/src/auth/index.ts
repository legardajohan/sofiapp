// `@sofiapp/shared/auth` (MOB-03): what `core` and `api-client` may import from `shared`.
// Never billing (ADR 0025 D6).
export { USER_ROLES, COMPANY_ROLES, MOBILE_PLATFORMS } from './roles.js';
export type { UserRole, CompanyRole, MobilePlatform } from './roles.js';
export {
  loginBodySchema,
  mobileLoginBodySchema,
  refreshTokenBodySchema,
  changeOwnPasswordBodySchema,
} from './auth.schemas.js';
export type {
  LoginRequest,
  MobileLoginRequest,
  RefreshTokenRequest,
  ChangeOwnPasswordRequest,
  ISessionUser,
  IMobileTokens,
  IMobileLoginResponse,
} from './auth.schemas.js';
export { TENANT_SUSPENDED } from '../access-errors.js';
export type { AccessErrorCode } from '../access-errors.js';
