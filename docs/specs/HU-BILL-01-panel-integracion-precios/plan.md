# HU-BILL-01 — Plan técnico (CÓMO)

## Archivos a crear / tocar

```
docs/
├── adr/0023-periodo-mensual.md                    # NUEVO — enmienda D5 de ADR 0021
├── adr/README.md                                  # + fila 0023
├── adr/0021-modelo-de-cobro-wompi.md              # nota "D5 enmendada por ADR 0023"
├── 01-pasarela.md                                 # D3 (precios por periodo, opcionales), D5 (4 periodos), §4 BILL-01, pregunta 5
├── integrations/wompi.md                          # periodos, API_PUBLIC_URL, panel de la integración
├── domain.md / data-model.md                      # Plan.precios, sin periodicidad, periodo mensual
└── 00-deploy.md                                   # API_PUBLIC_URL

packages/shared/src/billing.ts                     # PERIODOS_COBRO + 'mensual', MESES_POR_PERIODO_COBRO.mensual = 1

apps/backend/
├── package.json                                   # + "migrate:precios-plan"
└── src/
    ├── config/env.ts                              # + API_PUBLIC_URL (url, opcional)
    ├── features/plan/
    │   ├── plan.constants.ts                      # − PERIODICIDADES_PLAN / PERIODICIDAD_PLAN_DEFAULT
    │   ├── plan.types.ts                          # + IPreciosPlan, PreciosPlanDTO; − periodicidad
    │   ├── plan.model.ts                          # + PreciosPlanSchema (Decimal128 ×4, _id:false); − periodicidad
    │   ├── plan.validation.ts                     # + preciosSchema; − periodicidad
    │   ├── plan.service.ts                        # mapPlanToResponse: precios → string|null, pagable; create/update con precios
    │   └── *.test.ts                              # ajustar fixtures (sin periodicidad) + casos de precios
    ├── seed/seed-plans.ts                         # planes semilla con precios (sin periodicidad)
    ├── seed/migrate-plan-fields.ts                # dejar de escribir periodicidad (si la escribe)
    ├── scripts/
    │   ├── migrate-precios-plan.ts                # NUEVO — migrarPreciosPlan(dryRun)
    │   └── migrate-precios-plan.test.ts           # NUEVO
    ├── features/billing/
    │   ├── billing-admin.types.ts                 # NUEVO — IEstadoIntegracion, IEstadoLlave, IResultadoSonda
    │   ├── billing-admin.validation.ts            # NUEVO — esquemas vacíos ({}), por consistencia de la cadena
    │   ├── billing-admin.service.ts               # NUEVO — obtenerEstadoIntegracion(), probarConexion(), enmascarar()
    │   ├── billing-admin.controller.ts            # NUEVO
    │   ├── billing-admin.routes.ts                # NUEVO — GET /integracion, POST /integracion/prueba
    │   ├── billing-admin.service.test.ts          # NUEVO
    │   └── billing-admin.routes.test.ts           # NUEVO — 401/403, sin fugas de llaves
    └── app.ts                                     # app.use('/api/admin/billing', billingAdminRoutes)

apps/frontend/src/
├── api/admin-billing.ts                           # NUEVO — getEstadoIntegracion, probarConexion
├── features/admin-billing/
│   ├── pages/AdminBillingPage.tsx                 # NUEVO
│   ├── components/IntegrationStatusCard.tsx       # NUEVO
│   ├── components/KeyStatusList.tsx               # NUEVO
│   ├── components/WebhookUrlField.tsx             # NUEVO (copiar)
│   ├── hooks/useEstadoIntegracion.ts              # NUEVO — useQuery + useMutation(prueba)
│   └── types/index.ts                             # NUEVO
├── features/admin-plans/
│   ├── types/domain.ts, api.ts, index.ts          # − PERIODICIDADES_PLAN; + PERIODOS_COBRO (de @sofiapp/shared), precios, pagable
│   ├── pricing.ts                                 # + ahorroVsMensual(precios)
│   ├── components/PlanForm.tsx                    # 4 inputs COP (precios), precio USD rotulado "referencia de costeo"
│   ├── components/PlanCards.tsx                   # periodos con precio, ahorro, "No pagable"; glow por plan, no por periodicidad
│   └── components/PlanTable.tsx                   # columna de precios por periodo + pagable
├── routes/AdminRoutes.tsx                         # + 'billing' (lazy)
└── components/layout/nav-config.ts                # + "Integración de pagos" (grupo Superadmin)
```

## Contratos

### Shared

```ts
export const PERIODOS_COBRO = ['mensual', 'trimestral', 'semestral', 'anual'] as const;
export const MESES_POR_PERIODO_COBRO: Record<PeriodoCobro, number> = { mensual: 1, trimestral: 3, semestral: 6, anual: 12 };
```

### Plan

```ts
// plan.types.ts
export type IPreciosPlan = Partial<Record<PeriodoCobro, Types.Decimal128>>;
export type PreciosPlanDTO = Partial<Record<PeriodoCobro, string>>;        // entrada
export type PreciosPlanResponse = Record<PeriodoCobro, string | null>;     // salida (los 4 siempre presentes)

// plan.model.ts
const PreciosPlanSchema = new Schema<IPreciosPlan>(
  { mensual: Decimal128, trimestral: Decimal128, semestral: Decimal128, anual: Decimal128 },  // todos opcionales
  { _id: false },
);
// PlanSchema: + precios: { type: PreciosPlanSchema, default: () => ({}) }; − periodicidad

// plan.validation.ts — ADR 0005 §4
const montoCop = z.string().regex(/^\d+(\.\d{1,2})?$/).refine((v) => new Decimal(v).gt(0));
const preciosSchema = z.object({
  mensual: montoCop.optional(), trimestral: montoCop.optional(),
  semestral: montoCop.optional(), anual: montoCop.optional(),
}).strict();
// en update: cada periodo acepta `null` para borrar ese precio
```

En `mapPlanToResponse`:
- `precios` → `PreciosPlanResponse` (Decimal128 → string con `toString()`; si falta, `null`);
- `pagable = plan.activo && PERIODOS_COBRO.some((p) => plan.precios?.[p] != null)`.

`pagable` es un **derivado**: no se persiste.

### Migración (`scripts/migrate-precios-plan.ts`)

```ts
export async function migrarPreciosPlan(dryRun = false): Promise<{ migrados: number; sinPrecio: string[] }>;
```

- Itera `Plan.find({ periodicidad: { $exists: true } })`. Es un catálogo global: no hay tenant.
- Si `precios` está vacío y existe `fotografiaFinanciera.precioFinalCop`, escribe
  `precios[periodicidad ?? 'mensual'] = Decimal128(precioFinalCop)`.
- Siempre hace `$unset: { periodicidad: '' }`.
- Los planes sin fotografía van a `sinPrecio` (se listan por consola, por nombre).
- `main()` sigue el patrón de `migrate-tipo-mensaje.ts`, con `--dry-run` y el script
  `"migrate:precios-plan"` en `package.json`.

### Panel de la integración

```ts
// billing-admin.types.ts
export type NombreLlave = 'WOMPI_PUBLIC_KEY' | 'WOMPI_PRIVATE_KEY' | 'WOMPI_EVENTS_SECRET' | 'WOMPI_INTEGRITY_SECRET';
export interface IEstadoLlave { nombre: NombreLlave; presente: boolean; formatoValido: boolean; mascara: string | null }
export interface IEstadoIntegracion {
  proveedor: 'wompi' | 'stub';
  entorno: 'sandbox' | 'production';
  llaves: IEstadoLlave[];
  urlEventos: string | null;       // `${API_PUBLIC_URL}/api/webhooks/wompi`
  redirectUrl: string | null;      // WOMPI_REDIRECT_URL
}
export interface IResultadoSonda { ok: boolean; latenciaMs: number; mensaje: string }

// billing-admin.service.ts
export function enmascarar(nombre: NombreLlave, valor: string | undefined, entorno: EntornoWompi): IEstadoLlave;
//  pública/privada: `${prefijo}…${ultimos4}`; secretos: `${prefijo}…` (sin sufijo); ausente: mascara null
export function obtenerEstadoIntegracion(): IEstadoIntegracion;
export async function probarConexion(): Promise<IResultadoSonda>;
//  t0 = performance.now(); await getPaymentProvider().obtenerTokensAceptacion()
//  AppError 504 → 'Wompi no respondió a tiempo'; 503 → 'Wompi rechazó las llaves'; otro → 'Wompi no disponible'
```

Rutas (`/api/admin/billing`):

```ts
router.get('/integracion', authenticateJWT, authorize(['superadmin']), asyncHandler(obtenerEstadoIntegracionController));
router.post('/integracion/prueba', authenticateJWT, authorize(['superadmin']), asyncHandler(probarConexionController));
```

No llevan `validate`, porque no tienen entrada. Igual se deja `billing-admin.validation.ts` con
esquemas `{}` estrictos que rechazan body y query inesperados, para no romper el patrón de 6 archivos.

### Frontend

- `useEstadoIntegracion()`: `useQuery(['admin-billing-integracion'])`.
- `useProbarConexion()`: `useMutation`; el resultado se muestra en línea, no en un toast.
- `ahorroVsMensual(precios)`: para cada periodo `p ≠ mensual` con precio, compara
  `1 − precio[p] / (precio.mensual × meses[p])`. Si no hay precio mensual, no muestra ahorro. El
  cálculo se hace con `decimal.js` o con enteros de pesos: no se hacen cuentas monetarias con `number`
  sobre strings decimales (ADR 0005).
- `PlanForm`: los 4 precios en un grupo "Precio de cobro (COP, IVA incluido)", con ayuda "Deja vacío
  un periodo para no ofrecerlo". El `precio` USD pasa a un bloque "Costeo".

## Notas

- **Riesgo de regresión**: `periodicidad` aparece en tests, en `seed-plans.ts`, en
  `migrate-plan-fields.ts` y en el costeo (`plan-costing.integration.test.ts`). Se busca con
  `grep -rn periodicidad apps packages` y no debe quedar ningún uso en código de runtime.
- **`seedPlans`** corre en el arranque (`app.ts`). Si siembra planes con `periodicidad`, Mongoose en
  modo `strict` la ignora, pero conviene limpiarla y sembrar `precios` de ejemplo solo en desarrollo.
- **No se toca la máquina de estados** ni el cálculo de la vigencia: solo se amplía el enum de periodos.
- `API_PUBLIC_URL` también le servirá a HT-PAY-06 (checklist) y se documenta en `00-deploy.md`.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test`
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test`
- `pnpm --filter @sofiapp/api migrate:precios-plan -- --dry-run` contra una base local con planes
  viejos: lista los planes que migraría y los que quedan sin precio.
- Revisión visual: la hace el usuario (memoria `feedback-live-verification`).
