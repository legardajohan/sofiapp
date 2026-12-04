# HU-BILL-10 — Bloqueo por falta de pago en el backend: `requireCurrentSubscription` (402) y pausa del worker (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Fila 3 del plan `docs/plans/05-alta-sin-plan-y-bloqueo-por-pago.md` (D3, D4, D5 y §4
> «HU-BILL-10»). Aplica las decisiones 2, 3, 4, 5 y 6 (solo la parte de backend: `GET /api/auth/me`)
> del [ADR 0025](../../adr/0025-pago-primero-y-bloqueo-por-falta-de-pago.md), que **manda** sobre el
> plan donde lo precisa. La rama `feat/HU-BILL-10` parte de `feat/DSN-06` (ramas apiladas).

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que esta spec define va en inglés:
> `requireCurrentSubscription`, `isTenantEnabled`, `subscriptionRequired`, `SUBSCRIPTION_REQUIRED`,
> helpers, logs y nombres de tests. Los campos legados (`estado`, `vigenciaHasta`, `motivo`,
> `finalizadaAt`, valores `activa`/`vencida`/`suspendido`/`programada`/`en_curso`/`pausada`/`fallida`)
> se leen y escriben tal cual, solo en el borde. Los `message` de `AppError` y los `motivo` que ve la
> persona usuaria van en español.

## Objetivo

Hoy ninguna ruta usa `requireActiveTenant` y la app no se bloquea nunca: una empresa sin plan, o con
el plan vencido, usa la IA, WhatsApp y las campañas igual que una que pagó. Esta spec cierra el
bloqueo **en el servidor**, que es donde no se puede saltar:

1. Una función de dominio, `isTenantEnabled(tenantId, now)`, decide si un tenant está **habilitado**:
   no `suspendido` **y** con suscripción vigente (`isSubscriptionCurrent`). Sin gracia: `sin_plan`,
   `vencida` y `activa` con la vigencia ya pasada bloquean (ADR 0025 §2).
2. Un middleware, `requireCurrentSubscription`, responde **402 `SUBSCRIPTION_REQUIRED`** en toda ruta
   de tenant que no esté en la lista cerrada de exentas (ADR 0025 §3 y §4).
3. El worker no llama al LLM ni envía nada a Meta en nombre de un tenant no habilitado, y lo que llega
   de los clientes se sigue guardando (ADR 0025 §5).
4. `GET /api/auth/me` devuelve `subscriptionRequired`, que HU-BILL-11 usa para bloquear la UI
   (ADR 0025 §6).

## Decisiones de esta spec (dentro del marco del plan y del ADR 0025)

1. **Campaña programada de un tenant bloqueado** (decisión de Johan: se omite, definitivo, sin
   reintento). Cuando llega su hora (barrido o arranque exacto), pasa de `programada` a **`fallida`**
   con `motivo: 'No enviada: plan inactivo.'` y `finalizadaAt`. No se materializa ningún
   destinatario ni se consume cuota. Se usa `fallida` y no `cancelada` porque es el mismo camino que
   ya sigue hoy una programada que no puede arrancar (`lanzarProgramada`: cuota, calidad, plantilla):
   `cancelada` significa que alguien la canceló. Como deja de estar `programada`, el barrido no la
   vuelve a ver y pagar no la relanza.
2. **Campaña `en_curso` cuando el tenant se bloquea a mitad del envío.** El siguiente lote la pasa a
   **`pausada`** con `motivo: 'Pausada: plan inactivo.'`, no envía nada y no encola otro lote. Los
   destinatarios que faltan siguen `pendiente`. **No** se reanuda sola al pagar: después de pagar, el
   administrador decide si la reanuda (como cualquier pausa) o la cancela. Se pausa en vez de cerrarla
   porque parte de la audiencia ya recibió el mensaje, y así quien pagó decide sin perder el resto.
   Reanudar limpia el `motivo`.
3. **Sin caché** en `isTenantEnabled`: son dos lecturas por índice único (`Tenant` por `_id`,
   `Subscription` por `{ tenantId }`). El ADR permite una caché corta, pero no hace falta todavía, y
   sin caché pagar desbloquea en la petición siguiente.
4. **Falla cerrado.** Un tenant que no existe cuenta como no habilitado (402), y un error de la base
   en el chequeo sale como 500: nunca deja pasar.
5. **`requireActiveTenant` se elimina** (archivo y test). No lo usa ninguna ruta y su regla
   (`estado === 'activo'`) contradice D3: dejaría fuera a un `prueba` que pagó y dejaría entrar a un
   `activo` con el plan vencido.
6. **`POST /api/media/:id/reintentar` queda bloqueada.** El ADR deja fuera del middleware a
   `/api/media/*` porque sus `GET` no llevan `requireTenant` (credencial HMAC). Esta ruta sí lleva la
   cadena completa (`authenticateJWT → requireTenant`) y no está en la lista de exentas, así que, por
   la regla «todo lo demás se bloquea», lleva el middleware. Los `GET` de media no cambian.
7. **`subscriptionRequired` solo en `GET /api/auth/me`**, no en la respuesta de `POST /api/auth/login`
   (decisión de Johan: el campo va en `/me`). Se calcula con el `tenantId` del token.
8. **El código `SUBSCRIPTION_REQUIRED` vive en `@sofiapp/shared`** (`SUBSCRIPTION_REQUIRED_CODE`),
   para que HU-BILL-11 lo importe en vez de repetir el literal.
9. **Tests existentes.** Con el bloqueo, todo test que hoy llama a una ruta de tenant o a un
   procesador vigilado con una empresa sin suscripción recibiría 402 o un job descartado. Se adaptan
   de forma explícita con un helper de test (`enableTenantForTest`) que deja al tenant habilitado. No
   se usa un mock global de `isTenantEnabled` en `tests/setup.ts`: ocultaría el bloqueo real en toda
   la suite.

## Alcance

**Incluye:**

- **Dominio (`features/billing/`):** `isTenantEnabled(tenantId, now)`. Lee el estado del tenant (por
  su propio `_id`) y la suscripción con `findOneScoped`. Es la única regla que usan el middleware, el
  worker y `/api/auth/me`.
- **Middleware `requireCurrentSubscription`** (`middlewares/require-current-subscription.middleware.ts`):
  `tenantId` del token (`req.user!.tenantId`), nunca del body, los params ni la query. Si el tenant no
  está habilitado, `AppError('Tu empresa no tiene un plan activo.', 402, { code: 'SUBSCRIPTION_REQUIRED' })`.
- **Montaje** en la cadena de **cada** ruta que lleva `requireTenant`, justo después de él (antes de
  `authorize`, `authorizeRolEmpresa`, `requirePrincipal`, multer, limitadores y `validate`), en todos
  los routers montados en `app.ts`, **salvo** la lista cerrada de exentas del ADR 0025 §3:
  - `/api/auth`: `POST /login`, `GET /me`, `POST /logout`, `PATCH /me/password`.
  - `/api/billing` (`billing.routes.ts`): `GET /plans`, `GET /subscription`, `GET` y
    `PUT /fiscal-profile`, `GET /terms`, `POST /attempts`, `GET /attempts/:reference`,
    `GET /payments`.
  - `/api/billing` (`invoice.routes.ts`): `GET /invoices/:invoiceId/files/:kind`.
  - `/api/health` (público).
  Superadmin (`/api/admin/*`), webhooks y los `GET` de `/api/media/*` no llevan `requireTenant` y
  quedan fuera.
- **Test de inventario** sobre los routers montados en `app.ts`: falla si una ruta con `requireTenant`
  no lleva `requireCurrentSubscription` justo después y no está en la lista de exentas, si una exenta
  lo lleva, o si la lista de exentas nombra una ruta que ya no existe.
- **Worker (D5):**
  - `ai-reply`: guarda al inicio de `processAiReplyJob`.
  - `flow-runtime`: guarda en los jobs `resume` (nodos `espera`) y `reminder` (recordatorios de
    inactividad). Los barridos (`sweep`, `sandbox-sweep`, `organizador-sweep`) no envían nada a Meta ni
    llaman al LLM y no cambian.
  - `campaign-broadcast`: guarda en el lote (`processCampaignJob`, decisión 2) y en el arranque de
    las programadas (`lanzarProgramada`, que usan el barrido y el arranque exacto, decisión 1). Es lo
    que el plan llama `campaign-schedule`.
  - `inbound-message`: el mensaje se guarda, se notifica a la bandeja, se atribuye a la campaña y se
    encola su media como hoy. Solo se corta la rama de auto-respuesta (`responderAutomaticamente`:
    flujo activo, encolar `ai-reply` y el acuse de no-texto).
  - `media-ingest`: sin cambios.
  - Un job descartado termina sin lanzar (sin reintentos) y deja un log sin PII: `tenantId`, cola y
    motivo.
- **`GET /api/auth/me`**: agrega `subscriptionRequired: boolean` = `!isTenantEnabled(tenantId)` del
  token. Siempre `false` para el superadmin (`tenantId: null`). Sigue exenta.
- **Shared:** `SUBSCRIPTION_REQUIRED_CODE` en `packages/shared/src/billing.ts`.
- **Retiro** de `requireActiveTenant` y de los comentarios que lo citan en `billing.routes.ts` e
  `invoice.routes.ts`.
- **Docs:** `apps/backend/CLAUDE.md` (cadena de middlewares), `docs/multi-tenancy.md` §9 (checklist),
  `docs/domain.md` §5octies (estados de campaña bajo bloqueo) y el diagrama de ciclo de vida de
  `campaign.types.ts`. `docs/api-contract.md` §3, §4 y §6 ya los actualizó el ADR 0025. Solo se
  revisan.

**Fuera (y a dónde va):**

- Guard de la UI, redirección a Facturación, pantalla para no principales, revalidar con un 402 y
  ocultar el `BillingNoticeBanner` → **HU-BILL-11**.
- Periodo de gracia, prueba gratuita y script de migración de las empresas en `prueba`: no hay
  ninguno. Al desplegar quedan bloqueadas y pagan al entrar (decisión de Johan).
- Caché de habilitación (decisión 3).
- Tiempo real (Socket.IO): no pasa por el middleware (consecuencia aceptada del ADR 0025).
- `kb-index` y `template` (sincronización de plantillas): sus jobs nuevos solo nacen de rutas que
  quedan bloqueadas (KB, plantillas) o leen el estado en Meta sin enviar mensajes. No se vigilan.
- Responder lo que llegó durante el bloqueo, relanzar campañas o reanudar flujos en `espera` al
  pagar: no se hace (ADR 0025, consecuencias).
- Avisos por correo, renovación automática (HU-BILL-04) y migrar a inglés los campos legados.

## Criterios de aceptación

1. **`isTenantEnabled` (regla D3).** Devuelve `true` solo si el tenant existe, su `estado` no es
   `suspendido` y su suscripción es `activa` con `vigenciaHasta > now`. Devuelve `false` con:
   - sin documento de suscripción (`sin_plan`);
   - `estado: 'sin_plan'`;
   - `vencida`, aunque `vigenciaHasta` sea futura;
   - `activa` con `vigenciaHasta <= now`, aunque el barrido no la haya marcado;
   - `activa` con `vigenciaHasta: null`;
   - tenant `suspendido` con el plan vigente;
   - tenant inexistente.

   Un tenant `prueba` o `activo` con el plan vigente → `true`.
2. **402 en rutas de tenant.** En una ruta de tenant no exenta (p. ej. `GET /api/tags`):
   - un tenant `sin_plan`, `vencida`, `activa` con la vigencia pasada, `suspendido` con el plan
     vigente o inexistente → **402**;
   - el cuerpo es **exactamente**
     `{ "code": "SUBSCRIPTION_REQUIRED", "message": "Tu empresa no tiene un plan activo." }`, sin
     estado, plan ni vigencia;
   - el controller no se ejecuta y no se escribe nada.
3. **Vigente pasa.** El mismo pedido con un tenant `activo` (o `prueba`) y la suscripción `activa`
   vigente pasa al resto de la cadena y responde como hoy.
4. **402 antes que `authorize`.** Un usuario sin permiso para una ruta bloqueada (que hoy recibe 403)
   recibe **402** si su tenant no está habilitado y **403** si lo está.
5. **El tenant sale del token.** Con el token de un tenant A bloqueado, mandar en el body, la query o
   los params el `tenantId` de un tenant B habilitado sigue dando 402. Con el token de B habilitado,
   nada de A cambia la respuesta.
6. **Sin usuarios sin plan.** `POST /api/users` con un tenant `sin_plan` → 402, y no se crea ningún
   usuario.
7. **Facturación y auth siguen abiertas.** Con el plan **vencido** (y también `sin_plan`), el usuario
   principal obtiene la respuesta normal (nunca 402) en:
   - `GET /api/billing/plans`, `GET /api/billing/subscription`, `GET` y `PUT /api/billing/fiscal-profile`,
     `GET /api/billing/terms`, `POST /api/billing/attempts`, `GET /api/billing/attempts/:reference` y
     `GET /api/billing/payments`;
   - `GET /api/billing/invoices/:invoiceId/files/:kind` (con una factura propia, o 404 si no existe);
   - `GET /api/auth/me`, `PATCH /api/auth/me/password` y `POST /api/auth/logout`.
8. **Pagar desbloquea sin volver a entrar.** Después de activar la suscripción de un tenant bloqueado
   (`activateSubscriptionFromPayment` o la activación manual), el **mismo** token pasa en la petición
   siguiente: no hay nada en el token ni en caché.
9. **`GET /api/auth/me` con `subscriptionRequired`.**
   - `true` para un tenant `sin_plan`, `vencida`, `activa` con la vigencia pasada o `suspendido`.
   - `false` para un tenant habilitado.
   - `false` para el superadmin.
   - Responde 200 en todos los casos (nunca 402) y conserva los demás campos de la sesión.
   - Lo ven igual el principal y los usuarios no principales.
   - El campo **no** aparece en la respuesta de `POST /api/auth/login`.
10. **Test de inventario.** Un test recorre la pila de routers montados en `app.ts` y falla si:
    - una ruta con `requireTenant` no lleva `requireCurrentSubscription` **justo después** y no está
      en la lista de exentas;
    - una ruta de la lista de exentas lleva `requireCurrentSubscription`;
    - la lista nombra una ruta (router + método + path) que no existe;
    - un router monta `requireTenant` con `router.use(...)`, porque el test no lo puede comprobar.

    La lista del test es la del ADR 0025 §3, ni una más. El test también comprueba que encontró más
    de un mínimo de rutas vigiladas, que `POST /api/users` y `POST /api/media/:id/reintentar` están
    entre ellas, y que agregar una ruta de tenant sin el middleware lo hace fallar.
11. **`ai-reply` bloqueado.** Con el tenant no habilitado, `processAiReplyJob` termina sin lanzar, no
    llama al proveedor LLM, no envía nada (`sendOutbound`/`replyFromIa`), no clasifica ni extrae, y
    deja un log `{ tenantId, queue: 'ai-reply', reason }`. Con el tenant habilitado se comporta como
    hoy.
12. **`flow-runtime` bloqueado.** Los jobs `resume` y `reminder` de un tenant no habilitado terminan
    sin llamar a `reanudarFlujo` ni a `enviarRecordatorio`, sin lanzar y con el log. Los barridos
    siguen igual.
13. **Campaña programada bloqueada (decisión 1).** Cuando llega su hora (por el barrido o por el
    arranque exacto) y el tenant no está habilitado:
    - la campaña queda `fallida`, con `motivo: 'No enviada: plan inactivo.'` y `finalizadaAt`;
    - no se llama a `launchCampaign`, no se crea ningún destinatario y no sube `campanasMes`;
    - un barrido posterior no la vuelve a tomar, y activar la suscripción después no la relanza;
    - la escritura es condicional sobre `estado: 'programada'`: si alguien la canceló o lanzó en el
      medio, no se pisa.
14. **Campaña en curso bloqueada (decisión 2).** Un lote de una campaña `en_curso` de un tenant no
    habilitado:
    - la deja `pausada` con `motivo: 'Pausada: plan inactivo.'`, con una escritura condicional sobre
      `en_curso`;
    - no llama a `sendOutbound`, no toca los destinatarios (los `pendiente` siguen `pendiente`) y no
      encola otro lote;
    - emite `campaign:progress` con el estado nuevo.

    Activar la suscripción no la reanuda. Reanudarla después con `POST /api/campaigns/:id/resume`
    funciona como hoy y deja `motivo: null`.
15. **Entrantes durante el bloqueo.** Un webhook entrante para un tenant no habilitado:
    - guarda el mensaje (`saveMessage`), notifica a la bandeja, atribuye la respuesta a la campaña,
      encola la media si hay y actualiza los estados de entrega, igual que hoy;
    - **no** ejecuta el flujo activo, **no** encola `ai-reply` y **no** manda el acuse de no-texto;
    - comprueba la habilitación como mucho una vez por tenant en cada `change` del payload.

    `media-ingest` descarga igual.
16. **Logs sin PII.** Los descartes del worker registran solo `tenantId`, cola, motivo
    (`tenant_not_enabled`) y, en campañas, `campaignId`. Nunca teléfonos, nombres, textos ni
    `clienteId`.
17. **`requireActiveTenant` retirado.** No existen `require-active-tenant.middleware.ts` ni su test,
    y ningún archivo de `apps/` lo importa ni lo nombra.
18. **Aislamiento multi-tenant.**
    - Con A bloqueado y B habilitado, las peticiones de B pasan y las de A responden 402.
    - `isTenantEnabled(A)` no lee ni depende de los datos de B.
    - Activar la suscripción de A no cambia la respuesta de B, y suspender a B no bloquea a A.
    - En el worker, el job de A se descarta y el de B (misma cola, mismo tipo) se procesa.
    - La campaña programada de A queda `fallida` y la de B arranca.
    - Toda lectura de `subscriptions` va por `findOneScoped`, y el tenant se lee solo por su propio
      `_id`, sacado del token o del job.
19. **Calidad.** `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) y
    `pnpm --filter @sofiapp/api test` en verde, con la suite existente adaptada (decisión 9).
    `packages/shared` compila. Checklist de `docs/multi-tenancy.md` §9 completo.

## Dependencias

- **Requiere (en la pila, ya en la rama):**
  - [HU-BILL-03](../HU-BILL-03-subscription-activation/spec.md): suscripción `activa`, vigencia,
    activación por pago y manual, y `promoteTrialTenant`.
  - [HT-PAY-03](../HT-PAY-03-payment-reconciliation/spec.md): marca `vencida` y el índice
    `{ estado, vigenciaHasta }`.
  - [HU-SAAS-06](../HU-SAAS-06-tenant-signup-without-plan/spec.md): alta sin plan; la empresa nace
    `sin_plan` y con principal.
  - DSN-06 (base de la rama, sin relación funcional).
  - `isSubscriptionCurrent` (`billing-plan-rules.ts`, ADR 0024 §5).
  - ADR 0021, 0024 y **0025**.
- **Habilita:** HU-BILL-11 (guard de la UI sobre `subscriptionRequired` y el 402
  `SUBSCRIPTION_REQUIRED`).
