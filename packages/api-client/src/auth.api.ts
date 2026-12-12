import type {
  ChangeOwnPasswordRequest,
  IMobileLoginResponse,
  IMobileTokens,
  MobileChangePasswordRequest,
  ISessionProfile,
  ISessionUser,
  LoginRequest,
  MobileLoginRequest,
} from '@sofiapp/shared/auth';
import type { HttpTransport } from './transport.js';

export interface AuthApi {
  /** Web login: the API sets the session cookies and returns the session. */
  login(dto: LoginRequest): Promise<ISessionUser>;
  /** Session plus `subscriptionRequired` (ADR 0025 §6). */
  me(): Promise<ISessionProfile>;
  logout(): Promise<void>;
  changeOwnPassword(dto: ChangeOwnPasswordRequest): Promise<void>;
  /** Mobile login (MOB-01): tokens in the body. The app stores them in its `TokenStore`. */
  mobileLogin(dto: MobileLoginRequest): Promise<IMobileLoginResponse>;
  /** Ends the mobile session of this device (MOB-01, MOB-02). Always resolves on 204. */
  mobileLogout(refreshToken: string): Promise<void>;
  /**
   * MOB-10 D8: changes one's own password from the app. Every other session ends; this device gets
   * new tokens, so the app stays signed in.
   */
  mobileChangePassword(dto: MobileChangePasswordRequest): Promise<IMobileTokens>;
}

/** Auth and session endpoints (MOB-03). The tenant always comes from the token, never from here. */
export function createAuthApi(transport: HttpTransport): AuthApi {
  return {
    login: (dto) => transport.request<ISessionUser>({ method: 'POST', path: '/auth/login', body: dto, authenticated: false }),
    me: () => transport.request<ISessionProfile>({ method: 'GET', path: '/auth/me' }),
    logout: () => transport.request<void>({ method: 'POST', path: '/auth/logout' }),
    changeOwnPassword: (dto) => transport.request<void>({ method: 'PATCH', path: '/auth/me/password', body: dto }),
    mobileChangePassword: (dto) =>
      transport.request<IMobileTokens>({ method: 'POST', path: '/auth/mobile/password', body: dto }),
    mobileLogin: (dto) =>
      transport.request<IMobileLoginResponse>({ method: 'POST', path: '/auth/mobile/login', body: dto, authenticated: false }),
    mobileLogout: (refreshToken) =>
      transport.request<void>({
        method: 'POST',
        path: '/auth/mobile/logout',
        body: { refreshToken },
        authenticated: false,
      }),
  };
}
