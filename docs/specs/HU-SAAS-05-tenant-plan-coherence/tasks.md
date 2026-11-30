# HU-SAAS-05 — Tasks

> Checklist ejecutable de `plan.md`. Rama `feat/HU-SAAS-05` (apilada sobre `feat/DSN-05`). Código,
> comentarios y nombres de tests en inglés; mensajes de `AppError`, textos de UI y docs en español.

## Implementación — backend

### 1. Tipos — CA 2, 7, 10, 11
- [x] `billing.types.ts`: `ISubscription.planChangedBy`/`planChangedAt`;
      `IAdminSubscriptionResponse` += `planChangedBy`/`planChangedAt`; `IManualActivationInput`.
      `ISubscriptionResponse` sin cambios.
- [x] `tenant.types.ts`: `PlanSelectionDTO`; `CreateTenantDTO.plan?` (fuera `planId`);
      `ICreateTenantResponse`; `ChangePlanDTO`; `IChangePlanResponse`.

### 2. Modelo — CA 7
- [x] `subscription.model.ts`: `planChangedBy` (`ObjectId`, ref `User`, `default: null`) y
      `planChangedAt` (`Date`, `default: null`). Sin índices nuevos.

### 3. Mappers — CA 10, 11
- [x] `billing.mappers.ts`: `toAdminSubscriptionResponse` añade `planChangedBy`/`planChangedAt`
      (`undefined` → `null`); `ADMIN_SUBSCRIPTION_NONE`. `aSubscriptionResponse` sin cambios.

### 4. Validación — CA 1, 8
- [x] `tenant.validation.ts`: `planSelectionSchema` (`.strict()`); `createTenantSchema.body` con
      `plan` opcional, sin `planId`, `.strict()`; `changePlanSchema` (`params.id`, body `{ planId }`
      `.strict()`).

### 5. Servicios — CA 2–10
- [x] `subscription.service.ts`: extraer `applyManualActivation(tenantId, input, session)` del callback
      actual; reescribir `activateSubscriptionManually` sobre ella sin cambiar su contrato (CA 6).
- [x] `subscription.service.ts`: `changeSubscriptionPlan(tenantId, planId, actorId)` (404 → 409 plan →
      transacción con CAS de 3 intentos → 409 sin suscripción / mismo plan / cambio concurrente →
      `writePlanAssignment` → log de ids).
- [x] `subscription.service.ts`: `getAdminSubscription(tenantId)` (404, lectura perezosa, sin escribir).
- [x] `tenant-create.service.ts` (nuevo): mover `createTenant` con la firma `(dto, actorId)`;
      `buildPlanAssignment` antes de la transacción; dentro: `Tenant.create` sin `planId` →
      `applyManualActivation` (si hay `plan`) → cuotas + usuario inicial; siembras fuera; respuesta
      `getTenantById` + `subscription | null`.
- [x] `tenant.service.ts`: retirar `createTenant` y los imports que solo usaba él (sin re-export).

### 6. Controller — CA 2, 7, 10
- [x] `tenant.controller.ts`: `createTenantController` pasa `req.user!.sub` e importa de
      `tenant-create.service.ts`; `changeTenantPlanController`; `getTenantSubscriptionController`.
      Sin `try/catch` ni Mongoose.

### 7. Rutas — CA 12
- [x] `tenant.routes.ts`: `PATCH /:id/plan/change` y `GET /:id/subscription` con
      `authenticateJWT → authorize(['superadmin']) → validate → asyncHandler` (sin `requireTenant`).

> Sin montaje nuevo en `app.ts`: el router ya está en `/api/admin/tenants`.

### 8. Docs — CA 1, 7, 10
- [x] `docs/api-contract.md`: fila de `POST /api/admin/tenants` (body con `plan`, `.strict()`,
      respuesta con `subscription`, 409 de plan); filas nuevas `PATCH /:id/plan/change` y
      `GET /:id/subscription`.
- [x] Revisar que `docs/data-model.md` (`planChangedBy/At`) y `docs/domain.md` («Cambiar plan»)
      coinciden con lo implementado (ya escritos por el ADR 0024).

## Implementación — frontend (regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` antes de escribir)

### 9. Tipos y API — CA 14, 15, 16
- [x] `admin-tenants/types/api.ts`: `CreateTenantPayload.plan?` (fuera `planId`),
      `ICreateTenantResponse`, `ChangePlanPayload`, `IChangePlanResponse`.
- [x] `admin-tenants/types/domain.ts`: `IAdminSubscription` += `planVersion`, `planChangedBy`,
      `planChangedAt`.
- [x] `src/api/admin-tenants.ts`: `createAdminTenant` tipada; `getTenantSubscription`;
      `changeTenantPlan` (rutas sin `/api`).
- [x] `admin-tenants/hooks/useTenantSubscription.ts`.

### 10. Componentes compartidos — CA 13
- [x] `components/billing/PlanPeriodPicker.tsx` (RadioGroup + `PlanCard` `selectable` con periodo
      controlado por card, «Sin plan» opcional, `disabledReasons`, plan sin precios deshabilitado con
      motivo, padding para el halo).
- [x] `components/billing/plan-card.restrict.ts`: `restrictToPeriod`.
- [x] `components/billing/index.ts`: exportar lo nuevo.

### 11. Pantallas del superadmin — CA 14, 15, 16, 17
- [x] `SubscriptionSummary.tsx` (plan · periodo · vigencia + `Badge` de estado).
- [x] `TenantForm.tsx`: `plans: IPlan[]`; `PlanPeriodPicker` con «Sin plan» preseleccionado; payload
      `plan`; fuera `<select>` nativo e `Input` de ObjectId.
- [x] `AssignPlanForm.tsx`: «Activar o renovar» con `PlanPeriodPicker`, `defaultPeriods` del plan
      actual, botón «Activar plan»/«Renovar plan», vigencia resultante; fuera `Select` y `PeriodToggle`.
- [x] `ChangePlanDialog.tsx`: dos pasos (elegir con `restrictToPeriod` y plan actual deshabilitado →
      confirmar); deshabilitado con «Primero activa un plan» sin suscripción.
- [x] `TenantUsagePanel.tsx`: `IPlan[]`, `useTenantSubscription`, sección «Plan» + `AssignPlanForm` +
      consumo.
- [x] `AdminTenantsPage.tsx`: `IPlan[]` activos; `DialogContent` `sm:max-w-3xl`; toasts del alta con
      vigencia; mensaje del backend en el error.
- [x] Revisar light y dark y que la card destacada no se recorte dentro del `Dialog`.

## Tests

### Backend
- [x] `tenant.routes.test.ts` — alta (CA 1–4, 12):
  - [x] `plan: { planId }` sin `period` → 400; `period: 'bienal'` → 400; `plan: { period }` → 400;
        `planId` en la raíz → 400; en todos, ningún tenant creado.
  - [x] con `plan` válido → 201, `subscription.estado === 'activa'`, `origen: 'manual'`,
        `activatedBy` = `sub`, `vigenciaHasta` = `now + N meses`; tenant `activo` con `planId`.
  - [x] sin `plan` → 201, `subscription: null`, tenant `prueba`, `Subscription.countDocuments` = 0.
  - [x] plan inactivo → 409 «Plan no disponible.», sin tenant ni suscripción.
  - [x] token `admin` → 403; sin token → 401.
- [x] `tenant.service.test.ts` (CA 4, 5): importar `createTenant` de `tenant-create.service.ts` y pasar
      `actorId`; el test de cuota `usuarios: 0` usa `plan: { planId, period: 'mensual' }` → 429 y no
      quedan tenant, usuario **ni suscripción**; email duplicado con plan → rollback de los tres.
- [x] `tenant.delete.test.ts`: solo actualizar el import y el `actorId`.
- [x] `subscription.service.test.ts` (CA 6–9):
  - [x] `activateSubscriptionManually` mantiene sus casos de HU-BILL-03 en verde.
  - [x] `changeSubscriptionPlan` sobre `activa`: cambian `planId`, `planVersion`, `planChangedBy`,
        `planChangedAt`; `periodo`, `vigenciaDesde`, `vigenciaHasta`, `estado`, `origen`,
        `ultimoPagoId`, `activatedBy`, `activatedAt` idénticos; tenant con `planId` nuevo y mismo
        `estado`; ningún `Payment` ni factura creados.
  - [x] sobre `vencida`: cambia el plan y sigue `vencida` con la misma vigencia.
  - [x] sin documento → 409 y sigue sin documento; mismo plan → 409; plan inactivo → 409; tenant
        inexistente → 404; en todos, nada escrito.
  - [x] concurrencia: la suscripción cambia entre lectura y escritura (stub del primer CAS) → reintenta;
        si cambia siempre → 409 sin escritura parcial.
  - [x] `getAdminSubscription`: con documento trae la auditoría; sin documento `sin_plan` y no escribe.
- [x] `tenant.routes.test.ts` — change y lectura (CA 7, 8, 10, 12): 200 con la respuesta completa;
      body con `period` extra → 400; `planId` inválido → 400; 401/403; `GET /:id/subscription` 200,
      404, 401/403.
- [x] `billing.routes.test.ts` (CA 11): tras un cambio de plan, `GET /api/billing/subscription` no
      trae `planChangedBy` ni `activatedBy`.
- [x] `billing.isolation.test.ts` (CA 18): **aislamiento** — cambiar el plan de A deja intactos la
      suscripción y el tenant de B; crear una empresa con plan no crea ni modifica la suscripción de
      otra; `GET /:id/subscription` de A no devuelve datos de B.

### Frontend
- [x] `PlanPeriodPicker.test.tsx` (CA 13): elegir card → `{ planId, period }` de esa card; cambiar el
      periodo de la elegida → emite el nuevo; cambiar el de otra → no emite; «Sin plan» → `null`;
      plan sin precios → radio deshabilitado con su motivo; `disabledReasons` gana.
- [x] `TenantForm.test.tsx` (CA 14): no hay `<select>`/`combobox` nativo de plan; «Sin plan»
      preseleccionado y el payload no lleva `plan` ni `planId`; con un plan y periodo → `plan` con el
      periodo de la card.
- [x] `ChangePlanDialog.test.tsx` (CA 16): muestra vigencia actual y «La vigencia no cambia»; sin
      `Select` de periodo en las cards; plan actual deshabilitado; nada se envía antes de «Confirmar
      cambio»; envía `{ planId }`; sin suscripción el disparador está deshabilitado con «Primero activa
      un plan»; error del backend visible.
- [x] `AdminTenantsPage.test.tsx` (CA 14, 15): actualizar el flujo de activación (cards en lugar de
      `Select` + `PeriodToggle`, botón «Activar plan»/«Renovar plan», «Vigente del … al …»); alta con
      plan muestra el toast con la vigencia; error del backend con su mensaje.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` en verde. (CA 19)
- [x] `pnpm --filter @sofiapp/api test` en verde. (CA 19)
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde. (CA 19)
- [x] `pnpm --filter @sofiapp/web test` en verde. (CA 19)
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: `subscriptions` solo por `*Scoped`; `tenantId` de
      las rutas superadmin = `:id` (excepción ya documentada), nunca de body/query; ninguna ruta con
      `requireTenant` cambia.
- [x] Sin `any`; tipos de retorno explícitos en funciones exportadas; sin ciclo de imports
      `tenant.service ↔ subscription.service`.
- [x] Sin colores arbitrarios (`rg "bg-\[#|text-\[#|border-\[#" apps/frontend/src/features/admin-tenants apps/frontend/src/components/billing` vacío).

## Definición de "hecho"

- Los 19 criterios de `spec.md` se cumplen y cada uno tiene su test o verificación.
- `docs/api-contract.md` documenta el alta con `plan`, «Cambiar plan» y la lectura de la suscripción.
- Johan revisó en el navegador (light y dark) el alta, «Activar o renovar» y «Cambiar plan».
- `spec.md` pasa a `**Estado:** implementado` (lo hace `/sdd-implement`).
