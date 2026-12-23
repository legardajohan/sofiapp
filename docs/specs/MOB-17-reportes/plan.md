# MOB-17 — Plan técnico

> El CÓMO de `spec.md`. Rama `feat/MOB-17` (sale de `mobile`; el PR va hacia `mobile`).

## Archivos a crear / tocar

### Paquetes compartidos

```
packages/shared/src/reports/reports.types.ts    NUEVO  DTOs de los cinco endpoints, params, constantes
packages/shared/src/reports/index.ts            NUEVO
packages/shared/package.json                    exports["./reports"]
packages/core/src/reports.ts                    NUEVO  periodo, formatos, productividad, series, filas
packages/core/src/reports.test.ts               NUEVO
packages/core/src/index.ts                      exports
packages/api-client/src/reports.api.ts          NUEVO  createReportsApi
packages/api-client/src/reports.keys.ts         NUEVO  reportsKeys
packages/api-client/src/reports.hooks.ts        NUEVO  createReportsHooks
packages/api-client/src/reports.test.ts         NUEVO
packages/api-client/src/index.ts                exports
```

### Backend

Sin cambios. Se corren `typecheck` y los tests de `features/reports/` (incluido el aislamiento). Solo
si la medición de D10 lo pide: `compression` en `apps/backend/src/app.ts`.

### Web (sin cambio visible)

```
apps/frontend/src/api/inbox-client.ts                              reportsApi
apps/frontend/src/api/reports.ts                                   delega en reportsApi (mismas firmas)
apps/frontend/src/features/reports/types/{api,domain,index}.ts     reexportan de @sofiapp/shared/reports
apps/frontend/src/features/reports/lib/{duracion-format,peak-hours-format}.ts   reexportan de core
apps/frontend/src/features/reports/hooks/use*.ts                   claves de reportsKeys
apps/frontend/src/features/reports/components/AdvisorTable.tsx     orden, filtro y totales de core
apps/frontend/src/features/reports/components/AdvisorBarsChart.tsx roles con cifras de core
apps/frontend/src/features/reports/components/AdvisorActivityChart.tsx  series de core
apps/frontend/src/features/reports/components/TopProductsChart.tsx filas de core
apps/frontend/src/features/reports/components/*KpiStrip.tsx        cálculos de core
apps/frontend/src/hooks/use-period-params.ts                       rangeForPreset de core
```

`ZONA_DEL_VISOR` (`lib/zona-visor.ts`) pasa a `deviceTimeZone` de core dentro de `reportsApi`; las
páginas dejan de pasar `tz`.

### Móvil

```
apps/mobile/package.json                         react-native-gifted-charts (npx expo install)
apps/mobile/src/lib/api.ts                       reportsApi
apps/mobile/app/(app)/reports.tsx                BORRAR (ComingSoon)
apps/mobile/app/(app)/reports/index.tsx          NUEVO  índice
apps/mobile/app/(app)/reports/advisors.tsx       NUEVO
apps/mobile/app/(app)/reports/handoff-rate.tsx   NUEVO
apps/mobile/app/(app)/reports/top-products.tsx   NUEVO
apps/mobile/app/(app)/reports/peak-hours.tsx     NUEVO
apps/mobile/app/(app)/_layout.tsx                Stack.Screen de las cinco rutas
apps/mobile/src/reports/hooks.ts                 reportsHooks, useCanSeeReports, useReportUsers
apps/mobile/src/reports/period.store.ts          preset y fechas (Zustand), rango efectivo
apps/mobile/src/reports/period-filter.tsx        chips + DayField desde/hasta, aviso de invertido
apps/mobile/src/reports/role-filter-sheet.tsx    «rol + persona» en una hoja
apps/mobile/src/reports/report-screen.tsx        ScrollView, RefreshControl, cuatro estados, 403
apps/mobile/src/reports/kpi-grid.tsx             cuadrícula de KPIs 2×N
apps/mobile/src/reports/chart-values.tsx         valores en texto de un gráfico
apps/mobile/src/reports/segmented.tsx            control segmentado (vista, granularidad, top)
apps/mobile/src/reports/reports-index.tsx
apps/mobile/src/reports/advisors/{advisors-screen,advisor-bars,advisor-activity,advisor-cards,sort-sheet}.tsx
apps/mobile/src/reports/handoff/handoff-screen.tsx
apps/mobile/src/reports/top-products/top-products-screen.tsx
apps/mobile/src/reports/peak-hours/peak-hours-screen.tsx
apps/mobile/src/reports/__fakes__/report-fixtures.ts
apps/mobile/src/reports/reports.test.tsx
apps/mobile/src/navigation/more-screen.test.tsx  Reportes por rol
apps/mobile/.maestro/reports.yaml                NUEVO
```

### Docs

`apps/mobile/CLAUDE.md` (estado, sección «Reportes (MOB-17)», Maestro) y `docs/plans/07-app-movil.md`
§5.2 («Lo que decidió la spec»).

## Contratos

### `@sofiapp/shared/reports`

```ts
export const GRANULARITIES = ['dia', 'semana', 'mes'] as const;
export type Granularity = (typeof GRANULARITIES)[number];
export const TOP_OPTIONS = [5, 10, 20] as const;
export const TOP_DEFAULT = 10;

export interface ReportRangeParams { desde?: string; hasta?: string }       // YYYY-MM-DD
export interface AdvisorReportParams extends ReportRangeParams { grupo?: string }
export interface TopProductsParams extends ReportRangeParams { top?: number }
export interface AdvisorActivityParams extends ReportRangeParams {
  granularidad?: Granularity; asesorId?: string; grupo?: string;
}
// tz no está en los params: lo agrega createReportsApi con la zona del dispositivo.

export interface RowRole { rolEmpresa: CompanyRole | null; coordinadorId: string | null; esPrincipal: boolean }
export interface AdvisorRowDTO extends RowRole { asesorId; nombre; activo; conversacionesAtendidas;
  asignadasActivas; ventas; tasaCierre; segundosActivos }
export interface AdvisorReportDTO { generadoAt; rango: { desde; hasta }; totales: AdvisorTotalsDTO;
  porAsesor: AdvisorRowDTO[]; sinAsignar: { conversacionesAtendidas; ventas } }
export interface HandoffRateDTO { …; transferidasPorMotivo: { motivo: HandoffReason; conversaciones }[] }
export interface TopProductsDTO { …; ranking: TopProductRowDTO[]; otros; restantes }
export interface PeakHoursDTO { …; timezone; porHora: (MessageVolumeDTO & { hora })[];
  porDia: (MessageVolumeDTO & { fecha })[]; pico; diaPico }
export interface AdvisorActivityDTO { …; granularidad; timezone; asesores; periodos }
```

`HandoffReason` sale de `@sofiapp/shared/inbox` (ya tiene los motivos por `HANDOFF_REASON_LABEL`);
`CompanyRole` de `@sofiapp/shared/auth`.

### `@sofiapp/core` (`reports`)

```ts
export type PeriodPreset = '7d' | '30d' | 'mes' | 'personalizado';
export const PERIOD_PRESETS: readonly PeriodPreset[];          // en el orden de la web
export const PERIOD_LABEL: Record<PeriodPreset | 'todo', string>;
export function civilDay(date: Date): string;                  // YYYY-MM-DD local (isoDia de la web)
export function rangeForPreset(preset, today: Date): { desde?: string; hasta?: string };
export function effectiveRange(preset, from, to, today): { range; inverted: boolean };
export function formatDuration(seconds): string;               // «12 h 30 min»
export function formatHoursMinutes(seconds): string;           // «12:30»
export function formatHour(h); formatHourSlot(h); formatDayShort(ymd); formatDayLong(ymd);
export function formatReportRange(desde, hasta): string;       // «Del 3 nov al 2 dic de 2026»
export type AdvisorSortField = 'nombre' | 'conversacionesAtendidas' | … ;
export function sortAdvisorRows(rows, field, order): AdvisorRowDTO[];
export function rowInFilter(row, filter: UserRoleFilter): boolean;
export function advisorTotals(rows): AdvisorTotalsDTO;
export function sectionsByRole(rows): { role; label; rows }[];
export function rolesWithFigures(rows): CompanyRole[]; export function rowsForRole(rows, role | 'todos');
export function buildActivitySeries(activity, personId?): { key; label; colorIndex | 'others'; ids }[];
export function activityPoints(activity, series): Record<string, number>[];   // horas por serie
export function topProductRows(report): { key; nombre; conversaciones; share; tipo }[];
export function dailyAverage(report); peakShare(report); repeatedHandoffs(report);
```

Los colores no viven en core: `buildActivitySeries` devuelve el índice (0..4) o `'others'`, y cada app
los traduce a sus tokens.

### `@sofiapp/api-client`

```ts
export function createReportsApi(transport: HttpTransport, options?: { timeZone?: () => string | undefined }): ReportsApi;
// byAdvisor(p)       GET /reports/by-advisor?desde&hasta&grupo
// advisorActivity(p) GET /reports/advisor-activity?desde&hasta&granularidad&asesorId&grupo&tz
// handoffRate(p)     GET /reports/handoff-rate?desde&hasta
// topProducts(p)     GET /reports/top-products?desde&hasta&top
// peakHours(p)       GET /reports/peak-hours?desde&hasta&tz

export const reportsKeys = {
  advisorsRoot: ['reports', 'by-advisor'],
  advisors: (p) => ['reports', 'by-advisor', p],
  activity: (p) => ['reports', 'by-advisor', 'activity', p],
  handoffRoot: […], handoff: (p) => […], topProductsRoot: […], topProducts: (p) => […],
  peakHoursRoot: […], peakHours: (p) => […],
};   // mismas claves que la web hoy (ADVISOR_REPORT_KEY, etc.)

export function createReportsHooks(api): {
  useAdvisorReport(p, options?: { enabled? }), useAdvisorActivity(p, …), useHandoffRate(p, …),
  useTopProducts(p, …), usePeakHours(p, …),
};   // keepPreviousData, staleTime 60 s, sin reintento en 403; la web añade su autorefresco
```

### Endpoints (sin cambios)

| Método | Ruta | Middlewares |
|---|---|---|
| GET | `/api/reports/by-advisor` | `authenticateJWT` → `requireTenant` → `requireCurrentSubscription` → `authorize(['admin'])` → `authorizeRolEmpresa(ROLES_REPORTES)` → `validate` |
| GET | `/api/reports/advisor-activity` | ídem |
| GET | `/api/reports/handoff-rate` | ídem |
| GET | `/api/reports/top-products` | ídem |
| GET | `/api/reports/peak-hours` | ídem |

El `tenantId` sale del token en los cinco. El móvil no manda nada del tenant.

## Notas

- **gifted-charts:** `BarChart` (horizontal con `horizontal`, apilado con `stackData`), `PieChart`
  (`donut`). Se fija la versión con `npx expo install`; usa `react-native-svg` y `expo-linear-gradient`,
  ya instalados. En Jest se simula con una vista (`jest.setup.js`), como `@expo/ui`.
- **Valores en texto:** `ChartValues` recibe `{ label, value, a11y }[]`; el gráfico va con
  `importantForAccessibility="no-hide-descendants"` y `accessibilityElementsHidden`.
- **Personas para los filtros:** `inboxApi.listTenantUsers()` y `listTenantUsers({ active: false })`,
  unidas (como `useTenantUsersConInactivos` de la web).
- **Tarjetas del detalle:** nombre (con «principal» e «Inactivo»), y cinco cifras con etiqueta en una
  cuadrícula 2×3; «—» donde la web muestra raya. El orden se elige en una hoja: campo y sentido
  (nombre asc por defecto al elegir nombre; desc para las cifras, como la web).
- **Medición de tamaños:** se previó medir con `curl` contra un tenant de prueba. Durante la
  implementación no había un servidor con datos reales, así que se midió el **peor caso** con respuestas
  sintéticas de la forma exacta de cada DTO (todas las personas con tiempo cada día, nombres largos,
  top 20). Tamaño sin comprimir y, entre paréntesis, con gzip (sobre datos repetitivos: con datos reales
  el gzip comprime algo menos).

| Endpoint | 30 días, 10 personas | 366 días, 10 personas | 366 días, 30 personas |
|---|---|---|---|
| by-advisor | 3,1 KB (0,4) | 3,1 KB (0,4) | 8,6 KB (0,5) |
| advisor-activity (día) | 20,4 KB (0,6) | **227,8 KB** (2,6) | **638,7 KB** (5,1) |
| handoff-rate | 0,5 KB (0,3) | 0,5 KB (0,3) | 0,5 KB (0,3) |
| top-products (top 20) | 2,6 KB (0,4) | 2,6 KB (0,4) | 2,6 KB (0,4) |
| peak-hours | 3,7 KB (0,4) | 25,6 KB (1,3) | 25,6 KB (1,3) |

  `advisor-activity` por día con un rango largo supera el umbral de ~100 KB, así que (D10) se agregó
  `compression` **solo en `/api/reports`** (`apps/backend/src/app.ts`); el resto del API no cambia.
  `reports.activity.routes.test.ts` comprueba que un año por día sale con `Content-Encoding: gzip`.
  Queda pendiente confirmar los tamaños con un tenant real (`curl --compressed -w '%{size_download}'`).

## Verificación

- `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` (aislamiento de reportes).
- `pnpm turbo run build test lint --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y los tests de la web.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (anti-billing y tokens).
- Manual: mismo periodo, zona y filtros en la web y el celular, cifras iguales en los cuatro reportes;
  TalkBack/VoiceOver lee los valores; light y dark.
