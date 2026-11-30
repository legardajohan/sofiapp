# HU-SAAS-04 — Plan técnico

> El CÓMO de `spec.md`. Respeta el `CLAUDE.md` raíz, `apps/backend/CLAUDE.md` y `docs/multi-tenancy.md`.
> `Plan` es un **catálogo global** (sin `tenantId`, como `Tenant`): no usa el repositorio `*Scoped` y
> se gestiona solo desde rutas de superadmin. Código nuevo en inglés (regla 8); los campos legados de
> `Plan` (`nombre`, `precios`, `limites`, `activo`, `precio`) se leen en el borde.

## Archivos a crear / tocar

```
apps/backend/
├── package.json                                     ← AMPLIAR: script "migrate:plan-catalog"
└── src/
    ├── services/pricing/
    │   ├── plan-savings.util.ts                     ← NUEVO: computeSavingsPct / computePlanSavings
    │   └── plan-savings.util.test.ts                ← NUEVO: vectores
    ├── features/plan/
    │   ├── plan.types.ts                            ← AMPLIAR: IPlan.tier/featured, IPlanResponse.tier/featured/savingsPct
    │   ├── plan.model.ts                            ← AMPLIAR: tier, featured + índice único parcial
    │   ├── plan.validation.ts                       ← AMPLIAR: tier (create obligatorio), featured
    │   ├── plan.service.ts                          ← AMPLIAR: transacción de destacado, orden por tier, savingsPct
    │   ├── plan.sort.ts                             ← NUEVO: comparePlansByTier (lo usan los dos catálogos)
    │   ├── plan.constants.ts                        ← RETIRAR (vacío y sin importadores)
    │   ├── plan.featured.test.ts                    ← NUEVO: un solo destacado + 409 por colisión
    │   ├── plan.service.test.ts                     ← AMPLIAR: tier/featured/savingsPct/orden
    │   └── plan.routes.test.ts                      ← AMPLIAR: 400 sin tier; 403 a usuario de empresa
    ├── features/billing/
    │   ├── billing.types.ts                         ← AMPLIAR: ICatalogPlan.tier/featured, ICatalogPrice.savingsPct
    │   ├── billing.mappers.ts                       ← AMPLIAR: toCatalogPlan / ICatalogablePlan
    │   ├── billing-catalog.service.ts               ← AMPLIAR: select tier/featured, savingsPct, orden por tier
    │   └── billing-catalog.service.test.ts          ← NUEVO o AMPLIAR: catálogo ordenado + savingsPct
    ├── seed/
    │   ├── plan-catalog.data.ts                     ← NUEVO: NEW_PLAN_CATALOG (Starter, Pro, Enterprise)
    │   ├── seed-plans.ts                            ← REESCRIBIR: siembra solo con catálogo vacío
    │   └── seed-plans.test.ts                       ← NUEVO
    └── scripts/
        ├── migrate-plan-catalog.ts                  ← NUEVO: migratePlanCatalog({ dryRun })
        └── migrate-plan-catalog.test.ts             ← NUEVO: idempotencia, dry-run, colisión
docs/api-contract.md                                 ← AMPLIAR: tier, featured, savingsPct en ambos catálogos
```

No hay feature nueva ni montaje en `app.ts`: las rutas `/api/admin/plans*` y `GET /api/billing/plans`
ya existen. No se toca `@sofiapp/shared` (`PERIODOS_COBRO` y `MESES_POR_PERIODO_COBRO` ya están). El
espejo de tipos del frontend (`features/billing/types`, `admin-plans`) lo actualiza DSN-05; los campos
son aditivos y no rompen el build.

## Contratos

### Modelo (`plan.model.ts`)

```ts
tier: { type: Number, min: 1, validate: Number.isInteger },   // not required: legacy plans lack it
featured: { type: Boolean, default: false },

PlanSchema.index({ featured: 1 }, { unique: true, partialFilterExpression: { featured: true } });
```

`tier` no es `required` en Mongoose a propósito: hay planes en producción sin él hasta correr el
script, y muchos tests crean `Plan` sin `tier`. La obligatoriedad para planes nuevos vive en Zod.

### Tipos

```ts
// plan.types.ts
export interface IPlan { /* ...legacy fields... */ tier?: number; featured?: boolean; }

/** Derived, not persisted (ADR 0024 §3). Always the 4 periods; `mensual` is always null. */
export type PlanSavingsResponse = Record<PeriodoCobro, number | null>;

export interface IPlanResponse {
  /* ...existing fields... */
  tier: number | null;
  featured: boolean;
  savingsPct: PlanSavingsResponse;
}

// billing.types.ts
export interface ICatalogPrice { totalCop; baseCop; vatCop; monthlyEquivalentCop; savingsPct: number | null; }
export interface ICatalogPlan { /* ...existing... */ tier: number | null; featured: boolean; }
```

`ICatalogablePlan` (billing.mappers) gana `tier?: number` y `featured?: boolean`; `toCatalogPlan` los
mapea a `tier ?? null` y `featured ?? false`.

### Validación Zod (`plan.validation.ts`)

```ts
const tierSchema = z.coerce.number().int().min(1);
// create body: tier: tierSchema (obligatorio), featured: z.boolean().optional()
// update body: tier: tierSchema.optional(), featured: z.boolean().optional()
```

`featured` es `z.boolean()` sin coacción (evita que `"false"` sea `true`). `tier` sigue el patrón de
`limites` (`z.coerce.number()`), coherente con el resto del formulario del superadmin. `tier: null`
no pasa (no se puede borrar el nivel).

### Ahorro (`services/pricing/plan-savings.util.ts`)

```ts
/** ADR 0024 §3. Pure; `decimal.js` only, no floats until the final integer. */
export function computeSavingsPct(
  period: PeriodoCobro,
  periodPrice: Decimal | null,
  monthlyPrice: Decimal | null,
): number | null;
// null if period === 'mensual' || !periodPrice || !monthlyPrice || monthlyPrice.lte(0)
// full = monthlyPrice.times(MESES_POR_PERIODO_COBRO[period])
// pct  = new Decimal(1).minus(periodPrice.div(full)).times(100).floor()
// return pct.lte(0) ? null : pct.toNumber()

/** All 4 periods from the legacy `precios` (Decimal128) map. */
export function computePlanSavings(precios: IPreciosPlan | undefined): PlanSavingsResponse;
```

Vive en `services/pricing/` (junto a `money.util.ts`) porque lo consumen dos features (`plan` y
`billing`); así hay **un solo cálculo**. `Decimal128 → Decimal` con `new Decimal(v.toString())`.

#### Vectores

| Mensual | Periodo | Precio periodo | Esperado | Por qué |
|---|---|---|---|---|
| 100000 | trimestral | 285000 | 5 | 285000/300000 = 0,95 |
| 100000 | semestral | 540000 | 10 | exacto |
| 100000 | anual | 1000000 | 16 | 16,67 → hacia abajo (no 17) |
| 100000 | anual | 852000 | 29 | 0,29 exacto (en float `0.29*100` da 28,999…) |
| 119000 | anual | 1142400 | 20 | 1142400/1428000 = 0,8 |
| 100000 | anual | 1200000 | `null` | ahorro 0 |
| 100000 | anual | 1300000 | `null` | más caro que el mensual |
| 100000 | mensual | 100000 | `null` | el mensual nunca muestra ahorro |
| sin precio | anual | 1000000 | `null` | sin precio mensual |

### Servicio de planes (`plan.service.ts`)

- `mapPlanToResponse` añade `tier: doc.tier ?? null`, `featured: doc.featured ?? false`,
  `savingsPct: computePlanSavings(doc.precios)`.
- `listPlans`: sin `.sort({ precio: 1 })` en Mongo; ordena en memoria con `comparePlansByTier`.
- **Destacado.** Helper interno:

  ```ts
  async function withFeaturedExclusive<T>(
    planId: Types.ObjectId,
    featured: boolean | undefined,
    write: (session: ClientSession) => Promise<T>,
  ): Promise<T>;
  ```

  Si `featured !== true`, ejecuta `write` sin transacción (comportamiento actual). Si es `true`, abre
  `mongoose.startSession()` + `session.withTransaction`, hace
  `Plan.updateMany({ _id: { $ne: planId }, featured: true }, { $set: { featured: false } }, { session })`
  y luego `write(session)`. `createPlan` genera el `_id` antes (`new Types.ObjectId()`) para poder
  excluirlo; `updatePlan` usa el `id` del parámetro. Patrón de sesión igual al de
  `subscription.service.ts` / `tenant.service.ts`.
- **Colisión.** Un `E11000` sobre el índice `featured_1` (dos marcados a la vez) se traduce a
  `AppError('Otro plan se marcó como destacado al mismo tiempo. Vuelve a intentarlo.', 409)`. Se
  distingue del `E11000` de `nombre` por `keyPattern.featured`.
- `updatePlan` añade `tier` y `featured` al `$set` cuando vienen.

### Orden (`plan.sort.ts`)

```ts
export function comparePlansByTier(
  a: { tier?: number | null; nombre: string },
  b: { tier?: number | null; nombre: string },
): number; // tier asc, missing tier last, then nombre via localeCompare('es')
```

Se ordena en memoria (el catálogo es de decenas de documentos): en Mongo, `sort({ tier: 1 })` pone
primero los que no tienen `tier`.

### Catálogo del admin (`billing-catalog.service.ts`)

- `select('nombre descripcion limites precios tier featured')`, sin `.sort` en Mongo; tras filtrar los
  pagables, `out.sort` con `comparePlansByTier` (sobre el documento, antes de mapear).
- Por cada periodo con precio, `savingsPct: computeSavingsPct(period, total, monthly)`, donde
  `monthly` es `precios.mensual` si es > 0, o `null`.

### Script `migrate-plan-catalog.ts`

```ts
export interface PlanCatalogMigrationReport {
  renamedLegacyPro: boolean;
  tiersAssigned: Array<{ name: string; tier: number }>;
  created: string[];
  featured: string | null;          // plan marked featured in this run
  withoutTier: string[];            // legacy plans still without tier (not invented)
}
export async function migratePlanCatalog(opts: { dryRun: boolean }): Promise<PlanCatalogMigrationReport>;
```

Pasos (calcula el reporte leyendo; si no es `dryRun`, escribe todo en **una transacción**):

1. `await Plan.createIndexes()` (fuera de la transacción, y solo si no es `dryRun`): asegura el índice
   parcial en bases donde `autoIndex` no corrió. **No** `syncIndexes` (borraría índices).
2. **Colisión:** si existen «Pro (anterior)» y un «Pro» sin `tier` → lanza error y no escribe nada.
3. **Pro legado:** el plan `{ nombre: 'Pro', tier: { $exists: false } }` → `nombre: 'Pro (anterior)'`,
   `tier: 3`. Un «Pro» con `tier` es el nuevo: no se toca.
4. **Tiers legados:** `Básico` → 1, `Estándar` → 2, solo con `tier: { $exists: false }`.
5. **Catálogo nuevo:** por cada entrada de `NEW_PLAN_CATALOG`, si no existe un plan con ese `nombre`,
   se crea (`activo: false`, sin `precios`, `numeroVersion: 1`, `featured: false`).
6. **Destacado:** si `Plan.countDocuments({ featured: true }) === 0`, marca el Pro nuevo
   (`{ nombre: 'Pro', tier: 2 }`).
7. **Reporte:** `withoutTier` = nombres de planes que siguen sin `tier`.

`main()` sigue el patrón de `migrate-precios-plan.ts` (`--dry-run`, `mongoose.connect(env.MONGODB_URI)`,
log sin PII y `disconnect` en `finally`; guard `import.meta.url === pathToFileURL(argv[1])`).
`package.json`: `"migrate:plan-catalog": "tsx --env-file .env src/scripts/migrate-plan-catalog.ts"`.

### Datos del catálogo nuevo (`seed/plan-catalog.data.ts`)

```ts
export const NEW_PLAN_CATALOG: ReadonlyArray<NewCatalogPlan> = [
  { nombre: 'Starter',    tier: 1, featured: false, ... },
  { nombre: 'Pro',        tier: 2, featured: true,  ... },
  { nombre: 'Enterprise', tier: 3, featured: false, ... },
];
```

Cada entrada lleva `descripcion` breve en español, `limites` y `perfilesPermitidos` **de marcador**
(copiados de Básico, Estándar y Pro del seed actual; el schema exige `limites` y
`administradores ≥ 1`), `precio: 0` (USD de referencia), `activo: false` y **sin `precios`**. Un
comentario deja claro que los límites y precios reales los carga el superadmin en la UI (pregunta
abierta 2 del plan 04). El `featured` del dato lo usan el seed (base vacía) y el paso 6 del script.

### Seed (`seed-plans.ts`)

`seedPlans()`: si `Plan.estimatedDocumentCount() > 0` no hace nada; si es 0, inserta
`NEW_PLAN_CATALOG` tal cual (con `featured` en el Pro). Desaparece el upsert por nombre de Básico /
Estándar / Pro, que en una base ya migrada volvería a crear un «Pro» legado o chocaría con el nuevo.
Se sigue llamando en el arranque de `app.ts`, sin cambios allí.

### Endpoints (sin rutas nuevas)

| Método | Ruta | Cadena | Cambio |
|---|---|---|---|
| GET | `/api/admin/plans` | `authenticateJWT → authorize(['superadmin']) → validate → asyncHandler` | + `tier`, `featured`, `savingsPct`; orden por `tier` |
| POST | `/api/admin/plans` | igual | `tier` obligatorio, `featured` opcional (transacción) |
| PATCH | `/api/admin/plans/:id` | igual | `tier`, `featured` opcionales (transacción) |
| GET | `/api/billing/plans` | sin cambios en la cadena | + `tier`, `featured`, `prices.<p>.savingsPct`; orden por `tier` |

Rutas de superadmin, cross-tenant: omiten `requireTenant` (regla del backend). No hay jobs BullMQ.

## Notas

- **Multi-tenancy.** `plans` es global como `tenants`; su excepción al repositorio scoped ya está
  documentada en `plan.model.ts` y `plan.service.ts`. Esta spec no la amplía: no hay ruta de tenant
  que escriba en `plans`, y el test de rutas lo fija.
- **Un plan inactivo puede ser el destacado** (el script marca el Pro nuevo, inactivo). El catálogo del
  admin solo muestra pagables, así que no se ve hasta que el superadmin lo active.
- **Dos planes pueden compartir `tier`** (ADR 0024 §1, p. ej. Pro (anterior) y Enterprise). No hay
  índice único sobre `tier`.
- **`deletePlan`** de un plan destacado lo deja sin destacado; no se elige otro automáticamente.
- `savingsPct` en el catálogo del superadmin se calcula aunque el plan esté inactivo: es información
  para el editor de precios.
- El orden de los planes cambia (antes `precio` USD asc). El frontend actual no depende de ese orden.
- Ningún log del script incluye datos de tenants: solo nombres de planes y conteos.

## Verificación

```bash
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
pnpm --filter @sofiapp/web build   # sanity: los campos nuevos son aditivos
```

Manual (opcional, en una copia de la base): `pnpm --filter @sofiapp/api migrate:plan-catalog -- --dry-run`,
luego sin `--dry-run`, luego otra vez (reporte vacío).
