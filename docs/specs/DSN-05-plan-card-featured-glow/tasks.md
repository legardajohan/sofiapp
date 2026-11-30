# DSN-05 — Tasks

> Checklist ejecutable de `plan.md`. Rama `feat/DSN-05` (apilada sobre `feat/HU-SAAS-04`). Código,
> comentarios y nombres de tests en inglés; textos de UI y docs en español. Solo `apps/frontend`.

## 0. Antes de escribir componentes — CA 15
- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` (regla 7) y
      anotar en el PR las decisiones que salgan (jerarquía nombre/precio, timing del cambio de precio,
      estados selected/disabled/focus).
- [x] Confirmar que HU-SAAS-04 está en la rama base (`GET /api/admin/plans` con `tier`, `featured`,
      `savingsPct`).

## Implementación

### 1. Espejo de tipos — CA 13, 14
- [x] `features/admin-plans/types/domain.ts`: `PlanSavings`; `IPlan.tier`, `IPlan.featured`,
      `IPlan.savingsPct`.
- [x] `features/admin-plans/types/api.ts`: `CreatePlanPayload.tier` (obligatorio) y `featured?`;
      `UpdatePlanPayload.tier?` y `featured?`.
- [x] `features/billing/types/index.ts`: `ICatalogPrice.savingsPct`; `ICatalogPlan.tier`, `ICatalogPlan.featured`.

### 2. Precio y adaptadores — CA 1, 5, 14
- [x] `admin-plans/pricing.ts`: añadir `monthlyEquivalentCop(total, period)` (centavos `BigInt`,
      `ROUND_HALF_UP` a 2 decimales); retirar `ahorroVsMensual`.
- [x] `components/billing/plan-card.types.ts`: `PlanCardPrice`, `PlanCardCapabilities`, `PlanCardData`,
      `PlanCardDisplayProps`, `PlanCardSelectableProps`, `PlanCardProps`.
- [x] `features/admin-plans/lib/to-plan-card.ts`: `adminPlanToCardData`.
- [x] `features/billing/lib/to-plan-card.ts`: `catalogPlanToCardData`.

### 3. Efecto destacado — CA 9, 10, 11
- [x] `src/index.css`: borrar `.plan-card-glow*`, `.plan-card--anual*`, `@keyframes plan-border-pan`,
      `plan-glow-pulse`, `plan-anual-aura`, su bloque `prefers-reduced-motion` y `--plan-anual-1..4` en
      `:root` y `.dark`.
- [x] `src/index.css`: `@property --featured-glow-angle` y `@keyframes featured-glow-spin` a nivel
      superior; `.featured-glow`, `::before`/`::after` y `prefers-reduced-motion` en `@layer components`,
      con los valores de la referencia.
- [x] `components/billing/FeaturedGlow.tsx`: contenedor estable, `featured-glow` + `data-featured` +
      `Badge` «Recomendado» cuando `active`.

### 4. Card — CA 1–8
- [x] `components/billing/plan-card.periods.ts`: `availablePeriods`, `resolveInitialPeriod`, `PERIOD_TEXT`.
- [x] `components/billing/PlanCapabilities.tsx`: lista con los 6 íconos, omite `undefined`.
- [x] `components/billing/PlanCard.tsx`:
  - [x] nombre + precio + `perUnit` en la misma línea; descripción; línea de periodo/IVA/equivalente;
        `Badge` de ahorro;
  - [x] `Select` con solo periodos con precio (≥ 2), texto fijo (1), «Sin precios de cobro» (0);
  - [x] periodo controlado/no controlado y vuelta al inicial si el periodo pierde precio;
  - [x] `display` → `article` con `aria-labelledby`;
  - [x] `selectable` → `RadioGroupItem` (nombre por `aria-labelledby`, `aria-describedby` a precio y
        motivo), clic en la superficie con filtro `contains` + `data-plan-card-period`, `disabled` con
        motivo visible, estilos `selected`/`disabled`/foco;
  - [x] envuelve en `FeaturedGlow active={plan.featured}`; ranuras `badges` y `footer`;
  - [x] transiciones cortas con `motion-reduce`; solo tokens semánticos.
- [x] `components/billing/index.ts`: barrel.

### 5. Página de planes del superadmin — CA 12, 13
- [x] `PlanCards.tsx`: reescribir sobre `PlanCard` `display` con badges (estado, «No pagable», nivel) y
      footer (referencia USD, Editar/Eliminar con `AlertDialog`); quitar `glowClass`, `PLAN_ICONS`,
      `features()`.
- [x] `PlanTable.tsx`: ahorro desde `plan.savingsPct`.
- [x] `PlanForm.tsx`: «Nivel» (`Input` entero ≥ 1, obligatorio) y «Plan destacado» (`Switch`) con
      ayuda y `currentFeaturedName`; `tier` y `featured` en el payload de crear y editar.
- [x] `AdminPlansPage.tsx`: `currentFeaturedName` y mensaje del backend en el error de guardado.

## Tests

- [x] `pricing.test.ts`: quitar los casos de `ahorroVsMensual`; vectores de `monthlyEquivalentCop`
      (`321300`/trimestral → `107100.00`, `100000` → `33333.33`, `200000` → `66666.67`,
      `1142400`/anual → `95200.00`, `'abc'` → `null`).
- [x] `admin-plans/lib/to-plan-card.test.ts`: periodos sin precio fuera de `prices`; `savingsPct`
      copiado tal cual; mensual sin equivalente; `profiles` = conteo y `undefined` si vacío; `admins`
      `undefined` en plan legado.
- [x] `billing/lib/to-plan-card.test.ts`: mapeo de `prices` y de las 4 capacidades; sin `admins`/`profiles`.
- [x] `components/billing/PlanCard.test.tsx`:
  - [x] cambiar el periodo actualiza precio, equivalente y «Ahorras N %» (CA 1);
  - [x] `savingsPct: null` → sin texto de ahorro; mensual sin «equivale a» (CA 1);
  - [x] el `Select` no ofrece un periodo sin precio; 1 periodo → sin `combobox`; 0 → «Sin precios de
        cobro» (CA 2);
  - [x] periodo inicial y `defaultPeriod` sin precio ignorado (CA 3);
  - [x] dos cards: cambiar el periodo de una no cambia la otra ni llama a `onSelect` (CA 4);
  - [x] capacidades presentes/ausentes (CA 5);
  - [x] `selectable` dentro de `RadioGroup`: `getByRole('radio', { name: 'Pro' })`, `aria-checked`, clic en
        la card y Espacio llaman a `onSelect`; elegir una opción del `Select` no (CA 6);
  - [x] `disabled`: radio deshabilitado, sin `onSelect`, motivo visible y en `aria-describedby`, `Select`
        usable (CA 7);
  - [x] `display`: sin `radio`, `article` con nombre (CA 8);
  - [x] `featured: true` → `data-featured="true"` y «Recomendado»; `false` → nada (CA 9).
- [x] `PlanCards.test.tsx`: el plan `featured` brilla; un plan no destacado con precio anual **no**
      brilla (regresión del brillo por periodo); acciones Editar/Eliminar presentes (CA 9, 12).
- [x] `PlanForm.test.tsx`: el payload de crear y de editar lleva `tier` numérico y `featured`; sin
      nivel no se envía (`required`); el aviso nombra al destacado actual (CA 13).

## Verificación final
- [x] `pnpm --filter @sofiapp/web test` en verde.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde (CA 16).
- [x] `rg "plan-card-glow|plan-card--anual|plan-anual|plan-border-pan|plan-glow-pulse|glowClass|ahorroVsMensual" apps/frontend/src`
      sin resultados (CA 11, 14).
- [x] `rg "bg-\[#|text-\[#|border-\[#" apps/frontend/src/components/billing apps/frontend/src/features/admin-plans`
      sin resultados (CA 15).
- [x] Sin cambios en `apps/backend` (CA 16).
- [x] Revisión visual la hace Johan (light, dark y `prefers-reduced-motion`); sin capturas en el repo.

## Definición de "hecho"
- Los 16 criterios de `spec.md` cumplidos y cubiertos por los tests o los comandos de arriba.
- `PlanCard`, `FeaturedGlow` y los dos adaptadores exportados y documentados para HU-SAAS-05 y HU-BILL-08.
- `spec.md` con `**Estado:** implementado` al cerrar `/sdd-implement`.
