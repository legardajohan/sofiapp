import type { IPlanLimites, PeriodoCobro } from './domain.js';

export interface CreatePlanPayload {
  nombre: string;
  descripcion?: string;
  limites: IPlanLimites;
  precio: number; // referencia de costeo, en USD
  /** COP con IVA incluido, string decimal. Un periodo ausente no se ofrece. */
  precios?: Partial<Record<PeriodoCobro, string>>;
  costoEstimado?: number; // en USD
  activo?: boolean;
}

export interface UpdatePlanPayload {
  nombre?: string;
  descripcion?: string;
  limites?: Partial<IPlanLimites>;
  precio?: number;
  /** `null` borra el precio de ese periodo. */
  precios?: Partial<Record<PeriodoCobro, string | null>>;
  costoEstimado?: number;
  activo?: boolean;
}
