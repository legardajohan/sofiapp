# HU-BILL-04 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que
> TODO esté en verde. Rama: `feat/HU-BILL-04`, que parte de `docs/ADR-0026` (ramas apiladas del plan
> 06). Código nuevo en inglés (regla 8); campos legados en el borde. Sin frontend.
> **Decisiones (2026-12-05):** se toman las recomendaciones de `spec.md`: no se cobra a un tenant
> `suspendido` (CA 14) y una fuente que sigue `PENDING` por 3DS responde `422` sin guardar (CA 6).

## Implementación

### Configuración y colas

- [x] `config/renewal-env.ts` (nuevo): `renewalEnvShape` (`RENEWAL_DAYS_BEFORE`,
      `RENEWAL_RETRY_AFTER_HOURS`, `LEGAL_RECURRING_URL`, `LEGAL_RECURRING_VERSION`,
      `RATE_LIMIT_PAYMENT_METHOD_MAX`) e `isRenewalRetryInsideWindow`. (CA 1)
- [x] `config/env.ts`: `...renewalEnvShape` y el refine del reintento (mensaje con el nombre de la
      variable, sin valores). (CA 1)
- [x] `config/rate-limits.ts`: `PAYMENT_METHOD_LIMIT` (claves `ventanaMs`/`prefijo`, las que ya usa el
      helper `crear` del limitador). (CA 5)
- [x] `config/queues.ts`: `SUBSCRIPTION_RENEWAL_*`, `RENEWAL_CHARGE_JOB_OPTS`,
      `subscriptionRenewalQueue`. (CA 10, 13) — Ajuste: `removeOnComplete: true` en los `charge`, para
      que un ciclo saltado (sin precio, pago manual pendiente) pueda reencolarse con el mismo `jobId`;
      la garantía de un cobro por ciclo es el índice único de `payments`.

### Proveedor de pagos

- [x] `wompi.http.client.ts`: `post()` con un solo intento; `400`/`422` → `AppError` 422 fijo; resto
      como `get`; log solo `{ ruta, status }`. (CA 2)
- [x] `wompi.signature.ts`: `expirationTime` opcional. (CA 2)
- [x] `payment-provider.interface.ts`: `PaymentSourceStatus`, `PaymentSourceAcceptance`,
      `ProviderPaymentSource`, `ChargePaymentSourceParams` y las tres operaciones (plan §2.2). (CA 2)
- [x] `wompi.payment-source.ts` (nuevo): esquemas Zod, `mapPaymentSourceStatus`, normalización de
      `public_data`, `brandFromBin`, `normalizeBrand`. (CA 2, 5)
- [x] `wompi.provider.ts`: `createPaymentSource`, `getPaymentSource`, `chargePaymentSource` (firma
      siempre, `payment_source_id` numérico, `installments: 1`, `recurrent`). (CA 2)
- [x] `stub-payment.provider.ts`: las tres operaciones deterministas + `setPaymentSourceStatus`,
      `setNextChargeOutcome`, `chargeCalls`. (CA 3–19)

### Backend — billing (types → model → validation → service → controller → routes)

- [x] **types** (`billing.types.ts`): tipos de plan §2.3; `IPayment.aceptaciones` opcional;
      `CrearPagoPendienteDTO` como unión; `ISubscription.renewalIssue`;
      `ITenantSubscriptionResponse.autoRenew|renewal`; `origin` en `IPaymentResponse` y el
      historial. (CA 3, 11, 16, 20)
- [x] **model** `payment-method.model.ts` (nuevo, `strict: 'throw'`, índices de plan §2.4). (CA 3, 4)
- [x] **model** `payment.model.ts`: `origin`, `renewalFor`, `renewalAttempt`, `paymentMethodId`,
      `aceptaciones` condicional, validador de coherencia de renovación, índice único parcial del
      ciclo. (CA 11, 13)
- [x] **model** `subscription.model.ts`: `renewalIssue`. (CA 16)
- [x] **validation** (`billing.validation.ts`): `savePaymentMethodSchema`, `autoRenewSchema`. (CA 5, 8)
- [x] **service** `billing-plan-price.ts` (nuevo): `resolvePlanPrice`; `createAttempt` lo usa sin
      cambiar sus mensajes. (CA 11, 16)
- [x] **service** `payment.service.ts`: `crearPagoPendiente` con la unión y los dos duplicados
      distinguibles. (CA 11, 13, 17)
- [x] **service** `payment-method.service.ts` (nuevo): `getPaymentMethodView`, `savePaymentMethod`
      (pasos 1–9 de plan §2.7, `sleep`/reloj inyectables), `removePaymentMethod`,
      `getActivePaymentMethod`. (CA 3–7, 22)
- [x] **service** `auto-renew.service.ts` (nuevo): `setAutoRenew` con transacción. (CA 8)
- [x] **service** `renewal.rules.ts` (nuevo): `decideRenewalAction`, `nextChargeAt`,
      `cardExpiresBefore`, `FAILED_PAYMENT_STATES`. (CA 10, 13, 15, 19, 20)
- [x] **service** `renewal.service.ts` (nuevo): `listRenewalCandidates` (única lectura sin
      `*Scoped`, solo `{ _id, tenantId }`, comentario a multi-tenancy §5 entrada 10),
      `sweepRenewals`, `chargeRenewal` (pasos 1–9 de plan §2.11), `getRenewalStatus`,
      `renewalJobId`. (CA 10–19, 22, 23)
- [x] **service** `billing-attempt.service.ts`: `409` ante renovación `PENDIENTE` antes de reutilizar,
      consultar o expirar. (CA 17)
- [x] **service** `subscription.service.ts`: `renewalIssue: null` en
      `activateSubscriptionFromPayment`. (CA 12, 16)
- [x] **service** `billing-subscription.service.ts`: `autoRenew` + `renewal`. (CA 20)
- [x] **mappers** (`billing.mappers.ts`): `origin ?? 'checkout'`, `toPaymentMethodResponse`. (CA 3, 20)
- [x] **middleware** `rate-limit.middleware.ts`: `createPaymentMethodLimiter` (clave = `tenantId` del
      token, prefijo de `PAYMENT_METHOD_LIMIT`, falla abierto). (CA 5)
- [x] **controller** (`billing.controller.ts`): `getPaymentMethodController`,
      `savePaymentMethodController` (`201`), `removePaymentMethodController` (`204`),
      `setAutoRenewController`. Sin `try/catch`; `tenantId` del token. (CA 3, 7, 8, 23)
- [x] **routes** (`billing.routes.ts`): las cuatro rutas con `base`, sin
      `requireCurrentSubscription`; el limitador entre `requirePrincipal` y `validate` en el `POST`.
      (CA 9)
- [x] `app.ts`: comprobar que no cambia (`/api/billing` ya montado).

### Worker

- [x] `workers/subscription-renewal.processor.ts` (nuevo): `processRenewalSweepJob` y
      `processRenewalChargeJob` (nunca lanza por negocio ni por el `POST`). (CA 10–19, 22)
- [x] `worker.ts`: `Worker` de `subscription-renewal` (`concurrency: 1`, despacho por `job.name`),
      añadido a `workers`; `upsertJobScheduler(RENEWAL_SWEEP_SCHEDULER_ID, { every: RENEWAL_SWEEP_EVERY_MS }, …)`.
      (CA 10)

### Docs

- [x] `docs/api-contract.md`: cuatro filas nuevas (plan §2.14); cambios en `subscription`,
      `payments`, `attempts`; lista de exentas (l. 36).
- [x] `docs/data-model.md`: `payments` — detalle del pago `renewal` (`expiraEn` +60 min,
      `intentadoPor` = `createdBy` de la tarjeta, sin `aceptaciones`, `fiscalData` vigente) y
      `aceptaciones` condicional; `renewalAttempt` 2 tras cualquier final no aprobado.
- [x] `docs/multi-tenancy.md` §5: entrada 10 (plan §2.15). (CA 23)
- [x] `docs/integrations/wompi.md`: §8 `RATE_LIMIT_PAYMENT_METHOD_MAX`; §9 `getPaymentSource` y la
      política de `POST`; §10 vector de firma sin expiración; §11 tercer limitador; §12 cerrar los ⚠️
      con plan §0 (queda ⚠️ el modo tokenización del Widget, el correo del cobro y el 3DS no-COF).
- [x] `docs/00-deploy.md`: `RENEWAL_DAYS_BEFORE`, `RENEWAL_RETRY_AFTER_HOURS`,
      `LEGAL_RECURRING_URL`, `LEGAL_RECURRING_VERSION`, `RATE_LIMIT_PAYMENT_METHOD_MAX`.
- [x] `docs/architecture.md`: cola `subscription-renewal` en el worker.
- [x] `apps/backend/CLAUDE.md`: lista de exentas (payment-method y auto-renew) y tercer uso del
      limitador entre `authorize` y `validate`.

## Tests

> `MongoMemoryReplSet` (transacciones), stub inyectado, reloj por `now`, `sleep` inyectado.

### Configuración y proveedor

- [x] `config/renewal-env.test.ts`: defaults; `0`, negativos, no enteros, fuera de rango y URL
      inválida fallan; `RENEWAL_RETRY_AFTER_HOURS = 72` con `RENEWAL_DAYS_BEFORE = 3` falla. (CA 1)
- [x] `wompi.http.client.test.ts`: `post` no reintenta con timeout, red, 429 ni 5xx (un solo
      `fetch`); `422` → `AppError` 422 sin cuerpo en el mensaje. (CA 2)
- [x] `wompi.signature.test.ts`: vector nuevo sin `expirationTime`. (CA 2)
- [x] `wompi.provider.test.ts`: cuerpo exacto de `POST /payment_sources` y de `POST /transactions`
      (incluidos `payment_source_id` numérico, `installments: 1`, `recurrent: true`, `signature`);
      header `Bearer`; `getPaymentSource` mapea `public_data` y deja `null` lo que falta; estado
      desconocido → `null`; token de otro entorno → 400 sin red. (CA 2, 5)
- [x] `wompi.payment-source.test.ts`: `brandFromBin` (4…, 51–55…, 2221–2720…, 34/37… → `null`). (CA 5)
- [x] `stub-payment.provider.test.ts`: tokens especiales y salidas de cobro configurables.

### `payment-method.service.test.ts`

- [x] Guardar: documento `active` con los campos de CA 3; sin `bin`, token, titular ni cuerpo de
      Wompi (inspección del documento crudo); el switch no cambia. (CA 3)
- [x] Reemplazo: la anterior `removed` con `removedAt`/`removedBy`; dos `savePaymentMethod`
      concurrentes → una sola activa, y el perdedor responde `409` o (si `withTransaction` lo reintenta
      tras el conflicto de escritura) reemplaza a la primera. El invariante es «nunca dos activas». (CA 4)
- [x] Versión no vigente → `409` sin llamadas al proveedor (espía). Amex → `422` sin documento.
      Proveedor `422` → `422` con el mensaje propio. (CA 5)
- [x] Fuente `PENDING` → `AVAILABLE` en la 2.ª consulta → guardada; `PENDING` → `DECLINED` → `422`;
      `PENDING` 10 s → `422` sin documento (con `sleep` falso). (CA 6)
- [x] Vista: tarjeta o `null`; `legal.wompi` `null` si `obtenerTokensAceptacion` lanza; nunca
      tokens. Borrar: `removed` + switch `false`; sin tarjeta → `404`. (CA 7)
- [x] Logs del guardado sin token, correo ni id de Wompi (espía sobre `logger`). (CA 22)

### `auto-renew.service.test.ts`

- [x] Encender sin tarjeta, con `sin_plan` o sin perfil fiscal → `409`; con todo → `true` y la
      respuesta con `autoRenew: true`. Apagar siempre. (CA 8)
- [x] `Promise.all([removePaymentMethod, setAutoRenew(true)])` repetido N veces → nunca switch
      `true` sin tarjeta activa. (CA 8)

### `billing-payment-method.routes.test.ts`

- [x] `403` para admin no principal y superadmin en las cuatro rutas; tenant bloqueado → sin `402`.
      (CA 9)
- [x] `POST` con clave extra o sin `cardToken` → `400`; el `429` tras
      `RATE_LIMIT_PAYMENT_METHOD_MAX` con la clave del token; `201`, `204`, `200` felices. (CA 5, 7, 8)
- [x] `app.gating-inventory.test.ts`: las cuatro rutas en la lista de exentas. (CA 9)

### `renewal.rules.test.ts`

- [x] Tabla de `decideRenewalAction`: fuera de ventana, switch apagado, `vencida`, vigencia pasada,
      `PENDIENTE`, `APROBADO`, sin intentos, intento 1 fallido antes y después de las 24 h (cada uno
      de `RECHAZADO`/`ERROR`/`EXPIRADO`/`ANULADO`), intento 2 fallido. (CA 10, 13, 15, 19)
- [x] `cardExpiresBefore`: mismo mes, mes anterior, `null`; `nextChargeAt`. (CA 20)

### `renewal.service.test.ts`

- [x] Barrido: solo encola las candidatas de CA 10; `jobId` sin `:`; lecturas globales con solo
      `_id` y `tenantId`. (CA 10)
- [x] Cobro: pago con todos los campos de CA 11 (plan cambia de precio después de la compra
      original → cobra el precio **actual**); `chargeCalls` con referencia, monto y
      `providerPaymentSourceId` correctos. (CA 11)
- [x] Aprobado por `processPaymentEventJob` (evento firmado del stub) → `APROBADO`, vigencia sumada
      desde `vigenciaHasta`, `ultimoPagoId`, `renewalIssue: null`, factura `pending_issue`. Ídem por
      la respuesta síncrona del `POST` y por la conciliación. (CA 12)
- [x] Dos `chargeRenewal` del mismo ciclo/intento a la vez → un pago y una llamada. (CA 13)
- [x] Tenant `suspendido` → sin pago ni llamada. (CA 14)
- [x] Rechazado → antes de 24 h nada; después intento 2 con referencia nueva; segundo rechazo →
      ningún tercero; switch encendido. (CA 15)
- [x] Plan inactivo / sin precio → sin pago ni llamada, `renewalIssue` con el código;
      `detectedAt` estable en el segundo barrido; se limpia al crear un cobro y al aprobar un pago
      manual. (CA 16)
- [x] Pendiente manual → `blocked_by_pending`, sin llamada; en la siguiente pasada cobra. `createAttempt`
      con renovación `PENDIENTE` → `409` y el pago de renovación intacto. (CA 17)
- [x] `chargePaymentSource` lanza (timeout, 422) → pago `PENDIENTE`, sin segundo `POST`, el job no
      lanza; conciliación tras `expiraEn` → `EXPIRADO` → el reintento se habilita. (CA 18)
- [x] Cobro `PENDING` → `providerTransactionId` guardado; barridos posteriores no crean intento; la
      conciliación no lo expira. (CA 19)
- [x] `getRenewalStatus`: `nextChargeAt`, `nextChargeAmountCop` string, `inProgress`, `lastFailure`
      con y sin `retryAt`, `issue`, `cardExpiresBeforeNextCharge` con y sin vencimiento. Historial con
      `origin` y pagos viejos como `checkout`. (CA 20)
- [x] Webhook: `transaction.updated` de renovación aplicado; `nequi_token.updated` sigue como no
      soportado. (CA 21)
- [x] Logs del barrido y del cobro sin correo, token ni datos fiscales. (CA 22)

### `renewal.isolation.test.ts`

- [x] A sin tarjeta y B con tarjeta, ambos candidatos → no se cobra a A con la tarjeta de B; B se
      cobra con la suya. (CA 23)
- [x] El pago, el `renewalIssue` y la factura de A no tocan datos de B (y viceversa). (CA 23)
- [x] Endpoints: el token de A no ve, borra ni reemplaza la tarjeta de B; `PATCH` de A no enciende el
      switch de B. (CA 23)
- [x] Espía sobre `*Scoped`: cada relectura y escritura del barrido usa el `tenantId` de su fila.
      (CA 23)

### Regresión

- [x] Tests de HT-PAY-01/02/03/05, HU-BILL-02/03/07/08/10 en verde (en especial
      `billing-attempt.service.test.ts`, `payment.aplicacion.test.ts`, `reconciliation.*`,
      `wompi-webhook.*`). (CA 24)

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` en verde. (CA 24)
- [x] `pnpm --filter @sofiapp/api test` en verde, incluidos aislamiento e inventario. (CA 23, 24)
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: única lectura sin `*Scoped` en
      `listRenewalCandidates`, documentada en §5; `payment_methods` con `tenantId` requerido e
      indexado; rutas nuevas exentas listadas; test de aislamiento añadido.
- [x] Revisión manual: ningún log ni respuesta con token, correo, `bin`, titular, llaves o cuerpo de
      Wompi. (CA 22)
- [ ] Opcional: prueba de contrato en sandbox (plan §4) y resultado en `wompi.md` §12.
- [x] `git status` sin capturas `*.png`/`*.jpg` sueltas.

## Definición de "hecho"

- El principal puede guardar, ver y borrar una tarjeta sin que el número pase por SofiApp, y
  encender el switch solo con tarjeta.
- Tres días antes de vencer se cobra una vez el mismo plan y periodo al precio actual; aprobado,
  activa y factura por el camino de siempre; rechazado, un solo reintento; sin precio, no cobra y lo
  anota.
- `GET /api/billing/subscription` da a HU-BILL-12 todo lo que necesita para avisar.
- Todos los criterios de `spec.md` en verde; `spec.md` pasa a `**Estado:** implementado` al cerrar
  `/sdd-implement`.
