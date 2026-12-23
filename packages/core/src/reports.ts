import type { CompanyRole } from '@sofiapp/shared/auth';
import { parsearGrupoQuery, perteneceAlGrupo } from '@sofiapp/shared/groups';
import type {
  AdvisorActivityDTO,
  AdvisorRowDTO,
  AdvisorTotalsDTO,
  HandoffRateDTO,
  PeakHoursDTO,
  ReportRangeParams,
  TopProductsDTO,
} from '@sofiapp/shared/reports';
import { formatInteger, formatPercent } from './format.js';
import type { UserRoleFilter } from './user-groups.js';

/**
 * Tenant reports (HU-REP-01…06): the pure logic the web and the mobile app share (MOB-17). The
 * figures always come from the backend; this only picks the period, words and orders what came back.
 */

// --- Period ---------------------------------------------------------------------------------------

export type PeriodPreset = 'todo' | '7d' | '30d' | 'mes' | 'personalizado';

/** The presets of the tenant reports, in the order the web shows them. */
export const REPORT_PERIOD_PRESETS: readonly PeriodPreset[] = ['7d', '30d', 'mes', 'personalizado'];
export const REPORT_DEFAULT_PRESET: PeriodPreset = '30d';

export const PERIOD_LABEL: Readonly<Record<PeriodPreset, string>> = {
  todo: 'Todo el historial',
  '7d': 'Últimos 7 días',
  '30d': 'Últimos 30 días',
  mes: 'Este mes',
  personalizado: 'Fechas personalizadas',
};

/** `YYYY-MM-DD` of the local day: «today» for whoever looks at the report. */
export function civilDay(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

function lastDays(today: Date, days: number): Required<ReportRangeParams> {
  const from = new Date(today);
  from.setDate(from.getDate() - (days - 1));
  return { desde: civilDay(from), hasta: civilDay(today) };
}

/** The range of a preset; `todo` and `personalizado` give none (the caller adds the custom dates). */
export function rangeForPreset(preset: PeriodPreset, today: Date): ReportRangeParams {
  if (preset === '7d') return lastDays(today, 7);
  if (preset === '30d') return lastDays(today, 30);
  if (preset === 'mes') return { desde: civilDay(new Date(today.getFullYear(), today.getMonth(), 1)), hasta: civilDay(today) };
  return {};
}

export interface EffectiveRange {
  range: ReportRangeParams;
  /** The custom range ends before it starts: it is not sent (it would be a 400). */
  inverted: boolean;
}

/** The range to send for a preset and, in custom mode, its raw dates (`''` = not chosen). */
export function effectiveRange(preset: PeriodPreset, from: string, to: string, today: Date): EffectiveRange {
  if (preset !== 'personalizado') return { range: rangeForPreset(preset, today), inverted: false };
  const inverted = from !== '' && to !== '' && to < from;
  if (inverted) return { range: {}, inverted };
  return { range: { ...(from ? { desde: from } : {}), ...(to ? { hasta: to } : {}) }, inverted };
}

// The range comes back as UTC midnight → end of day: read in UTC so it does not move a day.
const rangeDay = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const rangeDayYear = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** «Del 3 nov al 2 dic de 2026». */
export function formatReportRange(from: string, to: string): string {
  return `Del ${rangeDay.format(new Date(from))} al ${rangeDayYear.format(new Date(to))}`;
}

// --- Formats --------------------------------------------------------------------------------------

const integer = new Intl.NumberFormat('es-CO');

/** `45 000` → `12 h 30 min`; `2 700` → `45 min`; `20` → `menos de 1 min`; `0` → `0 min`. */
export function formatActiveTime(seconds: number): string {
  if (seconds <= 0) return '0 min';
  const totalMinutes = Math.floor(seconds / 60);
  if (totalMinutes === 0) return 'menos de 1 min';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${integer.format(hours)} h` : `${integer.format(hours)} h ${minutes} min`;
}

/** `45 000` → `12:30` (hours:minutes), where everything must line up. */
export function formatHoursMinutes(seconds: number): string {
  const totalMinutes = Math.max(0, Math.floor(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  return `${integer.format(hours)}:${String(totalMinutes % 60).padStart(2, '0')}`;
}

const twoDigits = (n: number): string => String(n).padStart(2, '0');

/** `10` → `10:00`. */
export function formatHour(hour: number): string {
  return `${twoDigits(hour)}:00`;
}

/** `10` → `10:00–11:00`: «at 10» is ambiguous between the point and the whole hour. */
export function formatHourSlot(hour: number): string {
  return `${formatHour(hour)}–${formatHour((hour + 1) % 24)}`;
}

// `YYYY-MM-DD` is a calendar day, not an instant: read in UTC so it does not move a day.
const shortDay = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDay = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('es-CO', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** `2026-09-22` → `22 sept`. */
export function formatDayShort(day: string): string {
  return shortDay.format(new Date(`${day}T00:00:00Z`));
}

/** `2026-09-22` → `martes, 22 de septiembre`. */
export function formatDayLong(day: string): string {
  return longDay.format(new Date(`${day}T00:00:00Z`));
}

/** `2026-09-01` → `sept 2026`. */
export function formatMonth(day: string): string {
  return monthYear.format(new Date(`${day}T00:00:00Z`));
}

// --- Productivity (HU-REP-01, AUTH-06) ------------------------------------------------------------

export type AdvisorSortField =
  | 'nombre'
  | 'conversacionesAtendidas'
  | 'asignadasActivas'
  | 'ventas'
  | 'tasaCierre'
  | 'segundosActivos';
export type SortOrder = 'asc' | 'desc';

export const ADVISOR_SORT_LABEL: Readonly<Record<AdvisorSortField, string>> = {
  nombre: 'Nombre',
  conversacionesAtendidas: 'Atendidas',
  asignadasActivas: 'Asignadas activas',
  ventas: 'Ventas',
  tasaCierre: 'Tasa de cierre',
  segundosActivos: 'Tiempo activo',
};

/** The direction a field starts in: names A→Z, figures highest first. */
export function defaultOrder(field: AdvisorSortField): SortOrder {
  return field === 'nombre' ? 'asc' : 'desc';
}

/** Sorted by `field`; ties by name. */
export function sortAdvisorRows<T extends AdvisorRowDTO>(rows: readonly T[], field: AdvisorSortField, order: SortOrder): T[] {
  const dir = order === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const byName = a.nombre.localeCompare(b.nombre, 'es');
    if (field === 'nombre') return byName * dir;
    return (a[field] - b[field]) * dir || byName;
  });
}

/** Does the row fall in the «role + person» filter? The backend's membership rule. */
export function rowInFilter(row: AdvisorRowDTO, filter: UserRoleFilter | undefined): boolean {
  if (!filter?.group) return true;
  if (filter.person) return row.asesorId === filter.person;
  const group = parsearGrupoQuery(filter.group);
  if (!group) return true;
  if (group.tipo === 'usuario') return row.asesorId === group.usuarioId;
  return perteneceAlGrupo(
    { id: row.asesorId, rolEmpresa: row.rolEmpresa, coordinadorId: row.coordinadorId, esPrincipal: row.esPrincipal },
    group,
  );
}

/** Totals of the visible rows (with a filter, «no advisor» belongs to no group). */
export function advisorTotals(rows: readonly AdvisorRowDTO[]): AdvisorTotalsDTO {
  const sum = (k: 'conversacionesAtendidas' | 'asignadasActivas' | 'ventas' | 'segundosActivos'): number =>
    rows.reduce((s, r) => s + r[k], 0);
  const handled = sum('conversacionesAtendidas');
  const sales = sum('ventas');
  return {
    asesores: rows.length,
    conversacionesAtendidas: handled,
    asignadasActivas: sum('asignadasActivas'),
    ventas: sales,
    tasaCierre: handled ? sales / handled : 0,
    segundosActivos: sum('segundosActivos'),
  };
}

/** The role sections, advisors first: a person is only compared with their own role. */
export const ROLE_SECTIONS: ReadonlyArray<{ role: CompanyRole; label: string }> = [
  { role: 'asesor', label: 'Asesores' },
  { role: 'coordinador', label: 'Coordinadores' },
  { role: 'administrador', label: 'Administradores' },
];

/** A row without a company role counts as an advisor (legacy users). */
export function roleOf(row: { rolEmpresa: CompanyRole | null }): CompanyRole {
  return row.rolEmpresa ?? 'asesor';
}

export interface RoleSection<T> {
  role: CompanyRole;
  label: string;
  rows: T[];
}

/** The rows split by role, in the order of `ROLE_SECTIONS`, without empty sections. */
export function sectionsByRole<T extends AdvisorRowDTO>(rows: readonly T[]): RoleSection<T>[] {
  return ROLE_SECTIONS.map((s) => ({ ...s, rows: rows.filter((r) => roleOf(r) === s.role) })).filter(
    (s) => s.rows.length > 0,
  );
}

/** People with something to chart: they handled a conversation or closed a sale. */
export function rowsWithFigures<T extends AdvisorRowDTO>(rows: readonly T[]): T[] {
  return rows.filter((r) => r.conversacionesAtendidas > 0 || r.ventas > 0);
}

/** The roles present among `rows`, in section order. */
export function rolesPresent(rows: readonly AdvisorRowDTO[]): CompanyRole[] {
  return ROLE_SECTIONS.filter((s) => rows.some((r) => roleOf(r) === s.role)).map((s) => s.role);
}

export type ChartRole = CompanyRole | 'todos';

/** The rows of a role, or all of them. */
export function rowsForRole<T extends AdvisorRowDTO>(rows: readonly T[], role: ChartRole): T[] {
  return role === 'todos' ? [...rows] : rows.filter((r) => roleOf(r) === role);
}

// --- Active time (HU-REP-06) ----------------------------------------------------------------------

/** How many people get their own color; the rest go to «Otros». */
export const ACTIVITY_SERIES_COLORS = 5;

export interface ActivitySeries {
  key: string;
  label: string;
  /** 0..4 = the n-th chart color; `'others'` = the neutral one. Each app maps it to its tokens. */
  color: number | 'others';
  ids: string[];
}

/**
 * The chart series. The color follows the person, not the filter: it is given over the full list
 * (by total time), and picking someone only hides the rest, without repainting them.
 */
export function buildActivitySeries(activity: AdvisorActivityDTO, personId?: string): ActivitySeries[] {
  const all: ActivitySeries[] = activity.asesores.slice(0, ACTIVITY_SERIES_COLORS).map((a, i) => ({
    key: `a${i}`,
    label: a.nombre,
    color: i,
    ids: [a.asesorId],
  }));
  const rest = activity.asesores.slice(ACTIVITY_SERIES_COLORS);
  if (rest.length > 0) {
    all.push({ key: 'otros', label: `Otros (${rest.length})`, color: 'others', ids: rest.map((a) => a.asesorId) });
  }
  if (!personId) return all;
  const picked = all.find((s) => s.ids.includes(personId));
  if (!picked) return [];
  const name = activity.asesores.find((a) => a.asesorId === personId)?.nombre ?? picked.label;
  return [{ ...picked, label: name, ids: [personId] }];
}

/** Seconds of each series in each period. */
export function activityPoints(
  activity: AdvisorActivityDTO,
  series: readonly ActivitySeries[],
): Array<{ periodo: string; values: Record<string, number> }> {
  return activity.periodos.map((p) => ({
    periodo: p.periodo,
    values: Object.fromEntries(
      series.map((s) => [s.key, p.porAsesor.filter((f) => s.ids.includes(f.asesorId)).reduce((t, f) => t + f.segundos, 0)]),
    ),
  }));
}

// --- Top products (HU-REP-03) ---------------------------------------------------------------------

export type TopProductRowKind = 'producto' | 'otros' | 'resto';

export interface TopProductRow {
  key: string;
  nombre: string;
  conversaciones: number;
  share: number;
  kind: TopProductRowKind;
  /** «140 (36,8 %)»: the count and, in parentheses, its share of the classified conversations. */
  label: string;
}

/** The ranking and, at the end, the two rows that are not a specific product. */
export function topProductRows(report: TopProductsDTO): TopProductRow[] {
  const rows: Omit<TopProductRow, 'label'>[] = report.ranking.map((p) => ({
    key: p.clave,
    nombre: p.nombre,
    conversaciones: p.conversaciones,
    share: p.share,
    kind: 'producto',
  }));
  if (report.restantes.conversaciones > 0) {
    rows.push({
      key: '__resto',
      nombre: `Resto de productos (${formatInteger(report.restantes.productos)})`,
      conversaciones: report.restantes.conversaciones,
      share: report.restantes.share,
      kind: 'resto',
    });
  }
  if (report.otros.conversaciones > 0) {
    rows.push({ key: '__otros', nombre: 'Otros temas', ...report.otros, kind: 'otros' });
  }
  return rows.map((r) => ({ ...r, label: `${formatInteger(r.conversaciones)} (${formatPercent(r.share)})` }));
}

// --- Handoff rate and peak hours (HU-REP-02, HU-REP-04) ------------------------------------------

/** Handoffs beyond one per conversation: threads that escalated again. */
export function repeatedHandoffs(report: Pick<HandoffRateDTO, 'handoffsRegistrados' | 'transferidas'>): number {
  return Math.max(0, report.handoffsRegistrados - report.transferidas);
}

/** Received messages per day of the range. */
export function dailyAverage(report: Pick<PeakHoursDTO, 'totales' | 'porDia'>): number {
  return report.porDia.length ? report.totales.entrantes / report.porDia.length : 0;
}

/** The peak hour's share of everything received; `null` without a peak. */
export function peakShare(report: Pick<PeakHoursDTO, 'totales' | 'pico'>): number | null {
  return report.pico && report.totales.entrantes > 0 ? report.pico.entrantes / report.totales.entrantes : null;
}
