import type { ISessionUser, LoginRequest } from '@sofiapp/shared/auth';
import { authApi } from '../../api/auth-client.js';

// MOB-03: thin web facade over `@sofiapp/api-client`; same signatures as before.
export type { ISessionUser };
export type LoginDTO = LoginRequest;

export function login(dto: LoginDTO): Promise<ISessionUser> {
  return authApi.login(dto);
}

export function fetchMe(): Promise<ISessionUser> {
  return authApi.me();
}

export function logout(): Promise<void> {
  return authApi.logout();
}
