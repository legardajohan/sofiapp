import { PERIODOS_COBRO, type PeriodoCobro } from '@sofiapp/shared';

// HU-BILL-01: la periodicidad ya no es atributo del plan. Cada plan tiene un precio COP por periodo
// de cobro (`precios`), todos opcionales; el orden es el de presentación (menor a mayor duración).
export { PERIODOS_COBRO };
export type { PeriodoCobro };

export const PERIODO_LABELS: Record<PeriodoCobro, string> = {
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

/** Precio COP (IVA incluido) por periodo, como string decimal (ADR 0005). `null` = no se ofrece. */
export type PreciosPlan = Record<PeriodoCobro, string | null>;

/** Savings % of each period vs paying monthly, derived by the backend (ADR 0024 §3). `mensual` is always null. */
export type PlanSavings = Record<PeriodoCobro, number | null>;

export interface IPlanLimites {
  usuarios: number;
  // `administradores` se agregó en la ampliación HU-SAAS-02 v2: los planes creados ANTES pueden no
  // tenerlo. Opcional para que la UI lo maneje de forma segura (formateo → "—").
  administradores?: number;
  mensajesMes: number;
  leads: number;
  campanasMes: number;
}

// Snapshot de un costo dentro de la fotografía financiera (dinero como string, ver ADR 0005).
export interface ICostoSnapshot {
  concepto: string;
  currency: 'COP' | 'USD';
  valorOriginal: string;
  tasaUsada?: string;
  valorConvertidoCop: string;
}

// Fotografía financiera del plan. Ausente en planes antiguos o sin catálogo de costos → "pendiente".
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

// Estado de la TRM devuelta por GET /api/admin/exchange-rate/vigente.
export type EstadoTasa = 'CURRENT' | 'STALE' | 'MANUAL' | 'UNAVAILABLE';

export interface IExchangeRateResumen {
  tasaCopPorUsd: string; // decimal como string (ver ADR 0005)
  fuente: string;
  fechaVigencia: string;
}

export interface IExchangeRateVigente {
  estado: EstadoTasa;
  tasa: IExchangeRateResumen | null; // null solo cuando estado === 'UNAVAILABLE'
}

export interface IPlan {
  _id: string;
  nombre: string;
  descripcion?: string;
  limites: IPlanLimites;
  // Campos de la ampliación v2: opcionales para tolerar planes antiguos aún no migrados.
  perfilesPermitidos?: string[];
  numeroVersion?: number;
  fotografiaFinanciera?: IFotografiaFinanciera;
  /** Precio de REFERENCIA en USD (costeo); lo que se cobra está en `precios`. */
  precio: number;
  precios: PreciosPlan;
  /** Level in the catalog (1 = most basic). Null on legacy plans without one. */
  tier: number | null;
  /** Only one plan can be featured at a time (ADR 0024 §2). */
  featured: boolean;
  savingsPct: PlanSavings;
  /** Activo y con al menos un precio: se puede pagar desde la app. */
  pagable: boolean;
  costoEstimado?: number;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}
