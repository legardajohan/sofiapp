import { apiClient } from './apiClient.js';
import type {
  CreateTenantPayload,
  AssignPlanPayload,
  IAssignPlanResponse,
  IAdminSubscription,
  ICreateTenantResponse,
  ChangePlanPayload,
  IChangePlanResponse,
  UpdateTenantPayload,
  TenantsListResponse,
  ITenant,
  IUsageResponse,
} from '../features/admin-tenants/types/index.js';

export const getAdminTenants = async (params: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<TenantsListResponse> => {
  const res = await apiClient.get<TenantsListResponse>('/admin/tenants', { params });
  return res.data;
};

export const createAdminTenant = async (
  payload: CreateTenantPayload
): Promise<ICreateTenantResponse> => {
  const res = await apiClient.post<ICreateTenantResponse>('/admin/tenants', payload);
  return res.data;
};

export const updateAdminTenant = async (
  id: string,
  payload: UpdateTenantPayload
): Promise<ITenant> => {
  const res = await apiClient.patch<ITenant>(`/admin/tenants/${id}`, payload);
  return res.data;
};

export const deleteAdminTenant = async (id: string): Promise<void> => {
  await apiClient.delete(`/admin/tenants/${id}`);
};

export const updateAdminTenantStatus = async (
  id: string,
  estado: 'activo' | 'suspendido'
): Promise<ITenant> => {
  const res = await apiClient.patch<ITenant>(`/admin/tenants/${id}/status`, { estado });
  return res.data;
};

export const assignTenantPlan = async (
  id: string,
  payload: AssignPlanPayload
): Promise<IAssignPlanResponse> => {
  const res = await apiClient.patch<IAssignPlanResponse>(`/admin/tenants/${id}/plan`, payload);
  return res.data;
};

/** «Cambiar plan»: swaps the plan keeping period and validity (HU-SAAS-05). */
export const changeTenantPlan = async (
  id: string,
  payload: ChangePlanPayload
): Promise<IChangePlanResponse> => {
  const res = await apiClient.patch<IChangePlanResponse>(`/admin/tenants/${id}/plan/change`, payload);
  return res.data;
};

export const getTenantSubscription = async (id: string): Promise<IAdminSubscription> => {
  const res = await apiClient.get<IAdminSubscription>(`/admin/tenants/${id}/subscription`);
  return res.data;
};

export const getTenantUsage = async (id: string): Promise<IUsageResponse> => {
  const res = await apiClient.get<IUsageResponse>(`/admin/tenants/${id}/usage`);
  return res.data;
};

// ── AUTH-05: usuario principal de la empresa (solo superadmin) ──────────────────────────────

export interface IPrincipalTenant {
  id: string;
  nombre: string;
  email: string;
}

export const getTenantPrincipal = async (id: string): Promise<IPrincipalTenant> => {
  const res = await apiClient.get<IPrincipalTenant>(`/admin/tenants/${id}/principal`);
  return res.data;
};

/** Restablece la contraseña del usuario principal de la empresa y cierra sus sesiones. */
export const resetTenantPrincipalPassword = async (id: string, password: string): Promise<void> => {
  await apiClient.post(`/admin/tenants/${id}/principal/password`, { password });
};
