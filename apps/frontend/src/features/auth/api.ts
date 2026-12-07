import type { ISessionProfile, ISessionUser, LoginRequest } from '@sofiapp/shared/auth';
import { authApi } from '../../api/auth-client.js';

// MOB-03: thin web facade over `@sofiapp/api-client`; same signatures as before.
export type { ISessionProfile, ISessionUser };
export type LoginDTO = LoginRequest;

export function login(dto: LoginDTO): Promise<ISessionUser> {
  return authApi.login(dto);
}

/** The session plus `subscriptionRequired` (ADR 0025 §6). */
export function fetchMe(): Promise<ISessionProfile> {
  return authApi.me();
}

export function logout(): Promise<void> {
  return authApi.logout();
}
