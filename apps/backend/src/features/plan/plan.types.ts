import type { Document, Types } from 'mongoose';
import type { z } from 'zod';
import type { PerfilBase } from '../admin-profile/admin-profile.constants.js';
import type { PeriodoCobro } from '@sofiapp/shared';
import type { Moneda } from '../../services/pricing/money.util.js';
import type { createPlanSchema, updatePlanSchema } from './plan.validation.js';

// Snapshot de un costo dentro de la fotografía financiera (conserva original, moneda y tasa usada).
export interface ICostoSnapshot {
  concepto: string;
  currency: Moneda;
  valorOriginal: string;
  tasaUsada?: string;
  valorConvertidoCop: string;
}

// Fotografía financiera: datos usados para el cálculo, congelados por versión del plan.
// Todo el dinero va como string (registro inmutable; no se hace aritmética sobre él).
export interface IFotografiaFinanciera {
  trmOficial: string;
  fechaVigenciaTrm: string;
  proteccionCambiariaPct: number;
  tasaEfectiva: string;
  subtotalAdministradoresCop: string;
  costosUnitarios: ICostoSnapshot[];
  costoOperativoCop: string;
  utilidadPct: number;
  precioSugeridoCop: string;
  precioSugeridoUsd: string;
  precioFinalCop: string;
  precioFinalUsd: string;
}

export interface IPlanLimites {
  usuarios: number; // total acumulado de usuarios del tenant
  administradores: number; // puestos/asientos comerciales incluidos (min 1); métrica de cuota
  mensajesMes: number; // mensajes outbound por periodo (YYYY-MM)
  leads: number; // total acumulado de clientes/leads del tenant
  campanasMes: number; // campañas lanzadas por periodo
}

/** Precio COP (IVA incluido, ADR 0005) por periodo de cobro. Todos opcionales (HU-BILL-01). */
export type IPreciosPlan = Partial<Record<PeriodoCobro, Types.Decimal128>>;
/** Entrada: string decimal por periodo. */
export type PreciosPlanDTO = Partial<Record<PeriodoCobro, string>>;
/** Salida: los 4 periodos siempre presentes, string o `null`. */
export type PreciosPlanResponse = Record<PeriodoCobro, string | null>;

/** Derived, not persisted (ADR 0024 §3). Always the 4 periods; `mensual` is always null. */
export type PlanSavingsResponse = Record<PeriodoCobro, number | null>;

export interface IPlan {
  nombre: string;
  descripcion?: string; // texto comercial breve (máx. 500)
  limites: IPlanLimites;
  // Perfiles BASE globales habilitados en el plan (subconjunto de PERFILES_BASE). Las etiquetas
  // propias de cada tenant (admin_profiles) NO se listan aquí; se combinan en tiempo de uso.
  perfilesPermitidos: PerfilBase[];
  /** Precio de REFERENCIA en USD para el costeo (HU-SAAS-02); no es lo que se cobra. */
  precio: number;
  /** Lo que se cobra en Wompi, en COP con IVA incluido, por periodo. */
  precios?: IPreciosPlan;
  costoEstimado?: number; // para rentabilidad: margen = precio - costoEstimado
  activo: boolean;
  numeroVersion?: number; // versión del plan (default 1); se incrementa con "nueva versión"
  fotografiaFinanciera?: IFotografiaFinanciera; // snapshot de referencia del superadmin
  /** Catalog level (ADR 0024 §1). Absent on legacy plans until `migrate:plan-catalog` runs. */
  tier?: number;
  /** At most one plan is featured (ADR 0024 §2). */
  featured?: boolean;
}

export interface IPlanDocument extends IPlan, Document {}

export interface IPlanResponse {
  _id: string;
  nombre: string;
  descripcion?: string;
  limites: IPlanLimites;
  perfilesPermitidos: PerfilBase[];
  precio: number;
  precios: PreciosPlanResponse;
  /** Derivado (no se persiste): activo y con al menos un precio. */
  pagable: boolean;
  costoEstimado?: number;
  activo: boolean;
  numeroVersion: number;
  fotografiaFinanciera?: IFotografiaFinanciera;
  tier: number | null;
  featured: boolean;
  savingsPct: PlanSavingsResponse;
  createdAt: string;
  updatedAt: string;
}

// Zod = fuente única del tipo de entrada
export type CreatePlanDTO = z.infer<typeof createPlanSchema.shape.body>;
export type UpdatePlanDTO = z.infer<typeof updatePlanSchema.shape.body>;
