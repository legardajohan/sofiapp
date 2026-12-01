# HU-BILL-10 — Tasks (checklist ejecutable)

> Ejecutar en orden con `/sdd-implement HU-BILL-10-subscription-gating-backend`, en la rama
> `feat/HU-BILL-10` (apilada sobre `feat/DSN-06`). Marca cada casilla al terminar. No cierres el
> feature hasta que TODO esté en verde. Código, comentarios y nombres de tests en inglés; los
> `message` y los `motivo` en español.

## Implementación

### Shared
- [x] `packages/shared/src/billing.ts`: `SUBSCRIPTION_REQUIRED_CODE = 'SUBSCRIPTION_REQUIRED'` con
      JSDoc (ADR 0025 §4). Exportarlo desde `index.ts` si hace falta. Recompilar `shared` si el
      workspace lo exige.

### Dominio (types → service)
- [x] `features/billing/tenant-enablement.service.ts`: `isTenantEnabled(tenantId, now = new Date())`
      (plan → Contratos):
  - [x] Lee `Tenant` por su `_id` con `select('estado')` (comentario: raíz del tenant, `_id` del
        token o del job).
  - [x] Lee `Subscription` con `findOneScoped(...).select('estado vigenciaHasta')`.
  - [x] Falla cerrado; sin `try/catch`.
  - [x] Reutiliza `isSubscriptionCurrent`.
- [x] `features/campaign/campaign.types.ts`:
  - [x] Constantes `CAMPAIGN_NOT_SENT_INACTIVE_PLAN` y `CAMPAIGN_PAUSED_INACTIVE_PLAN`.
  - [x] Actualizar el diagrama del ciclo de vida.

### Middleware
- [x] `middlewares/require-current-subscription.middleware.ts`:
  - [x] `tenantId` de `req.user!.tenantId`.
  - [x] `next(new AppError('Tu empresa no tiene un plan activo.', 402, { code: SUBSCRIPTION_REQUIRED_CODE }))`.
  - [x] JSDoc con el orden en la cadena y la referencia al ADR 0025.
- [x] Eliminar `middlewares/require-active-tenant.middleware.ts` y su test.
- [x] Actualizar los comentarios de `billing.routes.ts` e `invoice.routes.ts`: ya no citan
      `requireActiveTenant`, sino «exenta de `requireCurrentSubscription` (ADR 0025 §3)».

### Montaje en las rutas
- [x] Añadir `requireCurrentSubscription` **justo detrás** de `requireTenant` en cada ruta de los
      routers de tenant: `activity`, `admin-profile`, `ai`, `ai-assistant`, `ai-handoff`,
      `campaign`, `channel`, `cliente`, `contact-field`, `contact-note`, `contact-option`,
      `conversation`, `estado`, `flow`, `kb`, `kb-faq`, `lead`, `media` (solo
      `POST /:id/reintentar`), `message`, `notification`, `organizador`, `pendiente`, `pipeline`,
      `reports`, `sandbox`, `semaforo`, `send-window`, `tag`, `tenant-ajustes`, `users` y
      `whatsapp-template`.
- [x] Confirmar que no se tocaron `auth.routes.ts`, `billing.routes.ts` (salvo el comentario),
      `invoice.routes.ts` (salvo el comentario), los routers de superadmin, los webhooks ni los `GET`
      de `media`.
- [x] `app.ts`: sin cambios de montaje (el middleware va por ruta). Revisar que no haga falta.

### Auth (`GET /api/auth/me`)
- [x] `auth.types.ts`: `ISessionProfile extends ISessionUser { subscriptionRequired: boolean }`.
- [x] `auth.service.ts`:
  - [x] `getProfile(sub, tenantId)` devuelve `ISessionProfile`, con
        `subscriptionRequired = tenantId ? !(await isTenantEnabled(tenantId)) : false`.
  - [x] `login` no cambia.
- [x] `auth.controller.ts`: `meController` pasa `req.user!.tenantId?.toString() ?? null`. Sin
      `try/catch`.

### Worker
- [x] `workers/tenant-gate.ts`: `isTenantEnabledForJob(queue, tenantId, extra?)`, con un log `info`
      sin PII `{ tenantId, queue, reason: 'tenant_not_enabled', campaignId? }`.
- [x] `ai-reply.processor.ts`: guarda en la primera línea de `processAiReplyJob`.
- [x] `flow-runtime.processor.ts`: guarda en `FLOW_RESUME_JOB` y `FLOW_REMINDER_JOB`. Los barridos
      no se tocan.
- [x] `campaign-broadcast.processor.ts`:
  - [x] `lanzarProgramada`: si el tenant no está habilitado, escritura condicional
        `programada → fallida` con `motivo` y `finalizadaAt`, `emitirProgreso` si escribió, y
        `return` sin `launchCampaign`.
  - [x] `processCampaignJob`: tras leer la campaña y comprobar `en_curso`, si el tenant no está
        habilitado, escritura condicional `en_curso → pausada` con `motivo`, `emitirProgreso` si
        escribió, y `return` sin `encolarLote`.
- [x] `inbound-message.processor.ts`: `autoReplyAllowed`, perezoso y una vez por `change`. Si es
      `false`, se salta `responderAutomaticamente`. Nada más cambia.
- [x] `campaign.service.ts` · `resumeCampaign`: `$set: { estado: 'en_curso', motivo: null }`.

### Docs
- [x] `apps/backend/CLAUDE.md`: la cadena de middlewares incluye `requireCurrentSubscription` como
      paso 3 (tras `requireTenant`), con la nota de exentas del ADR 0025 y el test de inventario.
- [x] `docs/multi-tenancy.md` §9: ítem «Rutas de tenant nuevas llevan `requireCurrentSubscription`
      tras `requireTenant` (o están en la lista de exentas del ADR 0025)».
- [x] `docs/domain.md` §5octies:
  - [x] Una programada que llega a su hora queda `fallida` con «No enviada: plan inactivo.».
  - [x] Una `en_curso` pasa a `pausada` con «Pausada: plan inactivo.» y no se reanuda sola.
- [x] Revisar `docs/api-contract.md` §3, §4 y §6 contra lo implementado. Solo se corrigen
      diferencias.

## Tests (Vitest)

### Helpers
- [x] `billing.test-helpers.ts`: `enableTenantForTest(tenantId, now?)` y
      `setSubscriptionState(tenantId, { estado, vigenciaHasta })`, ambos con escrituras scoped.

### Dominio
- [x] `tenant-enablement.service.test.ts` (CA 1). Tabla:
  - [x] Sin documento → `false`.
  - [x] `sin_plan` → `false`.
  - [x] `vencida` con fecha futura → `false`.
  - [x] `activa` con fecha pasada → `false`.
  - [x] `activa` con `vigenciaHasta: null` → `false`.
  - [x] `activa` vigente + `activo` → `true`.
  - [x] `activa` vigente + `prueba` → `true`.
  - [x] `activa` vigente + `suspendido` → `false`.
  - [x] Tenant inexistente → `false`.
  - [x] Límite exacto: `vigenciaHasta === now` → `false`.

### Middleware y rutas
- [x] `require-current-subscription.middleware.test.ts` (supertest sobre `app`, ruta canaria
      `GET /api/tags`):
  - [x] CA 2: los cinco casos bloqueados → 402, con el cuerpo **exacto**
        `{ code: 'SUBSCRIPTION_REQUIRED', message: 'Tu empresa no tiene un plan activo.' }`.
  - [x] CA 3: el caso vigente → 200.
  - [x] CA 4: un usuario `asesor` en `POST /api/users` → 402 con el tenant bloqueado y 403 con el
        tenant habilitado.
  - [x] CA 5: token de A bloqueado con el `tenantId` de B habilitado en el body y la query → 402.
  - [x] CA 6: `POST /api/users` con `sin_plan` → 402, y `User.countDocuments({ tenantId })` no
        cambia.
  - [x] CA 8: bloqueado → 402; luego `activateSubscriptionManually` (o
        `activateSubscriptionFromPayment`); el mismo token → 200.
  - [x] Error de la base en `isTenantEnabled` (spy que lanza) → 500, y el controller no corre.
- [x] `billing.routes.test.ts` (CA 7): con el plan `vencida` y luego `sin_plan`, el principal recibe
      la respuesta normal (nunca 402) en las ocho rutas de billing y en la descarga de factura (404
      sin factura, o 200 con una propia).
- [x] `auth.me.test.ts` (CA 7 y 9):
  - [x] `subscriptionRequired` `true` para `sin_plan`, `vencida`, `activa` con la vigencia pasada y
        `suspendido`.
  - [x] `false` para un tenant habilitado y para el superadmin.
  - [x] 200 siempre, y los demás campos sin cambios.
  - [x] Mismo valor para el principal y para un no principal.
  - [x] `POST /api/auth/login` no lleva el campo.
  - [x] Con el plan vencido, `PATCH /api/auth/me/password` → 204 y `POST /api/auth/logout` → 204.
- [x] `app.gating-inventory.test.ts` (CA 10): las seis aserciones del plan y la prueba negativa con un
      router de prueba.

### Worker
- [x] `ai-reply.processor.test.ts` (CA 11):
  - [x] Bloqueado: no llama al proveedor LLM, a `sendOutbound` ni a `replyFromIa`; no lanza; deja el
        log.
  - [x] Habilitado: igual que hoy.
- [x] `flow-runtime.processor.test.ts` (CA 12):
  - [x] `resume` y `reminder` bloqueados no llaman a `reanudarFlujo` ni a `enviarRecordatorio`.
  - [x] `sweep` sigue llamando a `ejecutarBarridoRecordatorios`.
- [x] `campaign-schedule.processor.test.ts` (CA 13):
  - [x] Barrido y arranque exacto con el tenant bloqueado → `fallida` + `motivo` + `finalizadaAt`,
        sin `launchCampaign`, sin destinatarios y sin `incrementUsage`.
  - [x] Un segundo barrido no la toca.
  - [x] Habilitar el tenant después no la relanza.
  - [x] Una campaña ya `cancelada` no se pisa.
- [x] `campaign-broadcast.processor.test.ts` (CA 14):
  - [x] Lote con el tenant bloqueado → `pausada` + `motivo`, sin `sendOutbound` y sin
        `encolarLote`; los destinatarios siguen `pendiente`; se emite `campaign:progress`.
  - [x] Habilitar no la reanuda.
  - [x] `resumeCampaign` después → `en_curso` y `motivo: null`.
- [x] `inbound-message.processor.test.ts` (CA 15):
  - [x] Bloqueado y con `iaHabilitada`: guarda el mensaje y lo notifica, encola la media, y no llama
        a `ejecutarFlujo`, `aiReplyQueue.add` ni al acuse de no-texto.
  - [x] Un `change` con varios mensajes comprueba la habilitación una sola vez.
  - [x] `media-ingest` no cambia.
- [x] CA 16: en los tests de los descartes, el log solo lleva `tenantId`, `queue`, `reason` y, en
      campañas, `campaignId`.

### Aislamiento (CA 18)
- [x] `tenant-enablement.isolation.test.ts`:
  - [x] A bloqueado y B habilitado: `GET /api/tags` → 402 con A y 200 con B.
  - [x] Activar A no cambia B, y suspender B no bloquea A.
  - [x] `isTenantEnabled(A)` no cambia aunque B cambie de estado.
  - [x] Worker: un job `ai-reply` de A se descarta y el de B se procesa.
  - [x] Una campaña programada de A queda `fallida` y la de B arranca, en el mismo barrido.
  - [x] Una suscripción de B nunca habilita a A (sin documento propio, A está bloqueado aunque exista
        el de B).

### Suite existente
- [x] Correr toda la suite. A cada test que falle por 402 o por un job descartado, añadirle
      `enableTenantForTest(tenantId)` en el *arrange* (sin mock global). Los tests de billing que
      dependen de `sin_plan` o `vencida` no lo llevan.
- [x] `rg requireActiveTenant apps/` → vacío (CA 17).

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` sin errores.
- [x] `pnpm --filter @sofiapp/api test` en verde, incluidos el inventario y el aislamiento.
- [x] `packages/shared` compila.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9:
  - [x] Toda lectura de `subscriptions` va por `*Scoped`; `Tenant` solo se lee por su propio `_id`.
  - [x] El `tenantId` sale del token (middleware, `/me`) o del job (worker), nunca del body, los
        params ni la query.
  - [x] Ninguna ruta de tenant queda sin `requireTenant` ni, salvo las exentas, sin
        `requireCurrentSubscription` (lo garantiza el inventario).
  - [x] Test de aislamiento añadido.
- [x] Actualizar **Estado** de `spec.md` a `implementado`.

## Definición de "hecho"

Un tenant sin suscripción vigente, o suspendido, recibe 402 `SUBSCRIPTION_REQUIRED` en toda la API
salvo auth y facturación, aunque fuerce la petición. Un tenant bloqueado no gasta LLM ni envía nada a
Meta, sus mensajes entrantes se guardan, sus campañas programadas quedan «no enviada: plan inactivo» y
las que estaban en curso quedan pausadas. `GET /api/auth/me` dice `subscriptionRequired`, y pagar
desbloquea en la petición siguiente sin volver a entrar. Un test de inventario impide que una ruta
nueva se salte el bloqueo. HU-BILL-11 puede construir el guard de la UI encima.
