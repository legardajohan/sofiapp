# HU-BILL-03 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que
> TODO esté en verde. Rama: `feat/HU-BILL-03`, desde `develop` (con HT-PAY-04/01/05/02 y
> HU-BILL-01/02 ya fusionados). Le siguen HT-PAY-03 y HU-BILL-07, que parten de esta rama.
> Código nuevo en inglés (regla 8); campos legados en el borde.
>
> **Decidido por Johan (opción a):** `PATCH /api/admin/tenants/:id` pierde `planId` y pasa a
> `.strict()`; el alta (`POST`) no cambia.

## Implementación

### Backend — billing (types → model → dominio → enganche)

- [ ] **types** (`billing.types.ts`): `ISubscription.activatedBy`/`activatedAt`;
      `IValiditySnapshot`, `IValidity`, `ActivationOutcome`, `IActivationResult`,
      `ActivationOptions`, `IAdminSubscriptionResponse`; `pendingReactivation` en
      `ITenantSubscriptionResponse` e `IAttemptStatus`. (CA 2, 8, 12–14)
- [ ] **model** (`subscription.model.ts`): `activatedBy` (`ObjectId`, ref `User`, default `null`),
      `activatedAt` (`Date`, default `null`). Sin índices nuevos. (CA 12, 13)
- [ ] **mappers** (`billing.mappers.ts`): `toAdminSubscriptionResponse`; `aSubscriptionResponse`
      sigue sin `activatedBy`; `SUSCRIPCION_SIN_PLAN` sin cambios; `toAttemptStatus` recibe
      `pendingReactivation`. (CA 13, 14)
- [ ] **pura** `subscription.validity.ts`: `addCalendarMonthsUtc` y `computeValidity` (plan §2.2).
      (CA 1, 6, 7)
- [ ] **payment.service.ts**: `transicionarPago(..., options?: { session?: ClientSession })`
      propagando la sesión a la escritura condicional y a la relectura. Callers existentes sin
      cambios. (CA 4, 5)

### Backend — tenant (reutiliza HU-SAAS-02)

- [ ] **types** (`tenant.types.ts`): `AssignPlanDTO { planId; period }`, `IAssignPlanResponse`
      (`ITenantResponse & { subscription: IAdminSubscriptionResponse }`), `IPlanAssignment`.
      (CA 11, 13)
- [ ] **validation** (`tenant.validation.ts`): `assignPlanSchema.body = { planId, period:
      z.enum(PERIODOS_COBRO) }.strict()`. (CA 11)
- [ ] `updateTenantSchema.body`: quitar `planId` y marcar `.strict()`; `UpdateTenantDTO` sin
      `planId`. Revisar que ningún test ni caller dependa de él. `createTenantSchema` sin cambios.
      (CA 17)
- [ ] **service** (`tenant.service.ts`): `buildPlanAssignment`, `writePlanAssignment`,
      `promoteTrialTenant`, `getTenantStatus` y (si hace falta) `getTenantById`;
      `assignPlanToTenant` reescrito sobre las dos primeras o eliminado si ya no tiene callers
      (plan §2.5). (CA 8, 9, 13)

### Backend — dominio de activación

- [ ] **service** (`subscription.service.ts`): `writeSubscriptionActivation` (CAS + upsert + 3
      reintentos, plan §2.4), `activateSubscriptionFromPayment` (plan §2.3, dentro de la sesión
      recibida) y `activateSubscriptionManually` (transacción propia). Logs solo con ids. Todo por
      `findOneScoped` / `findByIdScoped` / `findOneAndUpdateScoped`. (CA 2, 3, 6–9, 12, 13, 18)
- [ ] **enganche** (`payment.aplicacion.ts`): rama `tx.estado === 'APROBADO'` en
      `session.withTransaction` (transición + activación), asignación construida fuera de la
      transacción; resto de destinos sin cambios. Sustituir el comentario `// HU-BILL-03` por el
      marcador `// HU-BILL-07: create the pending_issue invoice here …` dentro de la sesión.
      (CA 2, 4, 5, 10)
- [ ] **billing-subscription.service.ts**: `getTenantSubscription` añade `pendingReactivation`
      (`getTenantStatus` con el `tenantId` del token). (CA 8, 14)
- [ ] **billing-attempt.service.ts**: `getAttemptStatus` añade `pendingReactivation`. (CA 8)

### Backend — controller + rutas

- [ ] **controller** (`tenant.controller.ts`): `assignPlanToTenantController` delgado →
      `activateSubscriptionManually(id, planId, period, req.user!.sub)` + tenant →
      `{ ...tenant, subscription }`. Sin `try/catch`. (CA 12, 13)
- [ ] **routes**: sin cambios de cadena (`authenticateJWT → authorize(['superadmin']) → validate →
      asyncHandler`). Comprobar que `app.ts` no cambia. (CA 11)

### Frontend (regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` ANTES de escribir componentes)

- [ ] `api/admin-tenants.ts`: `assignTenantPlan(id, { planId, period })` → `IAssignPlanResponse`.
      Tipos en `features/admin-tenants/types`. (CA 15)
- [ ] `AssignPlanForm.tsx` (nuevo): `Select` shadcn + `PeriodToggle` (cuatro periodos, sin valor
      inicial) + `Button` con estado pending + texto de ayuda + resultado «Vigente del … al …» +
      toast; errores del backend en pantalla. (CA 15)
- [ ] `TenantUsagePanel.tsx`: quitar el `<select>` auto-submit y montar `AssignPlanForm`; pasar a
      tokens semánticos lo que se toque (`amber-*` → `warning`). (CA 15)
- [ ] `TenantForm.tsx`: quitar el selector de plan en modo edición (y el texto «También puedes
      cambiar el plan desde el panel de consumo»); `UpdateTenantPayload` sin `planId`; el alta
      conserva el selector. (CA 17)
- [ ] `features/billing/types`: `ISubscription.origen`, `ISubscription.pendingReactivation`,
      `IAttemptStatus.pendingReactivation`. (CA 16)
- [ ] `PendingReactivationNotice.tsx` (nuevo, `Alert` shadcn) con el texto exacto de D5; montarlo en
      `SubscriptionSummaryCard` y en `BillingReturnPage`. (CA 16)
- [ ] `BillingReturnPage.tsx`: copy de `APROBADO` («Tu plan ya está activo.» / «Pago recibido» +
      nota). (CA 16)
- [ ] Revisar light y dark de todo lo tocado (sin verificación con Playwright: la hace Johan).

### Docs

- [ ] `docs/data-model.md` § `subscriptions`: `activatedBy`, `activatedAt`, `periodo` con
      `mensual`, quitar "las escrituras llegan con HU-BILL-03". También `payments.periodo` con
      `mensual` si sigue sin él.
- [ ] `docs/domain.md` · Vigencia: 1/3/6/12 meses de calendario en UTC; al pagar o activar a mano
      antes de vencer se suma desde `vigenciaHasta`; un pago no levanta `suspendido` (D5).
- [ ] `docs/api-contract.md`: `PATCH /tenants/:id/plan` con `period` y la respuesta con
      `subscription`; `pendingReactivation` en `/billing/subscription` y `/billing/attempts/:reference`
      (si el documento lista esos endpoints).

## Tests

### Backend

- [ ] `subscription.validity.test.ts`: sin suscripción → desde ahora; `activa` vigente → desde
      `vigenciaHasta` conservando `vigenciaDesde`; `activa` con vigencia pasada y `vencida` → desde
      ahora; los cuatro periodos (1/3/6/12); `2027-01-31 + 1` = `2027-02-28`; `2028-01-31 + 1` =
      `2028-02-29`; `2028-02-29 + 12` = `2029-02-28`; hora UTC conservada. (CA 1)
- [ ] `subscription.service.test.ts`:
  - [ ] pago aprobado sin documento previo → upsert `activa`, `origen: 'pago'`, `ultimoPagoId`,
        `planVersion`/`periodo` del pago aunque el plan haya cambiado de versión. (CA 2, 9)
  - [ ] misma llamada dos veces → `already_applied`, un solo periodo. (CA 3)
  - [ ] pago antes de vencer → suma desde `vigenciaHasta`; pago sobre `vencida` → desde hoy. (CA 6, 7)
  - [ ] tenant `prueba` → `activo`; `activo` → `activo`; `suspendido` → `suspendido` con la
        suscripción `activa`. (CA 8)
  - [ ] pago de un plan ya inactivo → activa igual. (CA 9)
  - [ ] manual con periodo sin precio → `activa`, `origen: 'manual'`, `activatedBy`, `ultimoPagoId`
        intacto; manual sobre vigente → suma; manual con plan inactivo → 409. (CA 9, 12)
  - [ ] CAS: escritura concurrente entre lectura y escritura → reintento y resultado coherente. (CA 4)
- [ ] `payment.aplicacion.test.ts`:
  - [ ] `APROBADO` aplicado → suscripción activa; resultado `aplicado`. (CA 2)
  - [ ] el mismo evento aplicado dos veces → un solo periodo. (CA 3)
  - [ ] webhook + polling simultáneos (`Promise.all` de dos `aplicarTransaccionProveedor`) → un
        solo periodo, pago `APROBADO`. (CA 4)
  - [ ] fallo simulado en la activación (mock de `promoteTrialTenant` o de la escritura) → el pago
        sigue `PENDIENTE`, la suscripción sin cambios, el error sube; reintento → activa. (CA 5)
  - [ ] `RECHAZADO`/`ERROR`/`EXPIRADO`/`PENDIENTE`/`sin_cambio`/`ANULADO` sobre `APROBADO` → sin
        tocar suscripción ni tenant. (CA 10)
- [ ] `tenant.routes.test.ts`: sin `period` → 400; periodo inválido → 400; clave extra → 400; sin
      token → 401; rol `admin` → 403; empresa inexistente → 404; periodo sin precio → 200 con
      `subscription` (`origen: 'manual'`, `activatedBy` = `sub`); `prueba` → `activo`. (CA 11–13)
- [ ] `billing.routes.test.ts`: `/subscription` y `/attempts/:reference` con tenant suspendido y
      pago aprobado → `pendingReactivation: true`; activo → `false`; `/subscription` sin
      `activatedBy`. (CA 8, 14)
- [ ] **Aislamiento** (`billing.isolation.test.ts`): aprobar el pago de A no crea ni toca la
      suscripción ni el tenant de B; `activateSubscriptionFromPayment(A, paymentIdDeB)` → 404 sin
      escrituras; activación manual de A no toca B; `/billing/subscription` de B no ve la
      `pendingReactivation` de A. (CA 18)
- [ ] `tenant.routes.test.ts` · una sola vía: `PATCH /api/admin/tenants/:id` con `{ planId }` → 400
      y `Tenant.planId` sin cambios; con una clave desconocida → 400; sin `planId` (nombre, contacto,
      notas de voz) → 200 como antes; `POST /api/admin/tenants` con `planId` → 201 como hoy.
      Ajustar los tests existentes que enviaban `planId` al PATCH. (CA 17)
- [ ] Tests existentes de HU-SAAS-02 (`tenant.service.test.ts`) y HT-PAY-02/HU-BILL-02 en verde con
      la nueva firma (`assignPlanToTenant`, `transicionarPago`). (CA 9, 19)

### Frontend

- [ ] `AdminTenantsPage.test.tsx`: el botón "Activar plan" está deshabilitado sin plan o sin
      periodo; los cuatro periodos aparecen; al confirmar llama a `assignTenantPlan(id, { planId,
      period })` y muestra «Vigente del … al …»; cambiar el selector ya no dispara la mutación.
      (CA 15)
- [ ] `AdminTenantsPage.test.tsx` · edición: el formulario de editar empresa no muestra el selector
      de plan y `updateAdminTenant` se llama sin `planId`; el de alta sí lo muestra. (CA 17)
- [ ] `billing.test.tsx`: la nota aparece con `pendingReactivation` en billing y en retorno, con el
      texto exacto; no aparece si es `false`; `APROBADO` sin nota dice que el plan ya está activo.
      (CA 16)

## Verificación final

- [ ] `pnpm --filter @sofiapp/api typecheck` en verde. (CA 19)
- [ ] `pnpm --filter @sofiapp/api test` en verde, incluido el aislamiento. (CA 18, 19)
- [ ] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde. (CA 19)
- [ ] Checklist de PR de `docs/multi-tenancy.md` §9: `subscriptions`/`payments` solo por `*Scoped`;
      `tenantId` del token en `/billing/*`; ruta superadmin sin `requireTenant` (ya existente);
      `Tenant` por `_id` con el patrón documentado; ninguna excepción nueva.
- [ ] `git status` sin capturas `*.png`/`*.jpg` sueltas.

## Definición de "hecho"

- Un pago aprobado (webhook o polling) deja la suscripción `activa` con la vigencia correcta, una
  sola vez, en la misma transacción que la transición del pago.
- El superadmin activa a mano con plan + periodo obligatorios (cualquiera de los cuatro) y ve la
  vigencia resultante.
- Un tenant `suspendido` que paga sigue `suspendido` y su admin ve la nota de contacto.
- Queda el marcador de HU-BILL-07 dentro de la sesión; HT-PAY-03 no necesita código de activación.
- Todos los criterios de `spec.md` en verde; `spec.md` pasa a `**Estado:** implementado` al cerrar
  `/sdd-implement`.
