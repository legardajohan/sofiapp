# HU-SAAS-04 — Catálogo por niveles: `tier`, `featured`, ahorro por periodo y script del catálogo nuevo (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Primera spec de código del plan `docs/plans/04-catalogo-planes-y-checkout-simple.md`
> (fila 1). Aplica el ADR 0024 (decisiones 1, 2 y 3) y precisa el ADR 0023 sin cambiarlo.

**Estado:** implementado

## Objetivo

Dar al catálogo global de planes un **orden** (`tier`) y un **plan destacado** (`featured`, uno solo)
que no dependan del nombre, y calcular **una sola vez, en el backend**, el ahorro de cada periodo
frente a pagar el mensual (`savingsPct`). Dejar listo, con un script idempotente, el catálogo nuevo
**Starter · Pro · Enterprise** (inactivo y sin precios) junto a los planes actuales, que siguen vivos.

Con esto las specs siguientes (DSN-05, HU-SAAS-05, HU-BILL-08) leen `tier`, `featured` y
`savingsPct` del API y ninguna pantalla los recalcula.

## Alcance

Incluye (solo backend):
- `Plan` gana `tier` (entero ≥ 1) y `featured` (booleano, por defecto `false`). Ver
  `docs/data-model.md` → `plans` (ya actualizado por ADR 0024).
- Validación Zod de `tier` y `featured` en `createPlanSchema` (`tier` obligatorio) y
  `updatePlanSchema` (ambos opcionales).
- **Un solo destacado:** marcar un plan como `featured` desmarca los demás en la misma transacción;
  índice único parcial sobre `{ featured: true }` como red de seguridad.
- **`savingsPct` por periodo**, derivado y no persistido, con `decimal.js` (ADR 0005) y la fórmula y
  el redondeo del ADR 0024 §3. Lo devuelven igual:
  - el catálogo del admin, `GET /api/billing/plans` (`listPayablePlans`);
  - el catálogo del superadmin, `GET /api/admin/plans` (`listPlans`) y las respuestas de
    `POST`/`PATCH /api/admin/plans*`.
- Ambos catálogos devuelven `tier` y `featured` y salen **ordenados por `tier`**.
- Script `migrate:plan-catalog` (idempotente, con `--dry-run`): renombra el «Pro» actual a
  «Pro (anterior)», asigna `tier` a los planes actuales (Básico 1, Estándar 2, Pro (anterior) 3), crea
  Starter (1), Pro (2) y Enterprise (3) **inactivos y sin precios**, y marca destacado el Pro nuevo.
- `seed-plans.ts` deja de poder crear un «Pro» que choque con el catálogo nuevo.
- Se retira `plan.constants.ts` (vacío y sin importadores).
- `docs/api-contract.md`: los dos catálogos documentan `tier`, `featured` y `savingsPct`.

Fuera de alcance:
- Frontend: `PlanCard`, el brillo, y los campos `tier`/`featured` en `PlanForm` del superadmin, junto
  con el espejo de tipos del frontend → **DSN-05**.
- Crear empresa con plan + periodo y «Cambiar plan» (`planChangedBy/At`) → **HU-SAAS-05**.
- Regla de mejora por `tier` en `createAttempt`, `tier`/`featured` en `GET /api/billing/subscription`
  y aceptaciones reducidas → **HU-BILL-08**.
- Límites y precios reales de Starter, Pro y Enterprise: los carga el superadmin en la UI y los activa
  (pregunta abierta 2 del plan, no bloquea).
- Eliminar los planes actuales (lo hace Johan a mano) y pasar las empresas al catálogo nuevo (una por
  una con «Cambiar plan», HU-SAAS-05). No hay script de mapeo de empresas.
- Migrar a inglés los campos legados de `Plan` (`nombre`, `precios`, `limites`, `activo`…): regla 8
  del `CLAUDE.md`, se leen en el borde.

## Criterios de aceptación

1. **Modelo.** `Plan` tiene `tier` (Number, entero, `min: 1`) y `featured` (Boolean, `default: false`),
   y el índice `{ featured: 1 }` único con `partialFilterExpression: { featured: true }`. `tier` no es
   `required` en el schema de Mongoose (los planes anteriores al script no lo tienen); la
   obligatoriedad para los planes nuevos la impone Zod (criterio 2).
2. **Validación.** `POST /api/admin/plans` sin `tier`, con `tier` < 1 o no entero responde 400.
   `PATCH /api/admin/plans/:id` acepta `tier` (entero ≥ 1) y `featured` (booleano) opcionales; no
   acepta `tier: null`. `featured` debe ser booleano (no se coacciona `"true"`).
3. **Un solo destacado.** Crear o editar un plan con `featured: true` deja ese plan como el único
   destacado: el que lo era queda con `featured: false`, en la misma transacción. Con
   `featured: false` solo se desmarca ese plan (el catálogo puede quedar sin destacado). Si dos
   peticiones chocan contra el índice parcial, la que pierde responde **409** con un mensaje en
   español, nunca 500.
4. **`savingsPct`.** Por cada periodo con precio, `savingsPct = ⌊(1 − precioPeriodo /
   (precioMensual × meses)) × 100⌋`, calculado con `decimal.js` sin pasar por `number` hasta el
   entero final. Es `null` en el periodo mensual, cuando el plan no tiene precio mensual y cuando el
   resultado es ≤ 0. Probado con vectores conocidos (ver `plan.md` §Vectores).
5. **Catálogo del admin.** `GET /api/billing/plans` devuelve en cada plan `tier` (`number | null`) y
   `featured`, y en cada `prices.<periodo>` el campo `savingsPct` (`number | null`), además de lo que
   ya devolvía. Sigue sin exponer `costoEstimado`, `fotografiaFinanciera`, `precio` USD ni margen.
6. **Catálogo del superadmin.** Cada `IPlanResponse` lleva `tier` (`number | null`), `featured` y
   `savingsPct` (los cuatro periodos, `number | null`), calculado con la misma función que el
   criterio 5.
7. **Orden.** Ambos catálogos salen ordenados por `tier` ascendente; los planes sin `tier` van al
   final; a igual `tier`, por `nombre`.
8. **Script.** `migrate:plan-catalog`:
   - renombra a «Pro (anterior)» el plan «Pro» que no tiene `tier` (el legado) y le da `tier: 3`;
   - da `tier` 1 a «Básico» y 2 a «Estándar» solo si no lo tienen (nunca sobrescribe un `tier`);
   - crea Starter (1), Pro (2) y Enterprise (3) con `activo: false` y sin `precios`, si no existen;
   - marca `featured` el Pro nuevo **solo si ningún plan está destacado** (no pisa la elección del
     superadmin);
   - reporta los planes que siguen sin `tier`, sin inventarles uno;
   - aborta sin escribir si existe «Pro (anterior)» y también un «Pro» sin `tier` (colisión del
     `nombre` único).
9. **Idempotencia y simulación.** Correr el script dos veces deja la base igual que una vez (la segunda
   corrida reporta cero cambios). `--dry-run` devuelve el mismo reporte que la corrida real y no
   escribe nada.
10. **Seed.** `seedPlans()` ya no crea un «Pro» legado: solo siembra cuando el catálogo está vacío, y
    siembra el catálogo nuevo (Starter, Pro destacado, Enterprise) con la misma definición que el
    script. En una base con planes no escribe nada.
11. **Catálogo global, sin tenant (aislamiento).** `Plan` sigue sin `tenantId`; un usuario de empresa
    (rol `admin`, con `tenantId` en el token) recibe 403 en `POST`, `PATCH` (incluido `featured`/`tier`)
    y `DELETE` de `/api/admin/plans*`, y el documento no cambia. `GET /api/billing/plans` es de solo
    lectura. Ningún endpoint con `requireTenant` escribe en `plans`.
12. `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) y `pnpm --filter @sofiapp/api test` en
    verde. El frontend sigue compilando sin cambios (los campos nuevos son aditivos).

## Dependencias

- **ADR 0024** (decisiones 1–3) y **ADR 0023** (precio libre por periodo; el ahorro no lo cambia).
- **ADR 0005** (dinero en `Decimal128`/`decimal.js`, nunca floats).
- **HU-SAAS-02** (catálogo `Plan` y CRUD `/api/admin/plans`).
- **HU-BILL-01** (`Plan.precios` por periodo) y **HU-BILL-02** (`listPayablePlans`, `ICatalogPlan`).
- Habilita: **DSN-05**, **HU-SAAS-05**, **HU-BILL-08**.
