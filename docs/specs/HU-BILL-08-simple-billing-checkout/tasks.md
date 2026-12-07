# HU-BILL-08 — Tasks

> Checklist ejecutable de `plan.md`. Rama `feat/HU-BILL-08` (apilada sobre `feat/HU-SAAS-05`). Código,
> comentarios y nombres de tests en inglés; mensajes de `AppError`, textos de UI y docs en español.

## Implementación — backend

### 1. Tipos — CA 1, 3, 4, 8, 9
- [x] `billing.types.ts`: `IAceptaciones` con `tokenAceptacionWompi?`/`tokenDatosPersonalesWompi?`;
      `IAcceptancesDTO` = `{ sofiTermsVersion, dataPolicyVersion }`; `ITerms` = `{ sofiapp }`;
      `ICatalogPlan.limits.admins` + `profileCount`; `ITenantSubscriptionResponse` += `plan`,
      `daysRemaining`.

### 2. Modelo — CA 3
- [x] `payment.model.ts`: los dos tokens de Wompi con `required: false`. Sin índices ni migración.

### 3. Validación — CA 2
- [x] `billing.validation.ts`: `createAttemptSchema.body.acceptances` = `{ sofiTermsVersion,
      dataPolicyVersion }` `.strict()`; body `.strict()` como hoy.

### 4. Reglas puras — CA 5–8
- [x] `billing-plan-rules.ts`: `isSubscriptionCurrent`, `computeDaysRemaining`, `isLowerTier`.

### 5. Servicios — CA 1, 4–9
- [x] `billing.mappers.ts`: `toCatalogPlan` con `limits.admins` y `profileCount`; `ICatalogablePlan`
      ampliado (`limites.administradores`, `perfilesPermitidos?`). Nunca copia la lista.
- [x] `billing-catalog.service.ts`: extraer y exportar `buildCatalogPlan`; `listPayablePlans` la usa y
      añade `perfilesPermitidos` al `select`.
- [x] `billing-terms.service.ts`: `getTerms()` síncrona sin proveedor; `validateAcceptances` solo
      versiones; borrar caché, `currentTokens`, `matchesTokens`, `resetTokenCacheForTests`.
- [x] `billing-attempt.service.ts`: `assertTierAllowed` tras plan/precio y antes del perfil fiscal
      (409 «Para bajar de plan, contáctanos»); `validateAcceptances` síncrona; `aceptaciones` sin
      tokens.
- [x] `billing-subscription.service.ts`: `plan` con `buildCatalogPlan` (sin filtrar `activo`) y
      `daysRemaining` con `computeDaysRemaining`.

### 6. Controller — CA 4
- [x] `billing.controller.ts`: `getTermsController` → `res.json(getTerms())`. Resto sin cambios
      (`tenantId` del token, sin `try/catch`).

### 7. Rutas
- [x] `billing.routes.ts`: sin cambios (verificar que la cadena y el limitador siguen igual).

> Sin montaje nuevo en `app.ts`.

### 8. Fixtures y helpers de test
- [x] `billing.fixtures.ts`: `aceptacionesFalsas()` sin tokens; `legacyAcceptances()` con los dos
      tokens para los casos de pagos anteriores.
- [x] `billing.test-helpers.ts`: el helper de aceptaciones devuelve las dos versiones vigentes sin
      llamar a `obtenerTokensAceptacion`.

### 9. Docs — CA 4, 8, 9, 19
- [x] `docs/api-contract.md`: filas de `GET /plans` (`tier`, `featured`, `savingsPct`, `limits.admins`,
      `profileCount`), `GET /subscription` (`plan`, `daysRemaining`), `GET /terms` (solo `sofiapp`),
      `POST /attempts` (body con dos versiones; 409 de nivel).
- [x] Revisar que `docs/data-model.md`, `docs/domain.md` y `docs/integrations/wompi.md` §6 coinciden
      con lo implementado (ya escritos por el ADR 0024).

## Implementación — frontend (regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` antes de escribir)

### 10. Tipos, adaptador y reglas — CA 8–13
- [x] `types/index.ts`: `ICatalogPlan` (+`limits.admins`, `profileCount`), `ISubscription`
      (+`plan`, `daysRemaining`), `ITerms` = `{ sofiapp }`, `IAcceptancesPayload` con dos versiones.
- [x] `lib/to-plan-card.ts`: `capabilities.admins` y `capabilities.profiles` (si `profileCount > 0`).
- [x] `lib/plan-eligibility.ts`: `DOWNGRADE_REASON`, `isCurrent`, `lowerTierReasons`, `canUpgrade`,
      `renewableSelection`.
- [x] `lib/format.ts`: `daysRemainingText` y `validityRangeText`.

### 11. Estado y hooks — CA 13–17
- [x] `useCheckoutStore.ts`: dos aceptaciones; `open`, `intent`, `step`, `selection`; acciones
      `openPurchase`, `openFiscalEdit`, `goTo`, `select`, `accept`, `resetAcceptances`, `close`.
- [x] `hooks/useBilling.ts`: `useTerms` con `staleTime` de 5 min.

### 12. Componentes — CA 10–18
- [x] `CurrentPlanCard.tsx` (`PlanCard` display con `restrictToPeriod`, estado, vigencia, días,
      «Renovar»/«Mejorar plan» según `renewableSelection`/`canUpgrade`).
- [x] `BillingEmptyState.tsx` (sin plan / vencida, «Ver planes»).
- [x] `FiscalProfileSummary.tsx` (variantes `page` y `step`, «Editar»).
- [x] `FiscalProfileForm.tsx` reescrito (sin input de DV, «DV n» calculado, `Accordion` «Opciones
      avanzadas», `R-99-PN` por defecto, `submitLabel`); `validate-profile.ts` sin error de DV de
      usuario.
- [x] `LegalAcceptance.tsx` con dos casillas, sin Wompi.
- [x] `CheckoutSummary.tsx` reescrito (desglose + línea de vigencia + datos fiscales en una línea).
- [x] `purchase/PurchaseStepper.tsx`, `PlanStep.tsx`, `FiscalStep.tsx`, `ReviewStep.tsx`,
      `PurchaseDialog.tsx` (cierra el modal antes de abrir el Widget; resetea casillas solo en el 409 de
      términos), `usePurchaseUrl.ts`.
- [x] Borrar `PlanOptionCard.tsx`, `PeriodToggle.tsx` y `SubscriptionSummaryCard.tsx` (y sus imports).

### 13. Páginas — CA 10, 11, 17
- [x] `BillingPage.tsx` reescrita: alerta de carga, nota de suspensión, `CurrentPlanCard` |
      `BillingEmptyState`, resumen fiscal, historial, `PurchaseDialog`, `usePurchaseUrl`.
- [x] `BillingReturnPage.tsx`: «Intentar de nuevo» → `/settings/billing?plans=open`.
- [ ] (PENDIENTE: revisión visual de Johan) Revisar light y dark, la card destacada dentro del `Dialog` (halo sin recortar) y en la página.

## Tests

### Backend
- [x] `billing-plan-rules.test.ts` (CA 5–8): vectores de `computeDaysRemaining` (36 h → 2, 24 h → 1,
      1 ms → 1, activa pasada → 0, vencida → null, sin_plan → null) e `isLowerTier` ((2,1) true; (2,2),
      (2,3), (null,1), (2,null) false); `isSubscriptionCurrent`.
- [x] `billing-attempt.service.test.ts`:
  - [x] intento con dos versiones → pago sin tokens, con versiones, `aceptadoEn` e `ip`; spy:
        `obtenerTokensAceptacion` no se llama (CA 1).
  - [x] versión vieja → 409 y ningún pago (CA 2).
  - [x] suscripción activa vigente en `tier` 2: plan `tier` 1 → 409 «Para bajar de plan,
        contáctanos» y ningún pago; mismo plan, otro de `tier` 2 y uno de `tier` 3 → 201 (CA 5, 6).
  - [x] `sin_plan`, `vencida`, `activa` con `vigenciaHasta` pasada, plan vigente sin `tier`, plan
        pedido sin `tier` → 201 (CA 7).
- [x] `billing.routes.test.ts`:
  - [x] `POST /attempts` con `wompiAcceptanceToken` en `acceptances` → 400; sin `dataPolicyVersion` →
        400; válido → 201 (CA 1, 2).
  - [x] `GET /terms` → `{ sofiapp }` sin `wompi`; con el proveedor lanzando error sigue 200 (CA 4).
  - [x] `GET /subscription` con plan inactivo contratado → `plan` con `tier`, `featured`,
        `limits.admins`, `profileCount`; `daysRemaining` correcto; sin `perfilesPermitidos`,
        `costoEstimado`, `fotografiaFinanciera`, `precio`, `activatedBy`, `planChangedBy`;
        `sin_plan` → `plan: null`, `daysRemaining: null` (CA 8).
  - [x] `GET /plans` → `limits.admins` y `profileCount` numéricos; sin `perfilesPermitidos` ni costeo
        (CA 9).
- [x] `payment.service.test.ts` (CA 3): un pago con tokens (anterior) se crea, transiciona y se lista;
      uno sin tokens pasa la validación del modelo.
- [x] `billing.isolation.test.ts` (CA 20): **aislamiento** — A no ve suscripción ni pagos de B; con B
      en `tier` 3 vigente y A sin plan, A paga un `tier` 1 (201); con A en `tier` 2 vigente y B sin
      plan, A recibe 409 al bajar y B no; `tenantId` en body/query/params ignorado.
- [x] Ajustar los tests existentes que usaban tokens de Wompi o `resetTokenCacheForTests`.

### Frontend
- [x] `plan-eligibility.test.ts` (CA 12, 13): `lowerTierReasons` solo con suscripción vigente y solo
      `tier` menor; `canUpgrade`; `renewableSelection` (periodo contratado, sin precio → primero con
      precio, fuera del catálogo → `null`).
- [x] `to-plan-card.test.ts`: `admins` y `profiles` mapeados; `profileCount: 0` → sin `profiles`.
- [x] `BillingPage.test.tsx`:
  - [x] con `activa`: card en `display` con «Recomendado» si `featured`, «Vigente del … al …», «Quedan
        N días» / «Queda 1 día» / «Vence hoy», «Renovar», «Mejorar plan», resumen fiscal con «Editar»,
        historial con factura; **ningún** `form`, `textbox`, `checkbox`, `radio` ni `combobox` (CA 10).
  - [x] `sin_plan` y `vencida`: estado vacío con su texto y «Ver planes», sin «Renovar» ni «Mejorar
        plan»; nota de suspensión con `pendingReactivation` (CA 11).
  - [x] sin plan de `tier` mayor → sin «Mejorar plan»; plan vigente fuera del catálogo → sin
        «Renovar» y con «Ver planes» (CA 12).
  - [x] `?plans=open` abre el modal en el paso 1; al cerrar, la URL queda sin el parámetro; «Editar»
        abre solo el paso de datos y se cierra al guardar (CA 17).
- [x] `PurchaseDialog.test.tsx`:
  - [x] stepper con `aria-current="step"`; con `tier` 2 vigente, las cards de `tier` 1 deshabilitadas
        con «Contáctanos para bajar de plan» y no elegibles; sin plan ninguna; «Continuar»
        deshabilitado sin selección; «Renovar» llega con plan y periodo elegidos (CA 13).
  - [x] perfil completo → resumen sin `form` en el paso 2 y «Continuar» al paso 3; perfil
        incompleto → formulario sin input de DV, «DV 4» para `800197268`, «Opciones avanzadas»
        plegadas, payload con `checkDigit: '4'` y `taxResponsibilities: ['R-99-PN']`, y avanza al
        paso 3 (CA 14).
  - [x] paso 3: exactamente dos casillas y ninguna de Wompi; «Pagar» deshabilitado con 0 o 1 marcadas;
        con las dos envía `acceptances` con las dos versiones de `/terms`, cierra el modal y llama a
        `openCheckout` (mock) (CA 15).
  - [x] 409 de términos → casillas reiniciadas y `terms` invalidado; 409 de nivel → mensaje visible y
        casillas intactas; 429 → mensaje; el modal no se cierra (CA 16).
- [x] `billing.test.tsx`: `LegalAcceptance` con dos casillas y `allAccepted`; fuera los casos de
      `SubscriptionSummaryCard` (cubiertos en `BillingPage.test.tsx`); `BillingReturnPage` «Intentar
      de nuevo» → `?plans=open` (CA 17).

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` en verde. (CA 21)
- [x] `pnpm --filter @sofiapp/api test` en verde. (CA 21)
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde. (CA 21)
- [x] `pnpm --filter @sofiapp/web test` en verde, incluido `check-bundle-secrets`. (CA 21)
- [x] `rg "wompiAcceptanceToken|wompiPersonalDataToken|PeriodToggle|PlanOptionCard|SubscriptionSummaryCard|wompiTerms|wompiData" apps` vacío.
- [x] Sin colores arbitrarios (`rg "bg-\[#|text-\[#|border-\[#" apps/frontend/src/features/billing` vacío).
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: `subscriptions` y `payments` solo por `*Scoped`
      con el `tenantId` del token; `Plan` como catálogo global; ninguna ruta cambia su cadena.
- [x] Sin `any`; tipos de retorno explícitos en funciones exportadas.
- [x] **Sandbox de Wompi (CA 19):** abrir el Widget en `test` sin `acceptance_token`, confirmar que pide
      y exige la aceptación de Wompi y anotar fecha y resultado en `docs/integrations/wompi.md` §6. Si
      falla, detener el merge y abrir la spec del respaldo del ADR 0024.
      **Confirmado por Johan en sandbox el 2026-12-01:** el Widget muestra y exige la aceptación de
      Wompi. El respaldo no aplica (HT-PAY-07 descartada; ADR 0026, D1 del plan 06).

## Definición de "hecho"

- Los 21 criterios de `spec.md` se cumplen y cada uno tiene su test o verificación.
- `docs/api-contract.md` documenta los cuatro endpoints cambiados; `wompi.md` §6 tiene el resultado
  del sandbox.
- Johan revisó en el navegador (light y dark) la página con y sin plan, el modal completo (incluida
  la card destacada) y el paso por el Widget de sandbox.
- `spec.md` pasa a `**Estado:** implementado` (lo hace `/sdd-implement`).
