# HU-SAAS-07 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que TODO
> esté en verde. Patrón de 6 archivos sin model (la feature solo lee) + `rules.ts` puro, y excepción
> superadmin documentada en `docs/multi-tenancy.md` §5.3. Código y tests en inglés; UI y docs en
> español.

## Backend — Feature `admin-revenue/` (lectura GLOBAL de agregados, solo superadmin)

### 1. Types — `features/admin-revenue/admin-revenue.types.ts`
- [x] Constantes `EXPIRING_SOON_DAYS = 7`, `REVENUE_LIST_LIMIT = 50`, `REVENUE_TIME_ZONE`,
      `BOGOTA_UTC_OFFSET_HOURS = -5`.
- [x] `RenewalBucket`, `InvoiceAgeBucket`, `ITenantRenewalRow`, `IRevenueList`, `IMoneyCount`,
      `IRevenueOverview`, `IMrrInput`.
- [x] Reutilizar `PeriodoCobro` (`@sofiapp/shared`), `PaymentOrigin` y `RenewalIssueCode`
      (`billing.types.ts`) y el tipo de estado del tenant si `tenant.types.ts` lo exporta. Cero `any`.

### 2. Model
- [x] **No aplica**: se leen `Tenant`, `Plan`, `Subscription`, `Payment` e `Invoice`. Confirmar que no
      hace falta índice nuevo (`plan.md` § Índices).

### 3. Validation — `admin-revenue.validation.ts`
- [x] `revenueRequestSchema` con `body` y `query` `z.object({}).strict()`.

### 4. Rules (puras) — `admin-revenue.rules.ts`
- [x] `bogotaMonthRange(now)` → `{ label, from, to }` (UTC−5 fijo).
- [x] `classifySubscription(sub | null, now)` con `isSubscriptionCurrent` y la ventana de 7 días.
- [x] `computeMrr(rows)` con `decimal.js`: cociente por `MESES_POR_PERIODO_COBRO` sin redondeo
      intermedio, total con `redondearComercial` → `toFixed(2)`; `byPeriod` con ceros.
- [x] `invoiceAgeBucket(ageHours)` (`< 24` · `24–72` · `> 72`).
- [x] `sortRenewalRows(bucket, rows)` con desempate por `name` (`localeCompare('es')`).

### 5. Service — `admin-revenue.service.ts`
- [x] Lecturas 1–6 de `plan.md`, cada una con el comentario de excepción §5.3 y la proyección mínima
      (nunca `contacto`, `nit`, `fiscalProfile`, `fiscalData`, `buyer`, `aceptaciones`, `reference`).
- [x] Descartar suscripciones huérfanas; tenants sin documento → `noPlan`.
- [x] MRR solo con vigentes `origen: 'pago'` cuyo `ultimoPagoId` está `APROBADO` **y** pertenece al
      mismo `tenantId`; `periodo` del pago.
- [x] `manualActivations.active`, `subscriptions.{active,expired,noPlan}`.
- [x] Filas (`toRenewalRow`), orden, tope de 50, `total` y `withAutoRenew` sobre todas las filas.
- [x] Cobros del mes (`approved` + `byOrigin` con `$ifNull` → `checkout`, `declined`, `errored`).
- [x] `pendingInvoices` (`count`, `totalAmountCop`, `oldestAgeHours` con `computeAgeHours`, `byAge`).
- [x] `getRevenueOverview(now = new Date()): Promise<IRevenueOverview>`. Ninguna escritura.

### 6. Controller — `admin-revenue.controller.ts`
- [x] `getRevenueOverviewController` → `getRevenueOverview()` → `res.json`. Sin `try/catch`, sin
      Mongoose, sin lógica.

### 7. Routes — `admin-revenue.routes.ts`
- [x] `GET /` → `authenticateJWT, authorize(['superadmin']), validate(revenueRequestSchema),
      asyncHandler(getRevenueOverviewController)`. **Sin** `requireTenant`.

### 8. Montaje — `app.ts`
- [x] `app.use('/api/admin/revenue', adminRevenueRoutes)` en el bloque de rutas de superadmin.
- [x] Revisar `app.gating-inventory.test.ts`: la ruta se clasifica como superadmin (como
      `/api/admin/metrics`); ajustar su lista si es explícita.

## Tests (backend)

### 9. `admin-revenue.rules.test.ts`
- [x] Prorrateo: mensual 100000 + trimestral 270000 + anual 1200000 → `"290000.00"`; semestral 600000 → 100000.
- [x] Redondeo solo al final (tres trimestrales de `100000.00` → `"100000.00"`, no `"99999.99"`).
- [x] `bogotaMonthRange`: 2026-12-01T04:59Z es noviembre; 2026-12-01T05:00Z es diciembre; diciembre → enero del año siguiente.
- [x] `classifySubscription`: `null`, `sin_plan`, `vencida`, `activa` pasada, `activa` a 7 días (incluido el borde) y a 8 días.
- [x] `invoiceAgeBucket` en 23, 24, 72 y 73 h.

### 10. `admin-revenue.service.test.ts` (Mongo en memoria, fixtures en `admin-revenue.fixtures.ts`)
- [x] MRR excluye: manual (con `ultimoPagoId` aprobado), `origen` nulo, pago no `APROBADO`, pago
      inexistente, `ultimoPagoId` de otro tenant, `vencida`, `activa` pasada y `sin_plan` (CA 3).
- [x] Manuales y `subscriptions.active` (CA 4).
- [x] Cobros del mes: aprobados por `origin` (uno sin `origin` cuenta `checkout`), rechazados,
      error; fuera del mes y `EXPIRADO`/`ANULADO`/`PENDIENTE` no cuentan (CA 5).
- [x] Listas: tenant sin documento en `noPlan`; `activa` pasada en `expired`; ventana de 7 días;
      `autoRenew` y `renewalIssue`; cada tenant en una sola lista (CA 6).
- [x] Orden y tope: 51 tenants por vencer → 50 `items`, `total` 51, `withAutoRenew` sobre los 51 (CA 7).
- [x] Facturas: `count`, `totalAmountCop`, `oldestAgeHours`, `byAge`; `issued` no cuenta; sin
      facturas → `oldestAgeHours: null`, `"0.00"` (CA 8).
- [x] Montos siempre string.

### 11. `admin-revenue.routes.test.ts` (patrón de `admin-metrics.routes.test.ts`)
- [x] Sin JWT → 401; `admin` principal y no principal → 403; superadmin → 200 con todas las claves.
- [x] `?foo=1` → 400.

### 12. `admin-revenue.isolation.test.ts` (invariante — `docs/multi-tenancy.md` §8)
- [x] A pagado vigente con cobro automático y tarjeta; B manual por vencer, con `renewalIssue`: cada
      fila refleja solo los datos de su tenant y el MRR suma solo el pago de A.
- [x] Sin PII: el body serializado no contiene documento, razón social, correo, teléfono, dirección
      ni NIT sembrados (perfil fiscal, `fiscalData`, `buyer`, `contacto`), ni `last4`,
      `providerPaymentSourceId`, `reference` o ids de pago.
- [x] Solo lectura: snapshot de `tenants`, `subscriptions`, `payments` e `invoices` idéntico antes y
      después; no nace la suscripción del tenant sin plan.
- [x] `admin` con token de A → 403.
- [x] Las suites `*.isolation.test.ts` existentes siguen en verde.

## Docs
- [x] `docs/api-contract.md`: `GET /api/admin/revenue` (sin entrada, respuesta, errores).
- [x] `docs/multi-tenancy.md` §5.3: tercera lectura global (`admin-revenue.service.ts`), qué lee,
      qué proyecta, qué nunca devuelve, test de aislamiento.
- [x] `apps/frontend/CLAUDE.md` (RBAC, vistas del `superadmin`): añadir ingresos.

## Frontend — `features/admin-revenue/`

> Antes de escribir o tocar cualquier componente (incluido `AdminTenantsPage`): invocar
> `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`, y aplicar sus
> criterios (regla 7). Componentes de `src/components/ui/`; si falta alguno, `pnpm dlx shadcn@3.8.5
> add <componente>`.

### 13. Datos
- [x] `types/{domain,index}.ts` (espejo del contrato, dinero como `string`).
- [x] `src/api/admin-revenue.ts` → `apiClient.get('/admin/revenue')`.
- [x] `hooks/useRevenueOverview.ts` (`['admin','revenue']`, `staleTime 60s`).
- [x] `lib/revenue-format.ts` + test (antigüedad, días, periodo, motivo, estado del tenant; fechas en Bogotá).

### 14. Componentes
- [x] `RevenueKpiStrip` (MRR con tooltip de la fórmula y base sin IVA; cobros del mes con desglose;
      manuales «No suman al MRR»).
- [x] `PendingInvoicesSummary` (conteo, más antigua, tramos, enlace a `/admin/invoices`, vacío).
- [x] `TenantRenewalTable` (empresa con enlace deep link, estado, plan y periodo, vence, cobro
      automático + `renewalIssue`, «Mostrando x de y»).
- [x] `TenantRenewalTabs` (Por vencer · Vencidas · Sin plan, con conteos y vacíos).
- [x] `AdminRevenuePage` (cabecera con mes y «Actualizar», carga con `Skeleton`, error con `Alert` +
      «Reintentar»).
- [x] Revisión light **y** dark de cada componente; foco visible; `motion-reduce`.

### 15. Ruteo, navegación y deep link
- [x] `routes/AdminRoutes.tsx`: `<Route path="revenue" element={<AdminRevenuePage />} />`.
- [x] `nav-config.ts`: «Ingresos» (`/admin/revenue`, `roles: ['superadmin']`).
- [x] `AdminTenantsPage`: `?search=` siembra la búsqueda; `?open=` abre el diálogo una vez si el
      tenant está en el resultado; limpia los parámetros.

### 16. Tests frontend
- [x] `AdminRevenuePage.test.tsx`: con la API mockeada muestra MRR, cobros, manuales y facturas;
      cambia de pestaña y ve filas con badges; el enlace de empresa apunta a
      `/admin/tenants?search=…&open=…`; error → «Reintentar» vuelve a pedir; vacíos por pestaña.
- [x] `AdminTenantsPage.test.tsx`: deep link abre el diálogo de la empresa correcta una vez; `open`
      ausente del resultado solo busca; sin parámetros, como hoy.

## Verificación final
- [x] `pnpm --filter @sofiapp/api typecheck` → `tsc --noEmit` en verde.
- [x] `pnpm --filter @sofiapp/api test` → rules, service, routes, **isolation** y suites existentes en verde.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde.
- [x] `pnpm --filter @sofiapp/web test` en verde.
- [x] Verificación visual: la hace Johan (superadmin en `/admin/revenue`, light y dark; admin
      redirigido). Si se toman capturas, solo en `.playwright-mcp/` y se borran; `git status` sin
      `*.png` sueltos.
- [x] Checklist PR de `docs/multi-tenancy.md` §9:
  - [x] Ninguna query de tenant nueva fuera de `*Scoped` (las directas son solo las de
        `admin-revenue.service.ts`, excepción §5.3 documentada).
  - [x] Ruta cross-tenant restringida con `authorize(['superadmin'])` y sin `requireTenant`.
  - [x] Ningún `tenantId` leído de body/params/query.
  - [x] Test de aislamiento presente y en verde.

## Definición de "hecho"
- Criterios 1–14 de `spec.md` verificados.
- Backend typecheck + tests (incluido aislamiento) y frontend build + lint + test en verde.
- Docs (`api-contract.md`, `multi-tenancy.md` §5.3, `apps/frontend/CLAUDE.md`) actualizados.
- `spec.md` → `**Estado:** implementado` (lo actualiza `/sdd-implement`).
