# HU-BILL-01 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que
> TODO esté en verde. Rama: `feat/HU-BILL-01`, creada **desde `feat/HT-PAY-02`**. **No empieces hasta
> que HT-PAY-02 esté implementada y en verde.** Las tres (HT-PAY-02, HU-BILL-01 y HU-BILL-02) se
> liberan juntas en un solo PR a `develop`.

## Implementación

### Docs y dominio compartido

- [x] `docs/adr/0023-periodo-mensual.md`: contexto (landing con plan mensual, decisión del usuario del
      2026-11-26), decisión (4 periodos) y consecuencias (D5 enmendada; precios opcionales por
      periodo). Agregar la fila en `docs/adr/README.md` y la nota en ADR 0021 D5. (CA 2)
- [x] `docs/plans/01-pasarela.md`: D3 (precios por periodo, opcionales, `Plan.precio` USD solo para
      costeo), D5 (4 periodos), §4 HU-BILL-01 y la pregunta abierta 5 (resuelta). (CA 2)
- [x] `docs/integrations/wompi.md`, `docs/domain.md`, `docs/data-model.md` y `docs/00-deploy.md`
      (`API_PUBLIC_URL`). (CA 2)
- [x] `packages/shared/src/billing.ts`: `mensual` en `PERIODOS_COBRO` y
      `MESES_POR_PERIODO_COBRO.mensual = 1`. (CA 1)

### Backend: planes (patrón de 6 archivos sobre el feature existente)

- [x] `plan.types.ts`: `IPreciosPlan`, `PreciosPlanDTO`, `PreciosPlanResponse`; quitar `periodicidad`. (CA 3)
- [x] `plan.model.ts`: `PreciosPlanSchema` y `precios`; quitar `periodicidad`. `plan.constants.ts`:
      quitar `PERIODICIDADES_PLAN` y `PERIODICIDAD_PLAN_DEFAULT`. (CA 3)
- [x] `plan.validation.ts`: `preciosSchema` estricto (ADR 0005), `null` permitido en update para
      borrar. (CA 4)
- [x] `plan.service.ts`: create y update con `precios`; `mapPlanToResponse` con `precios` y `pagable`.
      (CA 5)
- [x] `plan.controller.ts` / `plan.routes.ts`: sin cambios de firma; verificar.
- [x] `seed/seed-plans.ts` y `seed/migrate-plan-fields.ts`: sin `periodicidad`. (CA 3)
- [x] `grep -rn periodicidad apps/backend/src`: ningún uso de runtime. (CA 3)
- [x] `config/env.ts`: `API_PUBLIC_URL` (url, opcional). (CA 8)
- [x] `scripts/migrate-precios-plan.ts` y el script `migrate:precios-plan` en `package.json`. (CA 6)

### Backend: panel de la integración

- [x] `billing-admin.types.ts` (CA 8)
- [x] `billing-admin.validation.ts`: esquemas `{}` estrictos.
- [x] `billing-admin.service.ts`: `enmascarar`, `obtenerEstadoIntegracion` y `probarConexion`. (CA 8–10)
- [x] `billing-admin.controller.ts`: delgado, sin try/catch.
- [x] `billing-admin.routes.ts`: `authenticateJWT, authorize(['superadmin'])`. (CA 11)
- [x] **Montaje en `app.ts`**: `app.use('/api/admin/billing', billingAdminRoutes)` junto a las demás
      rutas de superadmin. (CA 11, 15)

### Frontend (regla 7)

- [x] **Antes de escribir componentes**: invocar `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design`, y aplicar sus criterios. Usar shadcn (`card`, `badge`,
      `button`, `input`, `label`, `tooltip`, `skeleton`, `alert`). (CA 12, 13)
- [x] `features/admin-plans/types/*`: quitar `PERIODICIDADES_PLAN`; agregar `precios` y `pagable`, con
      `PERIODOS_COBRO` desde `@sofiapp/shared`. (CA 12)
- [x] `pricing.ts`: `ahorroVsMensual` sin aritmética de `number` sobre importes. (CA 12)
- [x] `PlanForm.tsx`: 4 precios COP opcionales; `precio` USD rotulado como referencia de costeo. (CA 12)
- [x] `PlanCards.tsx` / `PlanTable.tsx`: periodos con precio, ahorro y "No pagable". (CA 12)
- [x] `api/admin-billing.ts`, `features/admin-billing/*` (página, tarjeta de estado, lista de llaves,
      URL con copiar, botón de prueba con estados). (CA 13)
- [x] `routes/AdminRoutes.tsx`: ruta `billing` (lazy). `nav-config.ts`: ítem "Integración de pagos"
      en el grupo Superadmin. (CA 13)
- [x] Light y dark con los tokens semánticos (`project-inf-03-design-tokens`). (CA 13)

## Tests

- [x] `packages/shared` y HT-PAY-04: un `payment` y una `subscription` con `periodo: 'mensual'` se
      guardan; la suite de billing sigue en verde. (CA 1)
- [x] `plan.routes.test.ts` / `plan.service.test.ts`:
  - [x] crear y actualizar con `precios`, borrar un precio con `null`;
  - [x] `400` con negativo, `"abc"`, número JSON o clave desconocida; (CA 4)
  - [x] `pagable` false sin precios y false si el plan está inactivo; (CA 5)
  - [x] la respuesta trae los 4 periodos, con string o `null`. (CA 5)
- [x] Tests de costeo y de asignación de HU-SAAS-02 (`plan-costing.integration.test.ts`, tenant
      `assignPlanToTenant`) en verde sin `periodicidad`. (CA 7)
- [x] `migrate-precios-plan.test.ts`: migra, es idempotente (la segunda corrida da 0), `dryRun` no
      escribe y un plan sin fotografía va a `sinPrecio`. (CA 6)
- [x] `billing-admin.service.test.ts`:
  - [x] la máscara de cada tipo de llave y de una ausente;
  - [x] `formatoValido` con prefijos de sandbox en production → `false`;
  - [x] sonda ok con el stub; 401, timeout y 5xx simulados → el mensaje fijo de cada caso. (CA 8, 10)
- [x] `billing-admin.routes.test.ts`:
  - [x] sin token → 401; `admin` con `tenantId` → 403; (CA 11, 15)
  - [x] con llaves conocidas en el entorno, el JSON **no contiene** ninguna completa. (CA 9)
- [x] Frontend: `PlanTable.test.tsx` ajustado a `precios`; un test de `ahorroVsMensual`; un test de
      `AdminBillingPage` con estado ok y con error de sonda. (CA 12, 13)

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` sin errores.
- [x] `pnpm --filter @sofiapp/api test` en verde (264 archivos).
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test` en verde.
- [ ] `migrate:precios-plan -- --dry-run` en local, con la salida revisada.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: rutas solo de superadmin; `plans` es global; no se
      toca ninguna colección scoped.
- [x] `git status`: ninguna captura ni `.env` en el cambio.
- [x] `spec.md` → `**Estado:** implementado`.

### Verificación manual del usuario (no la ejecuta Claude)

- [ ] `/admin/billing` en light y dark: el estado de las llaves del sandbox y "Probar conexión" en verde.
- [ ] Copiar la URL de eventos y registrarla en el panel de Wompi (sandbox).
- [ ] Fijar los precios por periodo de los planes reales; revisar el ahorro mostrado.

## Definición de "hecho"

El dominio de cobro acepta los 4 periodos y la documentación lo refleja (ADR 0023). Cada plan tiene
precios en COP por periodo, que son el monto a cobrar, y se sabe si es pagable. La asignación manual y
el costeo siguen funcionando. El superadmin ve, sin exponer ningún secreto, si la integración con Wompi
está bien configurada y si responde.
