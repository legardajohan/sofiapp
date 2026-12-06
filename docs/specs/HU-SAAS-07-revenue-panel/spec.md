# HU-SAAS-07 — Panel de ingresos del superadmin: MRR, cobros del mes, manuales, vencidas y por vencer (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Es la spec 3 de la cadena `docs/plans/06-cobro-automatico-ingresos-y-produccion.md`
> (§2 D10, §4 «HU-SAAS-07», §5 «Fuga de datos de tenants en el panel»). Sigue el patrón de lectura
> global de agregados de [HU-SAAS-03](../HU-SAAS-03-metricas-globales/spec.md) y consume lo que dejaron
> [HU-BILL-03](../HU-BILL-03-subscription-activation/spec.md) (`subscriptions.origen` `pago`/`manual`),
> [HU-BILL-07](../HU-BILL-07-dian-invoice/spec.md) (facturas `pending_issue`) y
> [HU-BILL-04](../HU-BILL-04-automatic-renewal-backend/spec.md) (`payments.origin`,
> `renovacionAutomatica`, `renewalIssue`). Dinero según el [ADR 0005](../../adr/0005-decimal-money.md).

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que esta spec define va en inglés: feature
> `admin-revenue`, ruta `/api/admin/revenue`, claves JSON (`mrr`, `monthCharges`, `expiringSoon`…),
> tipos, componentes, comentarios y nombres de tests. Los campos legados (`estado`, `periodo`,
> `vigenciaHasta`, `origen`, `ultimoPagoId`, `renovacionAutomatica`, `nombre`, `precio.totalCop`…)
> se leen tal cual, **solo en el borde** del service, y no se propagan a la respuesta. Los valores del
> enum legado de periodo (`mensual`, `trimestral`, `semestral`, `anual`) salen como valores, no como
> nombres de clave propios. Textos de la UI, en español.

## Historia

> Como **superadministrador** quiero ver en un solo lugar cuánto factura SofiApp al mes (MRR), qué se
> cobró este mes, cuántas empresas tienen el plan activado a mano, cuáles están vencidas, sin plan o
> por vencer (y si tienen el cobro automático encendido) y cuántas facturas DIAN siguen sin emitir,
> para actuar a tiempo sin abrir empresa por empresa.

## Objetivo

Hoy el superadmin tiene el tablero de uso (HU-SAAS-03, solo conteos de actividad) y la cola de
facturas por emitir (HU-BILL-07), pero no ve el dinero. Esta spec añade un endpoint de solo lectura,
cross-tenant y solo de agregados, `GET /api/admin/revenue`, y su pantalla `/admin/revenue` con los
indicadores de D10:

1. **MRR** = suma, sobre las suscripciones **vigentes** con `origen: 'pago'`, del monto de su último
   pago aprobado (`ultimoPagoId`, `estado: 'APROBADO'`) dividido entre los meses de su periodo
   (`MESES_POR_PERIODO_COBRO`: mensual 1, trimestral 3, semestral 6, anual 12), calculado con
   `decimal.js` y devuelto como string (ADR 0005).
2. **Cobros del mes** (mes calendario de Bogotá): pagos aprobados (conteo y monto, separados por
   `origin` `checkout`/`renewal`), rechazados y con error.
3. **Activaciones manuales** vigentes como conteo aparte, sin sumar al MRR.
4. Empresas **vencidas**, **sin plan** y **por vencer en 7 días**, cada una con un indicador de cobro
   automático (y el motivo si la renovación no se puede cobrar), con enlace a la empresa.
5. Facturas **`pending_issue`**: cuántas hay, el monto total y su antigüedad (la más antigua y por
   tramos), con enlace a la cola de Facturas DIAN.

## Decisiones de esta spec (dentro del marco del plan 06 y de D10)

1. **Ruta real del superadmin.** El plan sugiere `GET /api/saas/revenue`, pero todas las rutas del
   superadmin cuelgan de `/api/admin/*` (`/api/admin/metrics`, `/api/admin/invoices`,
   `/api/admin/billing`…, montadas en `app.ts` en el bloque cross-tenant). Esta spec usa
   **`GET /api/admin/revenue`**, en un feature propio `features/admin-revenue/` (mismo patrón que
   `admin-metrics`, sin `model.ts`), y la pantalla **`/admin/revenue`** con el ítem «Ingresos» en el
   grupo Superadmin.
2. **«Activa» es la suscripción vigente.** Se usa la misma regla que el bloqueo (ADR 0025 §2,
   `isSubscriptionCurrent`): `estado: 'activa'` **y** `vigenciaHasta > now`. Una `activa` cuya
   vigencia ya pasó pero que el barrido de HT-PAY-03 aún no marcó `vencida` cuenta como **vencida**
   y no suma al MRR. Así el panel coincide con lo que el tenant vive (bloqueado o no).
3. **MRR con IVA, y la base aparte.** D10 dice «el monto de su último pago»: el indicador principal
   (`mrr.totalCop`) usa `precio.totalCop` del pago (lo que se cobró, IVA incluido). Como dato de apoyo
   se devuelve `mrr.baseCop` (de `precio.baseCop`, sin IVA). Se usa el `periodo` **del pago**
   (snapshot), que es el que la activación copió a la suscripción. Cada cociente se acumula sin
   redondear y solo el total se redondea a 2 decimales con `ROUND_HALF_UP` (ADR 0005 §5).
4. **Qué queda fuera del MRR.** Una suscripción vigente con `origen: 'manual'` (aunque conserve un
   `ultimoPagoId` de un pago anterior), con `origen` nulo (legado), o cuyo `ultimoPagoId` no exista o
   no esté `APROBADO`, no suma. Las manuales se cuentan en `manualActivations.active`. Un tenant
   `suspendido` con suscripción pagada vigente **sí** suma (D10 no lo excluye); la lista no lo oculta
   y la UI muestra el estado del tenant.
5. **Cobros del mes por `finalizadoEn`.** Un pago cuenta en el mes en que quedó terminal
   (`finalizadoEn` dentro del mes de Bogotá, UTC−5 fijo, sin horario de verano): `APROBADO` →
   `approved` (conteo y suma de `precio.totalCop`, con desglose por `origin`; los pagos anteriores a
   HU-BILL-04 sin `origin` cuentan como `checkout`); `RECHAZADO` → `declined`; `ERROR` → `errored`.
   `EXPIRADO`, `ANULADO` y `PENDIENTE` no cuentan (checkout abandonado o en curso).
6. **Sin plan incluye a los tenants sin documento.** La suscripción es de lectura perezosa (un tenant
   sin documento está `sin_plan`), así que la lista «Sin plan» se arma desde `tenants` y contiene a
   los que no tienen documento y a los que tienen `estado: 'sin_plan'`.
7. **Listas acotadas.** Cada lista devuelve como máximo **50** filas (`REVENUE_LIST_LIMIT`) y su
   `total`. Orden: por vencer, por `vigenciaHasta` ascendente; vencidas, por `vigenciaHasta`
   descendente (la más reciente primero); sin plan, por creación del tenant descendente. La ventana de
   «por vencer» es la constante `EXPIRING_SOON_DAYS = 7`.
8. **Qué datos salen (y cuáles nunca).** Por empresa solo: `tenantId`, `name`, `slug`, `tenantStatus`,
   el plan (`id` y nombre), `period`, `validUntil`, `autoRenew` y `renewalIssue` (solo el `code`). Son
   los mismos datos de empresa que ya expone HU-SAAS-03 más los de su suscripción. **Nunca**: datos
   fiscales (`fiscalProfile`, `fiscalData`, `buyer`, `nit`), contacto del tenant (`contacto.email`,
   `contacto.telefono`), datos de la tarjeta (`brand`, `last4`, `providerPaymentSourceId`),
   referencias o ids de pago, aceptaciones ni montos por empresa. Las facturas pendientes salen
   **solo agregadas** (sin `buyer.legalName` ni filas): el detalle sigue en `/admin/invoices`.
9. **Enlace a la empresa.** No existe una página de detalle de empresa: el detalle es el diálogo de
   edición de `/admin/tenants` (con `TenantUsagePanel` y la suscripción). Cada fila enlaza a
   `/admin/tenants?search=<slug>&open=<tenantId>`. `AdminTenantsPage` aprende a leer esos dos
   parámetros: siembra la búsqueda con `search` y, si el resultado trae el tenant `open`, abre su
   diálogo una vez y limpia los parámetros. No se crea un endpoint nuevo de tenants.
10. **Sin filtros ni entrada.** El endpoint no recibe query ni body (`z.object({}).strict()`): una
    clave extra es `400`. Indicadores del momento y del mes en curso; el rango libre, la exportación,
    las gráficas históricas y las cohortes están fuera (plan 06 §1).
11. **Sin índices nuevos.** `subscriptions` y `tenants` tienen una fila por tenant (decenas o
    cientos); `payments` se lee por `_id` (`$in` de `ultimoPagoId`) y el agregado del mes filtra por
    `finalizadoEn` sobre una colección pequeña en el MVP; `invoices` usa el índice existente
    `{ status, createdAt }`. Si `payments` crece, un índice `{ finalizadoEn: 1 }` queda anotado como
    deuda en `plan.md`.

## Alcance

**Incluye:**

- Backend `features/admin-revenue/` (types, validation, service, controller, routes; sin model):
  - `GET /api/admin/revenue` con `authenticateJWT → authorize(['superadmin']) → validate →
    asyncHandler`, **sin** `requireTenant` ni `requireCurrentSubscription`.
  - Lecturas cross-tenant directas, **solo** en `admin-revenue.service.ts`, con el comentario de
    excepción §5.3 y proyecciones mínimas: `Tenant`, `Plan`, `Subscription`, `Payment` e `Invoice`.
  - Funciones puras testeables sin DB: `bogotaMonthRange(now)`, `classifySubscription(sub, now)`,
    `computeMrr(rows)`, `ageBucket(hours)`.
- Frontend `features/admin-revenue/`: tipos espejo, `api/admin-revenue.ts`, hook `useRevenue`,
  componentes `RevenueKpiStrip`, `TenantRenewalTabs` (Por vencer · Vencidas · Sin plan),
  `PendingInvoicesCard` y la página `AdminRevenuePage`; ruta `/admin/revenue` e ítem «Ingresos» en
  `nav-config.ts`; deep link en `AdminTenantsPage` (decisión 9).
- Docs: `docs/api-contract.md` (fila y forma de `GET /api/admin/revenue`) y `docs/multi-tenancy.md`
  §5.3 (tercera lectura global del superadmin: `admin-revenue.service.ts`).

**Fuera (y a dónde va):**

- Exportar el panel (CSV/PDF), gráficas históricas, series por mes, cohortes, churn y rango libre
  (plan 06 §1).
- Montos por empresa, detalle de pagos, referencias o facturas individuales (la cola ya existe en
  `/admin/invoices`).
- Acciones desde el panel (activar, cambiar plan, cobrar, emitir factura): el panel solo enlaza.
- Caché o colección materializada de ingresos; tiempo real.
- Página de detalle de empresa propia y endpoint `GET /api/admin/tenants/:id`.
- Salida a producción y su checklist (HT-PAY-06).
- Migrar a inglés los campos legados.

## Contrato del endpoint

`GET /api/admin/revenue` — sin query ni body.

**200:**

```jsonc
{
  "generatedAt": "2026-12-05T15:00:00.000Z",
  "month": {
    "label": "2026-12",
    "timeZone": "America/Bogota",
    "from": "2026-12-01T05:00:00.000Z",          // inclusivo
    "to": "2027-01-01T05:00:00.000Z"             // exclusivo
  },
  "mrr": {
    "totalCop": "1450000.00",                    // con IVA, 2 decimales, string
    "baseCop": "1218487.39",                     // sin IVA
    "subscriptions": 9,                          // vigentes con origen 'pago' que suman
    "byPeriod": { "mensual": 4, "trimestral": 2, "semestral": 1, "anual": 2 }
  },
  "monthCharges": {
    "approved": {
      "count": 6,
      "amountCop": "2390000.00",
      "byOrigin": {
        "checkout": { "count": 4, "amountCop": "1990000.00" },
        "renewal": { "count": 2, "amountCop": "400000.00" }
      }
    },
    "declined": 2,
    "errored": 0
  },
  "manualActivations": { "active": 3 },
  "subscriptions": { "active": 12, "expired": 2, "noPlan": 4 },
  "expiringSoon": {
    "days": 7,
    "withAutoRenew": 2,
    "total": 3,
    "items": [ /* ITenantRenewalRow */ ]
  },
  "expired": { "total": 2, "items": [ /* ITenantRenewalRow */ ] },
  "noPlan": { "total": 4, "items": [ /* ITenantRenewalRow */ ] },
  "pendingInvoices": {
    "count": 3,
    "totalAmountCop": "750000.00",
    "oldestAgeHours": 80,                        // null si count = 0
    "byAge": { "under24h": 1, "from24hTo72h": 1, "over72h": 1 }
  }
}
```

`ITenantRenewalRow`:

```jsonc
{
  "tenantId": "…", "name": "Acme", "slug": "acme",
  "tenantStatus": "activo",                      // activo | suspendido | prueba
  "plan": { "id": "…", "name": "Pro" },          // o null
  "period": "mensual",                           // o null
  "validUntil": "2026-12-09T05:00:00.000Z",      // o null
  "autoRenew": true,
  "renewalIssue": "price_missing"                // price_missing | plan_inactive | null
}
```

**Errores:** `401` sin JWT · `403` rol distinto de `superadmin` · `400` con cualquier query o body
(formato de `docs/api-contract.md`).

## Diseño de la UI

- **Quién la ve:** solo `superadmin`, en `/admin/revenue` dentro de `AdminRoutes` (el guard actual
  redirige a cualquier otro rol). Ítem «Ingresos» en el grupo Superadmin de `nav-config.ts`.
- **Layout** (de arriba abajo; en móvil apila a una columna):
  1. **Cabecera:** título «Ingresos», subtítulo con el mes («Diciembre de 2026, hora de Colombia») y
     `generatedAt` relativo, botón «Actualizar» (refetch).
  2. **Franja de indicadores** (`Card`): **MRR** (monto grande con `formatCop`, debajo «sin IVA:
     {baseCop}» y «{n} suscripciones pagadas»); **Cobros del mes** (monto aprobado, «{n} aprobados ·
     {n} rechazados · {n} con error», y el desglose «Compras {n} · Renovaciones {n}»); **Activaciones
     manuales** («{n} empresas», «No suman al MRR»); **Facturas por emitir** («{n}», la más antigua
     «hace {x}», enlace «Ir a Facturas DIAN» → `/admin/invoices`). Un `Tooltip` en MRR explica la
     fórmula («Último pago aprobado de cada suscripción pagada, dividido entre los meses de su
     periodo»).
  3. **Empresas por atender:** `Tabs` con «Por vencer (7 días) · {n}», «Vencidas · {n}» y «Sin plan
     · {n}». Cada pestaña es una `Table`: Empresa (nombre + slug, enlace), Estado de la empresa
     (`Badge`), Plan y periodo, Vence (fecha de Bogotá y «en {d} días» / «hace {d} días»; vacío en
     sin plan) y **Cobro automático** (`Badge` «Encendido» / «Apagado»; con `renewalIssue`, `Badge`
     destructivo «Sin precio» o «Plan inactivo» con tooltip). En «Por vencer», un resumen «{n} de
     {total} con cobro automático». Si `total > items.length`: «Mostrando {items} de {total}».
- **Estados:** carga con `Skeleton` en cada bloque; error con `Alert` y «Reintentar»; vacíos por
  pestaña («Ninguna empresa vence en los próximos 7 días», «No hay empresas vencidas», «Todas las
  empresas tienen plan»); sin facturas pendientes, «Todas las facturas están emitidas».
- Tokens semánticos, componentes de `src/components/ui/*`, prolijo en light y dark (regla 7). Sin
  gráficas (las históricas están fuera), así que no usa `recharts` ni carga diferida obligatoria.

## Criterios de aceptación

1. **Ruta y roles.** `GET /api/admin/revenue` sin JWT → `401`; con un `admin` (principal o no) →
   `403`; con `superadmin` → `200` con la forma exacta del contrato. La cadena es
   `authenticateJWT → authorize(['superadmin']) → validate → asyncHandler`, sin `requireTenant`.
   Con cualquier query (`?foo=1`) o body → `400`.
2. **MRR por prorrateo.** Con tres suscripciones vigentes `origen: 'pago'` cuyos últimos pagos
   aprobados son mensual `100000.00`, trimestral `270000.00` y anual `1200000.00`, `mrr.totalCop` =
   `"290000.00"` (100000 + 90000 + 100000), `mrr.subscriptions` = 3 y `byPeriod` cuenta uno de cada
   uno. Una semestral de `600000.00` suma `100000.00`. Montos no exactos (p. ej. trimestral
   `100000.00`) se acumulan sin redondear y solo el total se redondea a 2 decimales `ROUND_HALF_UP`.
   `mrr.baseCop` aplica lo mismo sobre `precio.baseCop`. Todos los montos son strings.
3. **MRR excluye lo que no es pago aprobado vigente.** No suman: una suscripción vigente
   `origen: 'manual'` (aunque tenga `ultimoPagoId` de un pago aprobado anterior), una con `origen`
   nulo, una cuyo `ultimoPagoId` apunta a un pago no `APROBADO` o inexistente, una `vencida`, una
   `activa` con `vigenciaHasta` ya pasada y una `sin_plan`. Pagos `PENDIENTE`, `RECHAZADO` o
   `EXPIRADO` de una suscripción pagada no cambian su aporte (solo cuenta `ultimoPagoId`).
4. **Activaciones manuales.** `manualActivations.active` = número de suscripciones vigentes con
   `origen: 'manual'`; no suman al MRR ni a `mrr.subscriptions`. `subscriptions.active` = vigentes de
   cualquier origen.
5. **Cobros del mes.** Solo cuentan pagos con `finalizadoEn` dentro del mes de Bogotá en curso
   (`[from, to)`): `APROBADO` suma a `approved.count` y a `approved.amountCop` (con `decimal.js`), con
   el desglose por `origin` (un pago sin `origin` cuenta como `checkout`); `RECHAZADO` a `declined`;
   `ERROR` a `errored`. Un aprobado el último día del mes anterior a las 23:59 de Bogotá
   (04:59 UTC del día 1) no cuenta; uno del día 1 a las 00:00 de Bogotá sí. `EXPIRADO`, `ANULADO` y
   `PENDIENTE` no cuentan.
6. **Vencidas, sin plan y por vencer.** Con `now` fijo: `expired` lista las suscripciones `vencida` y
   las `activa` con `vigenciaHasta <= now`; `noPlan`, los tenants sin documento de suscripción y los
   `sin_plan`; `expiringSoon`, las vigentes con `vigenciaHasta <= now + 7 días` (una a 8 días no
   aparece). `subscriptions.expired`/`noPlan` y los `total` coinciden con esas listas. Cada fila
   trae `autoRenew` (= `renovacionAutomatica`) y `renewalIssue` (`code` o `null`), y
   `expiringSoon.withAutoRenew` cuenta las de la ventana con el switch encendido. Cada tenant aparece
   en una sola de las tres listas o en ninguna.
7. **Orden y tope.** `expiringSoon` por `validUntil` ascendente, `expired` por `validUntil`
   descendente, `noPlan` por creación del tenant descendente, con desempate por `name`. Con más de 50
   filas, `items` trae 50 y `total` el número real.
8. **Facturas por emitir.** `pendingInvoices.count` = facturas `pending_issue` de todos los tenants;
   `totalAmountCop` su suma (string); `oldestAgeHours` la antigüedad en horas de la más antigua (con
   el mismo cálculo que la cola, `computeAgeHours`), o `null` sin facturas; `byAge` reparte en
   `< 24 h`, `24–72 h` y `> 72 h`. Las `issued` no cuentan.
9. **Sin PII ni datos fiscales.** El cuerpo serializado de la respuesta no contiene, para ningún
   tenant sembrado, su `fiscalProfile`/`fiscalData`/`buyer` (documento, razón social, correo,
   teléfono, dirección), su `nit`, su `contacto`, los `last4`/`brand`/`providerPaymentSourceId` de su
   tarjeta, referencias ni ids de pago, ni aceptaciones. Las facturas no aparecen como filas.
10. **Solo lectura.** Una llamada al endpoint no escribe en ninguna colección (antes y después, los
    documentos de `tenants`, `subscriptions`, `payments` e `invoices` son idénticos; no se crea el
    documento de suscripción de un tenant sin plan).
11. **Pantalla.** `/admin/revenue` solo es accesible a `superadmin` (un `admin` es redirigido a `/`);
    el ítem «Ingresos» aparece en el grupo Superadmin. Muestra los cuatro indicadores, las tres
    pestañas con sus conteos y filas (con el badge de cobro automático y el de `renewalIssue`), el
    enlace de cada empresa a `/admin/tenants?search=<slug>&open=<tenantId>` y el de Facturas DIAN, y
    los estados de carga, vacío y error con reintento. Datos vía `apiClient` (`/admin/revenue`, sin
    prefijo `/api`) y TanStack Query; el frontend solo formatea los strings de dinero, no opera con
    ellos.
12. **Deep link a la empresa.** Al entrar a `/admin/tenants?search=acme&open=<idAcme>`, la búsqueda
    queda en «acme» y se abre el diálogo de edición de Acme una sola vez; luego los parámetros se
    limpian de la URL. Con un `open` que no está en el resultado, solo se aplica la búsqueda. Sin
    parámetros, la página se comporta como hoy.
13. **Regla 7 y tema.** Antes de escribir o tocar un componente (incluido `AdminTenantsPage`) se
    invocan `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` y se
    aplican sus criterios. Se usan `Card`, `Tabs`, `Table`, `Badge`, `Tooltip`, `Skeleton`, `Alert` y
    `Button` de `src/components/ui/` (instalando con `shadcn@3.8.5` el que falte). Cero colores
    arbitrarios; correcto en light y dark, con foco visible.
14. **Aislamiento multi-tenant.** Con los tenants A (pagado, vigente, cobro automático encendido) y B
    (manual, por vencer) con datos distintos: cada fila refleja solo los datos de su `tenantId` (la
    suscripción, el plan y el `renewalIssue` de A nunca aparecen en la fila de B), el MRR suma solo el
    pago de A y la respuesta cumple el CA 9. Un `admin` con token de A recibe `403` (no ve ni su propia
    fila). Ninguna ruta, consulta `*Scoped` ni comportamiento de tenant cambia. Las lecturas directas
    (`Model.find/aggregate`) se limitan a `admin-revenue.service.ts`, con el comentario de excepción
    §5.3, y quedan documentadas en `docs/multi-tenancy.md` §5.3. `pnpm --filter @sofiapp/api
    typecheck` (`tsc --noEmit`) y `pnpm --filter @sofiapp/api test` en verde (incluidas las suites de
    aislamiento existentes), y `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint`
    y `pnpm --filter @sofiapp/web test` en verde.

## Dependencias

- **Requiere (en la rama apilada):**
  - [HU-SAAS-03](../HU-SAAS-03-metricas-globales/spec.md): patrón de feature global de superadmin
    (`admin-metrics`), excepción §5.3 y estilo del tablero.
  - [HU-BILL-03](../HU-BILL-03-subscription-activation/spec.md): `subscriptions.origen`
    (`pago`/`manual`), `ultimoPagoId` y la activación manual que conserva `ultimoPagoId`.
  - [HU-BILL-07](../HU-BILL-07-dian-invoice/spec.md): colección `invoices`, `pending_issue`, índice
    `{ status, createdAt }`, `computeAgeHours` y la pantalla `/admin/invoices`.
  - [HU-BILL-04](../HU-BILL-04-automatic-renewal-backend/spec.md): `payments.origin`,
    `renovacionAutomatica` en uso y `subscriptions.renewalIssue`.
  - [HU-BILL-12](../HU-BILL-12-billing-autorenew-ui/spec.md): anterior en la cadena (solo UI del
    tenant; no aporta contrato a esta spec).
  - HT-PAY-03 (estado `vencida`), ADR 0005 (dinero), ADR 0025 §2 (`isSubscriptionCurrent`).
- **Habilita:** HT-PAY-06 (el smoke test real se ve reflejado en «Cobros del mes» y en el MRR).
