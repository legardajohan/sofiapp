# HU-BILL-10 — Plan técnico (CÓMO)

> Implementa `spec.md`. Manda el ADR 0025 (rutas exentas, contrato del 402, 402 antes que
> `authorize`, corte de la auto-respuesta en `inbound-message`). Rama `feat/HU-BILL-10`, apilada
> sobre `feat/DSN-06`. Sin modelos ni colecciones nuevas, sin índices nuevos y sin colas nuevas.

## Archivos a crear / tocar

```
packages/shared/src/
├── billing.ts                                   # + SUBSCRIPTION_REQUIRED_CODE
└── index.ts                                     # exportarlo (si el índice no re-exporta billing.ts entero)

apps/backend/src/
├── features/billing/
│   ├── tenant-enablement.service.ts             # NUEVO: isTenantEnabled(tenantId, now)
│   ├── tenant-enablement.service.test.ts        # NUEVO: tabla de la regla D3 (CA 1)
│   ├── tenant-enablement.isolation.test.ts      # NUEVO: A bloqueado / B habilitado (CA 18)
│   ├── billing.test-helpers.ts                  # + enableTenantForTest, setSubscriptionState
│   ├── billing.routes.ts                        # solo el comentario (ya no cita requireActiveTenant)
│   └── billing.routes.test.ts                   # + «exentas con el plan vencido» (CA 7)
├── features/invoicing/invoice.routes.ts         # solo el comentario
├── middlewares/
│   ├── require-current-subscription.middleware.ts       # NUEVO
│   ├── require-current-subscription.middleware.test.ts  # NUEVO (CA 2–6, 8)
│   ├── require-active-tenant.middleware.ts      # ELIMINAR
│   └── require-active-tenant.middleware.test.ts # ELIMINAR
├── features/**/<feature>.routes.ts              # + requireCurrentSubscription tras requireTenant (ver lista)
├── features/auth/
│   ├── auth.types.ts                            # + ISessionProfile (ISessionUser + subscriptionRequired)
│   ├── auth.service.ts                          # getProfile(sub, tenantId) → ISessionProfile
│   ├── auth.controller.ts                       # meController pasa el tenantId del token
│   └── auth.me.test.ts                          # NUEVO (CA 9)
├── features/campaign/
│   ├── campaign.types.ts                        # diagrama de ciclo de vida + constantes de motivo
│   └── campaign.service.ts                      # resumeCampaign limpia `motivo`
├── workers/
│   ├── tenant-gate.ts                           # NUEVO: isTenantEnabledForJob(queue, tenantId)
│   ├── ai-reply.processor.ts                    # guarda al inicio de processAiReplyJob
│   ├── flow-runtime.processor.ts                # guarda en resume y reminder
│   ├── campaign-broadcast.processor.ts          # guarda en processCampaignJob y lanzarProgramada
│   ├── inbound-message.processor.ts             # corta solo la rama de auto-respuesta
│   └── *.test.ts                                # casos nuevos (CA 11–16) + adaptar los existentes
├── app.gating-inventory.test.ts                 # NUEVO: test de inventario (CA 10)
└── (tests existentes que llaman rutas de tenant o procesadores vigilados) # + enableTenantForTest

apps/backend/CLAUDE.md                           # cadena de middlewares con requireCurrentSubscription
docs/multi-tenancy.md                            # §9: ítem del checklist
docs/domain.md                                   # §5octies: campaña en_curso → pausada; programada → fallida
```

**Routers que llevan el middleware** (todo lo que hoy tiene `requireTenant` en `app.ts`, salvo las
exentas): `activity`, `admin-profile`, `ai`, `ai-assistant`, `ai-handoff`, `campaign`, `channel`,
`cliente`, `contact-field`, `contact-note`, `contact-option`, `conversation`, `estado`, `flow`,
`kb`, `kb-faq`, `lead`, `media` (solo `POST /:id/reintentar`), `message`, `notification`,
`organizador`, `pendiente`, `pipeline`, `reports`, `sandbox`, `semaforo`, `send-window`, `tag`,
`tenant-ajustes`, `users` y `whatsapp-template`. La lista real la da el test de inventario: si falta
uno, falla.

**No se tocan:** `auth.routes.ts` (todas exentas), `billing.routes.ts` e `invoice.routes.ts` (solo el
comentario), los routers de superadmin (`tenant`, `plan`, `platform-settings`, `exchange-rate`,
`cost-catalog`, `admin-metrics`, `billing-admin`, `invoice-admin`), los webhooks y los `GET` de
`media`.

## Contratos

### `packages/shared/src/billing.ts`

```ts
/** Stable `code` of the 402 returned when the tenant is not enabled (ADR 0025 §4). */
export const SUBSCRIPTION_REQUIRED_CODE = 'SUBSCRIPTION_REQUIRED' as const;
```

### `features/billing/tenant-enablement.service.ts`

```ts
/**
 * ADR 0025 §2: a tenant is enabled when it exists, is not `suspendido` and its subscription is
 * current (`isSubscriptionCurrent`). Evaluated against the DB on every call (no token data, no cache).
 * Fails closed: a missing tenant or subscription is NOT enabled.
 */
export async function isTenantEnabled(tenantId: string, now: Date = new Date()): Promise<boolean>;
```

- Dos lecturas en paralelo (`Promise.all`), con proyección mínima:
  - `Tenant.findById(tenantId).select('estado').lean()`. Es la raíz del tenant, leída por su propio
    `_id`, que sale del token o del job: el mismo patrón que `getTenantStatus` y `enviarRecordatorio`
    (`docs/multi-tenancy.md` §5.4). No se reutiliza `getTenantStatus` porque lanza 404 y aquí un
    tenant inexistente es simplemente «no habilitado».
  - `findOneScoped(Subscription, tenantId).select('estado vigenciaHasta').lean()`.
- `!tenant || tenant.estado === 'suspendido' || !subscription` → `false`. Si no,
  `isSubscriptionCurrent(subscription, now)`.
- Sin `try/catch`: un error de la base sube (500 en HTTP, fallo del job en el worker). Falla cerrado.

### `middlewares/require-current-subscription.middleware.ts`

```ts
const MESSAGE = 'Tu empresa no tiene un plan activo.';

/**
 * ADR 0025 §3: goes right AFTER `requireTenant` (so before `authorize`: a blocked tenant gets 402,
 * never 403) on every tenant route except the closed exempt list. Tenant from the token only.
 */
export const requireCurrentSubscription: RequestHandler = async (req, _res, next) => {
  const tenantId = req.user!.tenantId!.toString();
  if (await isTenantEnabled(tenantId)) return next();
  next(new AppError(MESSAGE, 402, { code: SUBSCRIPTION_REQUIRED_CODE }));
};
```

- El `errorHandler` responde `{ ...details, message }` → `{ code, message }` (formato de
  `docs/api-contract.md` §4). No se añade nada más al `details`.
- Un error de `isTenantEnabled` sale por la promesa rechazada (Express 5 la lleva al `errorHandler`) →
  500.

### Cadena de cada ruta de tenant

```ts
router.<m>('<path>',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,   // NUEVO, siempre justo detrás de requireTenant
  authorize([...]) / authorizeRolEmpresa([...]),
  /* multer o limitador, si los hay */
  validate(schema),
  asyncHandler(controller),
);
```

### `GET /api/auth/me`

```ts
// auth.types.ts
export interface ISessionProfile extends ISessionUser {
  /** ADR 0025 §6: true when the token's tenant is NOT enabled; always false for the superadmin. */
  subscriptionRequired: boolean;
}

// auth.service.ts
export async function getProfile(sub: string, tenantId: string | null): Promise<ISessionProfile>;
```

- `meController`: `getProfile(req.user!.sub, req.user!.tenantId?.toString() ?? null)`. Sigue sin
  `try/catch`.
- `getProfile` mantiene la lectura y las validaciones de hoy (usuario activo y no eliminado, si no 401)
  y añade `subscriptionRequired: tenantId ? !(await isTenantEnabled(tenantId)) : false`.
- `login` y `mapUserToSession` no cambian: `ISessionUser` sigue sin el campo.
- Respuesta:
  `{ sub, nombre, email, rol, rolEmpresa?, tenantId, esPrincipal, puedeGestionarAdministradores, subscriptionRequired }`,
  como ya documenta `docs/api-contract.md` §6.

### Worker: `workers/tenant-gate.ts`

```ts
export type GatedQueue = 'ai-reply' | 'flow-runtime' | 'campaign-broadcast' | 'inbound-message';

/**
 * ADR 0025 §5: true when the job may act on behalf of the tenant. When false, logs
 * `{ tenantId, queue, reason: 'tenant_not_enabled', ...extra }` (no PII) and the caller returns
 * WITHOUT throwing, so BullMQ does not retry.
 */
export async function isTenantEnabledForJob(
  queue: GatedQueue,
  tenantId: string,
  extra?: { campaignId?: string },
): Promise<boolean>;
```

- Nivel `info` (es el funcionamiento esperado de un tenant bloqueado, no un error). Mensaje:
  `'worker: job skipped, tenant not enabled'`.

### Guardas por procesador

| Procesador | Dónde | Qué hace si el tenant no está habilitado |
|---|---|---|
| `ai-reply.processor.ts` · `processAiReplyJob` | Primera línea | `return` antes de `ejecutarAutoReply`. No hay LLM, envío, semáforo, extracción ni tema. |
| `flow-runtime.processor.ts` · `FLOW_RESUME_JOB` | Antes de `reanudarFlujo` | `return`. El estado del flujo queda como está; no se reprograma. |
| `flow-runtime.processor.ts` · `FLOW_REMINDER_JOB` | Antes de `enviarRecordatorio` | `return`. El barrido no cambia: si el tenant sigue bloqueado, lo vuelve a encolar y se descarta otra vez hasta que la conversación sale de la franja de 24 h. |
| `campaign-broadcast.processor.ts` · `lanzarProgramada` (barrido + arranque exacto) | Antes de `launchCampaign` | `findOneAndUpdateScoped(Campaign, tenantId, { _id, estado: 'programada' }, { $set: { estado: 'fallida', finalizadaAt: now, motivo: CAMPAIGN_NOT_SENT_INACTIVE_PLAN } })`, emitir `campaign:progress` si escribió y `return`. |
| `campaign-broadcast.processor.ts` · `processCampaignJob` | Después de leer la campaña y del `estado !== 'en_curso'`, antes de la ventana horaria | `findOneAndUpdateScoped(Campaign, tenantId, { _id, estado: 'en_curso' }, { $set: { estado: 'pausada', motivo: CAMPAIGN_PAUSED_INACTIVE_PLAN } }, { new: true })`, emitir `campaign:progress` si escribió y `return`, **sin** `encolarLote`. |
| `inbound-message.processor.ts` · `processInboundJob` | En el `if (cliente.iaHabilitada)` | Se calcula `autoReplyAllowed` **perezoso y una vez por `change`** (`let autoReplyAllowed: boolean \| undefined`). Si es `false`, se salta `responderAutomaticamente`. Todo lo anterior (guardar, notificar, atribuir a la campaña, encolar media) y los estados de entrega siguen igual. |
| `media-ingest.processor.ts` | — | Sin cambios. |

- En `processCampaignJob`, el chequeo va **una vez por lote**: los lotes son pequeños
  (`CAMPAIGN_BATCH_SIZE`) y el corte llega en el siguiente.
- `responderAutomaticamente` no lleva la guarda: su otro llamador es el chat de prueba (HU-IA-08),
  que entra por `/api/sandbox`, y esa ruta ya responde 402.

### Campaña: constantes y reanudar

```ts
// campaign.types.ts (texto que ve la persona usuaria: español)
export const CAMPAIGN_NOT_SENT_INACTIVE_PLAN = 'No enviada: plan inactivo.';
export const CAMPAIGN_PAUSED_INACTIVE_PLAN = 'Pausada: plan inactivo.';
```

- Diagrama de ciclo de vida (comentario): `programada ──(llega la hora, tenant bloqueado)──► fallida`
  y `en_curso ──(tenant bloqueado)──► pausada`.
- `resumeCampaign`: el `$set` pasa a `{ estado: 'en_curso', motivo: null }`.
- Sin campo ni estado nuevo: `estado` y `motivo` ya existen (`campaign.model.ts`) y la respuesta ya
  expone `motivo`.

### Helpers de test (`billing.test-helpers.ts`)

```ts
/** Leaves the tenant enabled: creates a minimal `activo` Tenant if missing and upserts an `activa`
 *  subscription valid for one year (scoped). For tests that are not about gating. */
export async function enableTenantForTest(tenantId: string, now?: Date): Promise<void>;

/** Writes the subscription in the given state (scoped upsert), for the gating tests. */
export async function setSubscriptionState(
  tenantId: string,
  state: { estado: EstadoSuscripcion; vigenciaHasta: Date | null },
): Promise<void>;
```

### Test de inventario (`app.gating-inventory.test.ts`)

- Importa `app` (default de `app.ts`), `requireTenant` y `requireCurrentSubscription`, y los routers
  exentos (`authRoutes`, `billingRoutes`, `invoiceRoutes`) **por identidad**.
- Recorre `app.router.stack` (Express 5; en Express 4 era `app._router`) y, en forma recursiva, todo
  layer cuyo `handle` tenga `stack` (un router montado). Por cada layer con `route`, recorre
  `route.stack` (los `handle` de la cadena) y `route.methods`.
- Lista cerrada de exentas: tuplas `[router, method, path]`, copiadas del ADR 0025 §3:

  ```ts
  const EXEMPT = [
    [authRoutes, 'post', '/login'], [authRoutes, 'get', '/me'],
    [authRoutes, 'post', '/logout'], [authRoutes, 'patch', '/me/password'],
    [billingRoutes, 'get', '/plans'], [billingRoutes, 'get', '/subscription'],
    [billingRoutes, 'get', '/fiscal-profile'], [billingRoutes, 'put', '/fiscal-profile'],
    [billingRoutes, 'get', '/terms'], [billingRoutes, 'post', '/attempts'],
    [billingRoutes, 'get', '/attempts/:reference'], [billingRoutes, 'get', '/payments'],
    [invoiceRoutes, 'get', '/invoices/:invoiceId/files/:kind'],
  ] as const;
  ```

- Aserciones:
  1. Para toda ruta **no** exenta cuya cadena contenga `requireTenant`, el `handle` siguiente es
     `requireCurrentSubscription`. El mensaje de fallo nombra el método y el path.
  2. Ninguna ruta exenta contiene `requireCurrentSubscription`.
  3. Cada tupla de `EXEMPT` existe en su router.
  4. Ningún layer de router sin `route` (un `router.use`) tiene `requireTenant` como `handle`: si lo
     hay, falla con «monta la cadena por ruta».
  5. El número de rutas vigiladas es mayor que un mínimo fijo (p. ej. 150, ajustado al conteo real al
     implementar), para que el test no pase vacío si cambia la forma de la pila.
  6. Canarios: `POST /` de `userRoutes` y `POST /:id/reintentar` de `mediaRoutes` están vigilados.
- Prueba negativa: el mismo recorrido, aplicado a un router de prueba con una ruta
  `authenticateJWT, requireTenant, handler` sin el middleware, devuelve una violación. Así se
  comprueba que el test detecta lo que dice detectar.
- La función que recorre la pila vive en el propio archivo de test. No se exporta código de
  producción para el test.

## Notas

- **Orden en la cadena.** Justo detrás de `requireTenant`, así que va **antes** de `authorize`,
  `authorizeRolEmpresa` y `requirePrincipal`: un usuario sin permiso de un tenant bloqueado recibe 402
  (ADR 0025 §4). En billing e invoice, donde `authorize` va antes de `requireTenant`, no aplica porque
  son exentas.
- **Coste.** Cada petición de tenant suma dos lecturas por índice único. Si se nota, una caché corta
  llegaría en otra spec (ADR 0025, consecuencias), siempre con un TTL que acote cuánto puede pasar un
  tenant bloqueado.
- **Tenant raíz.** Leer `Tenant` por su `_id` no es una consulta cross-tenant: es el propio tenant del
  token o del job. Va con un comentario en el código, como en `enviarRecordatorio`.
- **Despliegue.** Las empresas que hoy están en `prueba` sin suscripción quedan bloqueadas al
  desplegar, sin script (decisión de Johan). Hay que avisar a los clientes antes. No es una tarea de
  código.
- **Tests existentes.** La mayoría de los ~60 archivos de rutas y los de `ai-reply`,
  `flow-runtime`, `campaign-*` e `inbound-message` crean tenants sin suscripción, y con el bloqueo
  fallarían. Se adaptan con `enableTenantForTest(tenantId)` en el *arrange*, sin un mock global
  (decisión 9 del spec). Los tests de billing que dependen de `sin_plan` o `vencida` no llevan el
  helper.
- **`ISessionUser` del frontend.** El campo nuevo es aditivo y el frontend lo ignora hasta HU-BILL-11.
- **Docs.** `docs/api-contract.md` §3, §4 y §6 ya describen el 402 y `subscriptionRequired` (ADR
  0025). Solo se revisa que coincidan con lo implementado.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`).
- `pnpm --filter @sofiapp/api test`: suite completa, incluidos el inventario y el aislamiento.
- `packages/shared` compila (y se recompila si el workspace lo exige, como en HU-SAAS-06).
- `rg requireActiveTenant apps/` → sin resultados.
- Checklist de `docs/multi-tenancy.md` §9.
