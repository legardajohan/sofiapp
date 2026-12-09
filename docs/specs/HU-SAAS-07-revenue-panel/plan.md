# HU-SAAS-07 — Plan técnico (CÓMO)

> Implementa `spec.md`. Patrón de `features/admin-metrics/` (HU-SAAS-03): feature de superadmin sin
> `model.ts`, lecturas globales **solo** en el service, documentadas como excepción
> `docs/multi-tenancy.md` §5.3. Código, claves JSON, tipos, comentarios y tests en inglés; textos de
> UI y `docs/**` en español (regla 8).

## Árbol de archivos a crear / tocar

### Backend

```
apps/backend/src/
├── features/admin-revenue/                        ← CREAR (lectura GLOBAL de agregados; excepción §5.3)
│   ├── admin-revenue.types.ts                     # constantes, filas internas y DTO de respuesta
│   ├── admin-revenue.validation.ts                # revenueRequestSchema (sin entrada, strict)
│   ├── admin-revenue.rules.ts                     # funciones puras: mes de Bogotá, clasificación, MRR, tramos
│   ├── admin-revenue.service.ts                   # getRevenueOverview(now?) — ÚNICO archivo con lecturas directas
│   ├── admin-revenue.controller.ts                # getRevenueOverviewController (delgado)
│   ├── admin-revenue.routes.ts                    # GET /
│   ├── admin-revenue.fixtures.ts                  # siembra de tenants/suscripciones/pagos/facturas para tests
│   ├── admin-revenue.rules.test.ts                # puras: prorrateo, redondeo, bordes del mes, clasificación, tramos
│   ├── admin-revenue.service.test.ts              # agregados contra Mongo en memoria
│   ├── admin-revenue.routes.test.ts               # 401 / 403 / 400 / 200
│   └── admin-revenue.isolation.test.ts            # fila de A = datos de A, cero PII, solo lectura, admin 403
└── app.ts                                         ← AMPLIAR: app.use('/api/admin/revenue', adminRevenueRoutes)
```

> **Sin `*.model.ts`** (como `admin-metrics`): la feature solo lee `Tenant`, `Plan`, `Subscription`,
> `Payment` e `Invoice`. `admin-revenue.rules.ts` es un archivo extra del slice para las funciones
> puras (mismo criterio que `billing-plan-rules.ts` o `renewal.rules.ts`).

### Frontend

```
apps/frontend/src/
├── api/admin-revenue.ts                           ← CREAR: getRevenueOverview() vía apiClient.get('/admin/revenue')
├── features/admin-revenue/                        ← CREAR
│   ├── types/{domain.ts, index.ts}                # espejo de la respuesta
│   ├── hooks/useRevenueOverview.ts                # useQuery(['admin','revenue'])
│   ├── lib/revenue-format.ts                      # formatAgeHours, formatDaysFrom, periodLabel, renewalIssueLabel
│   ├── lib/revenue-format.test.ts
│   ├── components/
│   │   ├── RevenueKpiStrip.tsx                    # MRR · Cobros del mes · Manuales · Facturas por emitir
│   │   ├── TenantRenewalTabs.tsx                  # Tabs Por vencer / Vencidas / Sin plan
│   │   ├── TenantRenewalTable.tsx                 # tabla reutilizada por las tres pestañas
│   │   └── PendingInvoicesSummary.tsx             # dentro de la franja: conteo, antigüedad, tramos, enlace
│   └── pages/
│       ├── AdminRevenuePage.tsx
│       └── AdminRevenuePage.test.tsx
├── features/admin-tenants/pages/AdminTenantsPage.tsx       ← AMPLIAR: deep link ?search=&open=
├── features/admin-tenants/pages/AdminTenantsPage.test.tsx  ← AMPLIAR: casos del deep link
├── routes/AdminRoutes.tsx                         ← AMPLIAR: <Route path="revenue" …/>
└── components/layout/nav-config.ts                ← AMPLIAR: ítem «Ingresos» (/admin/revenue)
```

### Docs

- `docs/api-contract.md`: fila de `GET /api/admin/revenue` y forma de la respuesta.
- `docs/multi-tenancy.md` §5.3: tercera lectura global del superadmin (`admin-revenue.service.ts`),
  con lo que lee, lo que proyecta, lo que nunca devuelve y su test de aislamiento.
- `apps/frontend/CLAUDE.md`, «Autorización en UI (RBAC)»: `superadmin` → añadir «ingresos» a la lista
  de vistas del panel `/admin`.

## Contratos

### admin-revenue.types.ts

```ts
import type { PeriodoCobro } from '@sofiapp/shared';
import type { PaymentOrigin, RenewalIssueCode } from '../billing/billing.types.js';

export const EXPIRING_SOON_DAYS = 7;
export const REVENUE_LIST_LIMIT = 50;
export const REVENUE_TIME_ZONE = 'America/Bogota';
/** Colombia has no DST: fixed UTC−5. */
export const BOGOTA_UTC_OFFSET_HOURS = -5;

export type TenantStatus = 'activo' | 'suspendido' | 'prueba';   // reuse tenant.types if exported
export type RenewalBucket = 'expiringSoon' | 'expired' | 'noPlan' | 'current';
export type InvoiceAgeBucket = 'under24h' | 'from24hTo72h' | 'over72h';

export interface ITenantRenewalRow {
  tenantId: string; name: string; slug: string; tenantStatus: TenantStatus;
  plan: { id: string; name: string } | null;
  period: PeriodoCobro | null;
  validUntil: string | null;
  autoRenew: boolean;
  renewalIssue: RenewalIssueCode | null;
}

export interface IRevenueList { total: number; items: ITenantRenewalRow[]; }

export interface IMoneyCount { count: number; amountCop: string; }

export interface IRevenueOverview {
  generatedAt: string;
  month: { label: string; timeZone: typeof REVENUE_TIME_ZONE; from: string; to: string };
  mrr: { totalCop: string; baseCop: string; subscriptions: number; byPeriod: Record<PeriodoCobro, number> };
  monthCharges: {
    approved: IMoneyCount & { byOrigin: Record<PaymentOrigin, IMoneyCount> };
    declined: number;
    errored: number;
  };
  manualActivations: { active: number };
  subscriptions: { active: number; expired: number; noPlan: number };
  expiringSoon: IRevenueList & { days: number; withAutoRenew: number };
  expired: IRevenueList;
  noPlan: IRevenueList;
  pendingInvoices: {
    count: number; totalAmountCop: string; oldestAgeHours: number | null;
    byAge: Record<InvoiceAgeBucket, number>;
  };
}

/** Input of the pure MRR step: one per current paid subscription, already joined with its payment. */
export interface IMrrInput { period: PeriodoCobro; totalCop: string; baseCop: string; }
```

### admin-revenue.validation.ts

```ts
// The revenue panel takes no input: any query or body key is a 400.
export const revenueRequestSchema = z.object({
  body: z.object({}).strict(),
  query: z.object({}).strict(),
});
```
(Mismo criterio que `sinEntradaSchema` de `billing-admin.validation.ts`; se define propio para no
acoplar features.)

### admin-revenue.rules.ts (puras, sin DB)

```ts
export function bogotaMonthRange(now: Date): { label: string; from: Date; to: Date };
// Shift `now` by −5 h, take UTC year/month → from = Date.UTC(y, m, 1, 5), to = Date.UTC(y, m + 1, 1, 5).

export function classifySubscription(
  sub: { estado: EstadoSuscripcion; vigenciaHasta: Date | null } | null,
  now: Date,
): RenewalBucket;
// null or 'sin_plan' → 'noPlan'; isSubscriptionCurrent(sub, now) → (vigenciaHasta <= now + 7 d ? 'expiringSoon' : 'current');
// otherwise ('vencida', or 'activa' with past validity) → 'expired'.
// Note: 'expiringSoon' subscriptions are also current (they count in `active`, MRR and manual).

export function computeMrr(rows: readonly IMrrInput[]): { totalCop: string; baseCop: string; byPeriod: Record<PeriodoCobro, number> };
// Σ Decimal(totalCop).div(MESES_POR_PERIODO_COBRO[period]) without intermediate rounding;
// redondearComercial(total, 2).toFixed(2). Same for baseCop.

export function invoiceAgeBucket(ageHours: number): InvoiceAgeBucket;   // < 24 · 24–72 (inclusive) · > 72

export function sortRenewalRows(bucket: 'expiringSoon' | 'expired' | 'noPlan', rows): rows;
// expiringSoon: validUntil asc · expired: validUntil desc · noPlan: tenant createdAt desc · tie: name localeCompare('es').
```
Reutiliza `isSubscriptionCurrent` (`billing/billing-plan-rules.ts`), `MESES_POR_PERIODO_COBRO`
(`@sofiapp/shared`), `redondearComercial`/`toDecimal` (`services/pricing/money.util.ts`) y
`computeAgeHours` (`invoicing/invoice.mappers.ts`).

### admin-revenue.service.ts

```ts
export async function getRevenueOverview(now: Date = new Date()): Promise<IRevenueOverview>
```

Cada lectura lleva el comentario
`// Superadmin cross-tenant exception (docs/multi-tenancy.md §5.3): aggregates only, minimal projection, read-only.`

| # | Lectura | Consulta | Proyección |
|---|---|---|---|
| 1 | Tenants | `Tenant.find({}).select('nombre slug estado createdAt').lean()` | solo esos 4 campos + `_id` (nunca `contacto`, `nit`, `fiscalProfile`) |
| 2 | Suscripciones | `Subscription.find({}).select('tenantId estado planId periodo vigenciaHasta origen ultimoPagoId renovacionAutomatica renewalIssue.code').lean()` | esos campos |
| 3 | Planes | `Plan.find({ _id: { $in: planIds } }).select('nombre').lean()` | `Map<planId, nombre>` |
| 4 | Últimos pagos | `Payment.find({ _id: { $in: ultimoPagoIds de las vigentes con origen 'pago' }, estado: 'APROBADO' }).select('tenantId periodo precio.totalCop precio.baseCop').lean()` | solo eso; se cruza por `_id` **y** se exige que `tenantId` del pago = `tenantId` de la suscripción (defensa: un `ultimoPagoId` de otro tenant no suma) |
| 5 | Cobros del mes | `Payment.aggregate([{ $match: { finalizadoEn: { $gte: from, $lt: to }, estado: { $in: ['APROBADO','RECHAZADO','ERROR'] } } }, { $group: { _id: { estado: '$estado', origin: { $ifNull: ['$origin', 'checkout'] } }, count: { $sum: 1 }, amount: { $sum: '$precio.totalCop' } } }])` | solo conteos y sumas (el `$sum` de `Decimal128` es decimal exacto; se pasa a `Decimal` y se formatea a 2 decimales) |
| 6 | Facturas por emitir | `Invoice.aggregate([{ $match: { status: 'pending_issue' } }, { $group: { _id: null, count, total: { $sum: '$totalAmount' }, oldest: { $min: '$createdAt' } } }])` + tramos: `Invoice.find({ status: 'pending_issue' }).select('createdAt').lean()` y `invoiceAgeBucket(computeAgeHours(createdAt, now))` en memoria | solo conteos, suma y fechas (nunca `buyer`, `tenantId` ni ids) |

Pasos:
1. `Promise.all` de 1, 2, 5 y 6. Luego 3 y 4 (dependen de 2).
2. `Map<tenantId, subscription>`; las suscripciones cuyo `tenantId` no está en `tenants` se descartan
   (huérfanas, como el CA 5 de HU-SAAS-03).
3. Por cada tenant: `bucket = classifySubscription(sub ?? null, now)`. Conteos:
   - `active` = `current` + `expiringSoon`; `expired`; `noPlan`.
   - `manualActivations.active` = vigentes con `origen === 'manual'`.
   - Entradas del MRR = vigentes con `origen === 'pago'` y `ultimoPagoId` presente en el `Map` de la
     lectura 4 con el mismo `tenantId` → `IMrrInput` con el `periodo` **del pago** y sus
     `precio.totalCop`/`precio.baseCop` pasados a string (`Decimal128.toString()`).
4. `computeMrr(entradas)`; `mrr.subscriptions = entradas.length`.
5. Filas: `toRenewalRow(tenant, sub, planNames)` (mapper local del service: `autoRenew =
   sub?.renovacionAutomatica ?? false`, `renewalIssue = sub?.renewalIssue?.code ?? null`, `plan =
   sub?.planId ? { id, name: planNames.get(id) ?? '—' } : null`, `validUntil` ISO o `null`). Se
   ordenan con `sortRenewalRows`, `total = length`, `items = slice(0, REVENUE_LIST_LIMIT)`.
   `expiringSoon.withAutoRenew` cuenta sobre **todas** las filas del bucket (no solo las 50).
6. Cobros del mes: dobla los grupos de la lectura 5 en `approved` (total + `byOrigin` con ceros por
   defecto), `declined` (`RECHAZADO`) y `errored` (`ERROR`). Montos con `Decimal`, `toFixed(2)`.
7. `pendingInvoices`: `count`, `totalAmountCop` (`toFixed(2)`, `"0.00"` sin facturas),
   `oldestAgeHours = oldest ? computeAgeHours(oldest, now) : null`, `byAge` con ceros por defecto.

> **Por qué en memoria:** `tenants` y `subscriptions` tienen una fila por tenant (decenas o cientos),
> igual que el merge de HU-SAAS-03. Las colecciones que crecen (`payments`, `invoices`) se agregan en
> Mongo o se leen por `_id`. Si `payments` crece a decenas de miles por mes: índice
> `{ finalizadoEn: 1 }` (deuda anotada, fuera de esta spec).

### admin-revenue.controller.ts

```ts
export async function getRevenueOverviewController(_req: Request, res: Response): Promise<void> {
  res.json(await getRevenueOverview());
}
```
Sin `try/catch`, sin Mongoose, sin lógica. No lee `tenantId` (el superadmin no tiene).

### admin-revenue.routes.ts

```ts
// Superadmin routes: authenticateJWT → authorize(['superadmin']) → validate → asyncHandler
// WITHOUT requireTenant (the superadmin has no tenant) — docs/multi-tenancy.md §5.3 / §6
router.get('/', authenticateJWT, authorize(['superadmin']), validate(revenueRequestSchema),
  asyncHandler(getRevenueOverviewController));
```

### app.ts

En el bloque «Rutas de Superadmin (cross-tenant, sin requireTenant)», junto a `/api/admin/metrics`:
```ts
app.use('/api/admin/revenue', adminRevenueRoutes);
```
No entra al inventario de `app.gating-inventory.test.ts` como ruta de tenant (es de superadmin, sin
`requireTenant`); verificar que el test la clasifica igual que `/api/admin/metrics` y, si lleva una
lista explícita de rutas de superadmin, añadirla.

### Índices

Ninguno nuevo (spec, decisión 11). `invoices { status, createdAt }` ya existe; `payments` se lee por
`_id` y por `finalizadoEn` sobre una colección pequeña.

## Frontend

### Datos

- `src/api/admin-revenue.ts`: `getRevenueOverview(): Promise<RevenueOverview>` con
  `apiClient.get('/admin/revenue')` (sin prefijo `/api`).
- `features/admin-revenue/types/domain.ts`: espejo de `IRevenueOverview` (dinero como `string`),
  `index.ts` barrel. Patrón de `features/admin-metrics/types/`.
- `hooks/useRevenueOverview.ts`: `useQuery({ queryKey: ['admin','revenue'], queryFn:
  getRevenueOverview, staleTime: 60_000 })`. Sin Zustand.

### Formato

- Dinero: `formatCop` de `features/billing/lib/format.ts` (solo formatea el string; sin aritmética,
  ADR 0005 §3). Si no admite decimales como hace falta, `formatCopExact` de
  `features/admin-invoices/lib/money.ts`. No se crea un tercer formateador de COP.
- `lib/revenue-format.ts` (puro, con test): `formatAgeHours(h)` («hace 5 h», «hace 3 días»),
  `formatDaysFrom(validUntil, now)` («en 4 días», «hoy», «hace 2 días»), `periodLabel(period)`
  (Mensual/Trimestral/Semestral/Anual), `renewalIssueLabel(code)` («Sin precio» / «Plan inactivo»),
  `tenantStatusLabel`. Fechas en `America/Bogota` con `Intl.DateTimeFormat('es-CO')`.

### Componentes (todos con `components/ui/*`)

| Componente | UI base | Dato |
|---|---|---|
| `RevenueKpiStrip` | `Card`, `Tooltip`, `Skeleton` | `mrr`, `monthCharges`, `manualActivations`, `pendingInvoices` |
| `PendingInvoicesSummary` | `Card`, `Badge`, `Button` (`asChild` + `Link` a `/admin/invoices`) | `pendingInvoices` |
| `TenantRenewalTabs` | `Tabs` (con conteo en cada trigger) | `expiringSoon`, `expired`, `noPlan` |
| `TenantRenewalTable` | `Table`, `Badge`, `Tooltip`, `Link` | `items`, `total`, variante de columna «Vence» |
| `AdminRevenuePage` | composición, `Button` «Actualizar», `Alert` de error con «Reintentar» | — |

- Badges: estado del tenant (`activo` `success` · `prueba` `secondary` · `suspendido` `destructive`),
  cobro automático (`Encendido` `success` · `Apagado` `outline`), `renewalIssue` `destructive` con
  tooltip («El plan ya no tiene precio para este periodo» / «El plan ya no está disponible»).
- Enlace de empresa: `Link` a `/admin/tenants?search=${encodeURIComponent(slug)}&open=${tenantId}`.
- Accesibilidad: cifras con etiqueta textual, tabla como vista accesible, foco visible en enlaces y
  pestañas; animaciones ≤ 200 ms con `motion-reduce`.
- Antes de escribir: invocar `emil-design-eng`, `impeccable:impeccable` y
  `frontend-design:frontend-design` (regla 7).

### Deep link en `AdminTenantsPage`

- Leer `search` y `open` con `useSearchParams` al montar: si hay `search`, `setSearch(search)` y
  `setSearchInput(search)` del store/estado existentes.
- Un `useEffect` sobre `data`: si `open` está presente y `data.data` contiene ese `_id`, `openEdit(tenant)`
  una sola vez (ref de «ya abierto») y `setSearchParams({}, { replace: true })`. Si el resultado llega
  sin ese tenant, solo se limpia `open`.
- Sin parámetros, sin cambios de comportamiento (la suite actual sigue en verde).

### Ruteo y navegación

- `routes/AdminRoutes.tsx`: `<Route path="revenue" element={<AdminRevenuePage />} />` (sin `lazy`:
  no arrastra `recharts`).
- `components/layout/nav-config.ts`: `{ label: 'Ingresos', to: '/admin/revenue', icon: Wallet, roles:
  ['superadmin'] }` entre «Facturas DIAN» y «Métricas globales».

## Trazabilidad criterio → implementación

| CA | Dónde |
|---|---|
| 1 | `admin-revenue.routes.ts`, `revenueRequestSchema`, montaje en `app.ts` · `routes.test` |
| 2 | `computeMrr` · `rules.test` (prorrateo y redondeo) + `service.test` |
| 3, 4 | service paso 3 (filtro `origen`, `estado: 'APROBADO'`, mismo `tenantId`) · `service.test` |
| 5 | `bogotaMonthRange` + lectura 5 + paso 6 · `rules.test` (bordes) + `service.test` |
| 6, 7 | `classifySubscription`, `sortRenewalRows`, paso 5 · `rules.test` + `service.test` |
| 8 | lectura 6, `invoiceAgeBucket`, paso 7 · `service.test` |
| 9, 10, 14 | proyecciones mínimas, sin escrituras · `isolation.test` |
| 11 | frontend completo · `AdminRevenuePage.test.tsx` + build |
| 12 | `AdminTenantsPage` deep link · `AdminTenantsPage.test.tsx` |
| 13 | componentes con `components/ui/*` · revisión light/dark + lint |

## Notas

- `tenantId` no nace del token: el superadmin no tiene tenant. La ruta no recibe `tenantId` por
  ningún lado (no hay entrada). Excepción §5.3 y §6.
- Ninguna función `*Scoped`, ruta de tenant ni servicio de `billing`/`invoicing` cambia; solo se
  importan helpers puros (`isSubscriptionCurrent`, `computeAgeHours`) y los modelos.
- `computeAgeHours` vive en `invoice.mappers.ts`; si importarlo arrastra dependencias indeseadas, se
  mueve a un archivo puro del mismo feature (`invoice.age.ts`) y se reexporta, sin cambiar su
  comportamiento.
- Datos de prueba (`esPrueba` de HU-IA-08) no aplican: pagos, suscripciones y facturas no tienen ese
  flag.
- El panel lee `renovacionAutomatica` y `renewalIssue` tal cual; no interpreta `lastFailure`
  (requeriría leer los pagos de renovación por tenant; fuera de D10).

## Verificación

- `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) en verde.
- `pnpm --filter @sofiapp/api test`: `admin-revenue.{rules,service,routes,isolation}.test.ts` y las
  suites de aislamiento existentes en verde.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y `pnpm --filter @sofiapp/web
  test` en verde.
- Manual (lo hace Johan): superadmin en `/admin/revenue` en light y dark; enlace a una empresa abre su
  diálogo; un `admin` es redirigido a `/`.
