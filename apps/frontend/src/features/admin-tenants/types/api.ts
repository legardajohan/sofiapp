import type { PeriodoCobro } from '@sofiapp/shared';
import type { IAdminSubscription, ITenant } from './domain.js';

export interface IAdminUserPayload {
  nombre: string;
  email: string;
  password: string;
}

export interface CreateTenantPayload {
  nombre: string;
  slug: string;
  nit?: string;
  contacto: { email: string; telefono: string };
  /** Creating with a plan activates it: the period is mandatory (HU-SAAS-05). */
  plan?: AssignPlanPayload;
  adminUser?: IAdminUserPayload;
}

export interface UpdateTenantPayload {
  nombre?: string;
  nit?: string;
  contacto?: { email?: string; telefono?: string };
  notasDeVoz?: { maxDuracionSegundos?: number; maxBytes?: number };
}

/** Manual activation: plan and billing period are both required (HU-BILL-03). */
export interface AssignPlanPayload {
  planId: string;
  period: PeriodoCobro;
}

export type IAssignPlanResponse = ITenant & { subscription: IAdminSubscription };

export type ICreateTenantResponse = ITenant & { subscription: IAdminSubscription | null };

/** «Cambiar plan» (HU-SAAS-05): only the plan travels; period and validity are kept. */
export interface ChangePlanPayload {
  planId: string;
}

export type IChangePlanResponse = IAssignPlanResponse;

export interface UpdateTenantStatusPayload {
  estado: 'activo' | 'suspendido';
}

export interface TenantsListResponse {
  data: ITenant[];
  total: number;
  page: number;
  limit: number;
}
