# HU-SAAS-04 — Tasks

> Checklist ejecutable de `plan.md`. Rama `feat/HU-SAAS-04` (apilada sobre `docs/ADR-0024`). Código,
> comentarios y nombres de tests en inglés; mensajes de `AppError` y docs en español.

## Implementación

### 1. Cálculo del ahorro (base de todo) — CA 4
- [x] `src/services/pricing/plan-savings.util.ts`: `computeSavingsPct(period, periodPrice, monthlyPrice)`
      y `computePlanSavings(precios)` con `decimal.js`, `floor`, `null` en mensual / sin mensual / ≤ 0.

### 2. Tipos — CA 5, 6
- [x] `plan.types.ts`: `IPlan.tier?`, `IPlan.featured?`, `PlanSavingsResponse`, y en `IPlanResponse`
      `tier: number | null`, `featured: boolean`, `savingsPct`.
- [x] `billing.types.ts`: `ICatalogPrice.savingsPct: number | null`; `ICatalogPlan.tier: number | null`,
      `ICatalogPlan.featured: boolean`.

### 3. Modelo — CA 1
- [x] `plan.model.ts`: `tier` (`min: 1`, entero, no `required`), `featured` (`default: false`) e índice
      `{ featured: 1 }` único parcial `{ featured: true }`.

### 4. Validación — CA 2
- [x] `plan.validation.ts`: `tierSchema = z.coerce.number().int().min(1)`; `createPlanSchema` con `tier`
      obligatorio y `featured: z.boolean().optional()`; `updatePlanSchema` con ambos opcionales.

### 5. Orden — CA 7
- [x] `plan.sort.ts`: `comparePlansByTier` (tier asc, sin tier al final, luego `nombre`).

### 6. Servicio de planes — CA 3, 6, 7
- [x] `mapPlanToResponse`: `tier`, `featured`, `savingsPct: computePlanSavings(doc.precios)`.
- [x] `listPlans`: quitar `.sort({ precio: 1 })`; ordenar con `comparePlansByTier`.
- [x] Helper `withFeaturedExclusive` (sesión + `withTransaction` solo si `featured === true`; desmarca
      los demás con `updateMany` en la sesión).
- [x] `createPlan`: `_id` generado antes; crea dentro del helper; persiste `tier` y `featured`.
- [x] `updatePlan`: `tier` y `featured` en el `$set`; escribe dentro del helper.
- [x] Traducir `E11000` con `keyPattern.featured` a `AppError(…, 409)`; el de `nombre` sigue como hoy.

### 7. Catálogo del admin — CA 5, 7
- [x] `billing.mappers.ts`: `ICatalogablePlan` con `tier?`/`featured?`; `toCatalogPlan` los mapea.
- [x] `billing-catalog.service.ts`: `select` con `tier featured`; `savingsPct` por periodo; orden con
      `comparePlansByTier`; sin cambios en la allow-list de campos.

### 8. Catálogo nuevo, script y seed — CA 8, 9, 10
- [x] `src/seed/plan-catalog.data.ts`: `NEW_PLAN_CATALOG` (Starter 1, Pro 2 `featured`, Enterprise 3;
      inactivos, sin `precios`, límites de marcador comentados como tales).
- [x] `src/scripts/migrate-plan-catalog.ts`: `migratePlanCatalog({ dryRun })` con los pasos 1–7 de
      `plan.md`, transacción única, aborto por colisión, reporte `PlanCatalogMigrationReport`, `main()`
      con `--dry-run`.
- [x] `package.json`: `"migrate:plan-catalog"`.
- [x] `src/seed/seed-plans.ts`: siembra `NEW_PLAN_CATALOG` solo si `estimatedDocumentCount() === 0`.
- [x] Retirar `src/features/plan/plan.constants.ts` (confirmar con grep que nada lo importa).

### 9. Documentación — CA 5, 6
- [x] `docs/api-contract.md`: `GET /api/billing/plans` con `tier`, `featured` y
      `prices.<periodo>.savingsPct`; `/api/admin/plans` con `tier`, `featured`, `savingsPct`, `tier`
      obligatorio al crear y regla de un solo destacado. Orden por `tier`.

> Sin montaje en `app.ts`: no hay rutas nuevas.

## Tests

- [x] `plan-savings.util.test.ts` — los 9 vectores de `plan.md` (incluye 16 por redondeo hacia abajo,
      29 exacto, `null` en mensual, sin mensual, ahorro 0 y negativo). Asserts sobre enteros, sin
      `toBeCloseTo`. (CA 4)
- [x] `plan.featured.test.ts` (CA 3):
  - [x] Crear A con `featured: true`, luego B con `featured: true` → solo B destacado.
  - [x] `PATCH` A `featured: true` → A destacado, B no.
  - [x] `PATCH` A `featured: false` → ninguno destacado.
  - [x] Insertar directo dos `featured: true` viola el índice parcial (red de seguridad).
  - [x] La colisión por índice se traduce a 409 (simulando el `E11000` con `keyPattern.featured`).
- [x] `plan.service.test.ts` (CA 6, 7): `IPlanResponse` trae `tier`, `featured`, `savingsPct` (4
      periodos); `listPlans` ordenado por `tier`, sin `tier` al final, empate por `nombre`.
- [x] `plan.routes.test.ts` (CA 2, 11):
  - [x] `POST` sin `tier` → 400; `tier: 0` → 400; `tier: 1.5` → 400; `featured: "true"` → 400.
  - [x] `PATCH` con `tier: null` → 400.
  - [x] **Aislamiento / catálogo global:** token de `admin` con `tenantId` → 403 en `POST`, `PATCH`
        (`{ featured: true, tier: 9 }`) y `DELETE`; el documento queda igual.
  - [x] Actualizar los `POST` existentes del archivo para que envíen `tier`.
- [x] `billing-catalog.service.test.ts` (CA 5, 7): planes con tiers 3, 1, 2 salen 1, 2, 3; cada precio
      trae `savingsPct`; sin precio mensual todos `null`; la respuesta no trae `costoEstimado`,
      `fotografiaFinanciera` ni `precio`.
- [x] `migrate-plan-catalog.test.ts` (CA 8, 9):
  - [x] Base con Básico, Estándar, Pro legados → Pro (anterior) 3, Básico 1, Estándar 2; Starter,
        Pro, Enterprise creados inactivos y sin `precios`; Pro nuevo destacado.
  - [x] Segunda corrida: base idéntica y reporte sin cambios.
  - [x] `--dry-run` (`dryRun: true`): reporte igual al de la corrida real y ningún documento cambia.
  - [x] Con un destacado previo elegido por el superadmin, el script no lo cambia.
  - [x] Un plan con `tier` ya asignado no se sobrescribe; un legado desconocido aparece en `withoutTier`.
  - [x] «Pro (anterior)» + «Pro» sin `tier` → error y cero escrituras.
- [x] `seed-plans.test.ts` (CA 10): base vacía → siembra Starter/Pro/Enterprise con Pro destacado;
      base con planes → no escribe; nunca crea un «Pro» sin `tier`.
- [x] Revisar los tests existentes que crean `Plan` vía `createPlan`/`POST` (no los que usan
      `Plan.create` directo, que siguen válidos sin `tier`).

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` en verde. (CA 12)
- [x] `pnpm --filter @sofiapp/api test` en verde. (CA 12)
- [x] `pnpm --filter @sofiapp/web build` en verde sin tocar el frontend. (CA 12)
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: `plans` sigue siendo global documentado; ninguna
      ruta con `requireTenant` escribe en `plans`; `tenantId` no aparece en body/params/query.
- [x] Sin `any`; tipos de retorno explícitos en funciones exportadas; sin floats en dinero.

## Definición de "hecho"

- Los 12 criterios de `spec.md` se cumplen y cada uno tiene su test o verificación.
- `docs/api-contract.md` documenta los campos nuevos.
- `spec.md` pasa a `**Estado:** implementado` (lo hace `/sdd-implement`).
- El script se ha corrido al menos en `--dry-run` contra una copia de la base antes del release
  (nota para `/sdd-release`; no bloquea el merge de la rama).
