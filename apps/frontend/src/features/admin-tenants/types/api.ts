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
  planId?: string;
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

export interface UpdateTenantStatusPayload {
  estado: 'activo' | 'suspendido';
}

export interface TenantsListResponse {
  data: ITenant[];
  total: number;
  page: number;
  limit: number;
}
