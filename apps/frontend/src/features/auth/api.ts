import { apiClient } from '../../api/apiClient.js';
import type { RolEmpresa, UserRol } from '../../stores/authStore.js';

export interface LoginDTO {
  email: string;
  password: string;
}

export interface ISessionUser {
  sub: string;
  nombre: string;
  email: string;
  rol: UserRol;
  rolEmpresa?: RolEmpresa;
  tenantId: string | null;
  esPrincipal: boolean;
  puedeGestionarAdministradores: boolean;
}

export interface ISessionProfile extends ISessionUser {
  /** ADR 0025 §6: true when the tenant is NOT enabled; always false for the superadmin. */
  subscriptionRequired: boolean;
}

export async function login(dto: LoginDTO): Promise<ISessionUser> {
  const { data } = await apiClient.post<ISessionUser>('/auth/login', dto);
  return data;
}

export async function fetchMe(): Promise<ISessionProfile> {
  const { data } = await apiClient.get<ISessionProfile>('/auth/me');
  return data;
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout');
}
