import type { CompanyRole } from '../auth/roles.js';
import type { HandoffReason } from '../inbox/inbox.types.js';

/**
 * Tenant reports (HU-REP-01…06), shared by the web and the mobile app (MOB-17). Mirrors of the
 * backend `I*Response` types in `features/reports/reports.types.ts`; legacy Spanish field names are
 * kept as the API sends them (rule 8).
 */

export const GRANULARITIES = ['dia', 'semana', 'mes'] as const;
export type Granularity = (typeof GRANULARITIES)[number];

/** The ranking sizes offered by the apps (the API accepts 1..50). */
export const TOP_OPTIONS = [5, 10, 20] as const;
export type TopOption = (typeof TOP_OPTIONS)[number];
export const TOP_DEFAULT: TopOption = 10;

/** Days `YYYY-MM-DD`. Without them the backend uses the last 30 days. */
export interface ReportRangeParams {
  desde?: string;
  hasta?: string;
}

/** `grupo` uses the `serializarGrupoQuery` syntax (AUTH-06). */
export interface AdvisorReportParams extends ReportRangeParams {
  grupo?: string;
}

export type HandoffRateParams = ReportRangeParams;

export interface TopProductsParams extends ReportRangeParams {
  top?: number;
}

/** `tz` is optional: the API client fills it with the device zone when left out. */
export interface PeakHoursParams extends ReportRangeParams {
  tz?: string;
}

export interface AdvisorActivityParams extends ReportRangeParams {
  tz?: string;
  granularidad?: Granularity;
  asesorId?: string;
  grupo?: string;
}

export interface ReportRange {
  desde: string;
  hasta: string;
}

/** AUTH-06: role and team of a row, to compare people only within the same role. */
export interface RowRole {
  rolEmpresa: CompanyRole | null;
  coordinadorId: string | null;
  esPrincipal: boolean;
}

export interface AdvisorRowDTO extends RowRole {
  asesorId: string;
  nombre: string;
  activo: boolean;
  conversacionesAtendidas: number;
  asignadasActivas: number;
  ventas: number;
  /** Fraction 0–1. */
  tasaCierre: number;
  /** Active time in the range (HU-REP-06), in seconds. */
  segundosActivos: number;
}

export interface AdvisorTotalsDTO {
  asesores: number;
  conversacionesAtendidas: number;
  asignadasActivas: number;
  ventas: number;
  tasaCierre: number;
  segundosActivos: number;
}

export interface AdvisorReportDTO {
  generadoAt: string;
  rango: ReportRange;
  totales: AdvisorTotalsDTO;
  porAsesor: AdvisorRowDTO[];
  sinAsignar: { conversacionesAtendidas: number; ventas: number };
}

export interface HandoffReasonRowDTO {
  motivo: HandoffReason;
  conversaciones: number;
}

export interface HandoffRateDTO {
  generadoAt: string;
  rango: ReportRange;
  conversacionesIa: number;
  transferidas: number;
  resueltasPorIa: number;
  /** Handoff events (≥ transferidas: a thread can escalate again). */
  handoffsRegistrados: number;
  /** Fraction 0–1. */
  tasaEscalamiento: number;
  /** Every reason, always present, in priority order. */
  transferidasPorMotivo: HandoffReasonRowDTO[];
}

export interface TopProductRowDTO {
  clave: string;
  nombre: string;
  /** `false` = the product is no longer in the knowledge base. */
  enCatalogo: boolean;
  conversaciones: number;
  /** Fraction 0–1 of the classified conversations. */
  share: number;
}

export interface TopProductsDTO {
  generadoAt: string;
  rango: ReportRange;
  catalogoDisponible: boolean;
  totalConsultas: number;
  clasificadas: number;
  sinClasificar: number;
  ranking: TopProductRowDTO[];
  otros: { conversaciones: number; share: number };
  restantes: { productos: number; conversaciones: number; share: number };
}

export interface MessageVolumeDTO {
  total: number;
  /** What customers write: the demand. */
  entrantes: number;
  salientes: number;
}

export interface PeakHoursDTO {
  generadoAt: string;
  rango: ReportRange;
  /** IANA zone the backend grouped by. */
  timezone: string;
  totales: { mensajes: number; entrantes: number; salientes: number };
  /** Always 24 rows, 0..23. */
  porHora: Array<MessageVolumeDTO & { hora: number }>;
  /** One per day of the range, `YYYY-MM-DD`. */
  porDia: Array<MessageVolumeDTO & { fecha: string }>;
  pico: { hora: number; entrantes: number } | null;
  diaPico: { fecha: string; entrantes: number } | null;
}

export interface ActivityPeriodDTO {
  /** `YYYY-MM-DD` of the first day of the period (Monday for a week, day 1 for a month). */
  periodo: string;
  totalSegundos: number;
  porAsesor: Array<{ asesorId: string; segundos: number }>;
}

export interface ActivityPersonDTO extends RowRole {
  asesorId: string;
  nombre: string;
  totalSegundos: number;
}

export interface AdvisorActivityDTO {
  generadoAt: string;
  rango: ReportRange;
  granularidad: Granularity;
  timezone: string;
  /** By total time, highest first. */
  asesores: ActivityPersonDTO[];
  periodos: ActivityPeriodDTO[];
}
