# HU-BILL-04 — Backend del cobro automático: tarjeta guardada, switch y barrido de renovación (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Es la spec 1 de la cadena `docs/plans/06-cobro-automatico-ingresos-y-produccion.md`
> (§2 D2–D9, §4 HU-BILL-04, §6 preguntas 2 y 3). La rige el
> [ADR 0026](../../adr/0026-cobro-automatico-con-fuente-de-pago.md), que manda sobre este documento,
> y `docs/integrations/wompi.md` §12. Solo backend: la UI es HU-BILL-12, la spec siguiente.

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que esta spec define va en inglés: colección
> `payment_methods` y sus campos, `payments.origin|renewalFor|renewalAttempt|paymentMethodId`,
> `subscriptions.renewalIssue`, rutas, claves JSON, cola `subscription-renewal`, variables de
> entorno, comentarios y tests. Los campos legados (`estado`, `periodo`, `vigenciaHasta`,
> `renovacionAutomatica`, `expiraEn`, `intentadoPor`, `aceptaciones`, `PENDIENTE`, `activa`…) se leen
> y escriben tal cual, **solo en el borde**; no se renombran aquí. Los `message` de `AppError`, en
> español.

## Historia

> Como **usuario principal** de una empresa quiero guardar una tarjeta y encender el «Cobro
> automático», para que mi plan se renueve solo antes de vencer y mi equipo no se quede bloqueado
> por olvidar el pago. Como **plataforma** quiero que ese cobro pase por el mismo camino de
> confirmación que cualquier pago, que nunca se cobre dos veces el mismo ciclo y que el número de la
> tarjeta nunca toque SofiApp.

## Objetivo

Hoy SofiApp solo cobra con el Widget de Wompi, con el principal presente. El campo
`subscriptions.renovacionAutomatica` existe desde HT-PAY-04, pero nada lo usa. Esta spec:

1. Amplía `IPaymentProvider` (`wompi` y `stub`) con la **fuente de pago** de Wompi: crearla,
   consultarla y cobrar con ella. Los `POST` nacen **sin reintento** (política de HT-PAY-01).
2. Crea la colección **`payment_methods`** (*scoped*, una activa por tenant) y los endpoints para
   guardar, leer y borrar la tarjeta, con las aceptaciones de Wompi y la **autorización de cobro
   recurrente** de SofiApp (ADR 0026 §3–§4).
3. Expone el **switch** (`renovacionAutomatica`) con `PATCH /api/billing/subscription/auto-renew`:
   409 sin tarjeta, y borrar la tarjeta lo apaga en la misma transacción (ADR 0026 §5).
4. Añade el **barrido de renovación** en el worker (cola `subscription-renewal`): 3 días antes de
   `vigenciaHasta` crea un pago `PENDIENTE` `origin: 'renewal'` por el mismo plan y periodo, al
   precio actual, y lo cobra con la tarjeta. Un solo cobro por ciclo, un solo reintento a las 24 h, y
   sin precio o con el plan inactivo no cobra y lo deja anotado (ADR 0026 §6–§9).
5. Confirma la renovación **por el camino de siempre** (`aplicarTransaccionProveedor`: webhook,
   conciliación, consulta). Al aprobarse, la vigencia se suma desde `vigenciaHasta` y nace la
   factura `pending_issue`, sin código propio de activación.
6. Expone en `GET /api/billing/subscription` el estado de la renovación (próximo cobro y monto,
   cobro en curso, último fallo, `renewalIssue`, tarjeta que vence antes del próximo cobro), y en el
   historial de pagos el `origin`. Es lo que consume HU-BILL-12.
7. Cierra contra la documentación de Wompi (verificada el 2026-12-04) los ⚠️ que el ADR 0026 dejó a
   esta spec, y registra el barrido cross-tenant en `docs/multi-tenancy.md` §5.

## Alcance

**Incluye:**

- **Proveedor de pagos** (`integrations/payments/`):
  - `createPaymentSource(token, customerEmail, acceptance)` → `POST /v1/payment_sources` (llave
    privada, `type: CARD`, `token`, `customer_email`, `acceptance_token`, `accept_personal_auth`).
  - `getPaymentSource(id)` → `GET /v1/payment_sources/{id}` (lectura con la política de reintentos
    de `GET`): estado y `public_data` (`bin`, `last_four`, `exp_month`, `exp_year`).
  - `chargePaymentSource({ paymentSourceId, reference, amountInCents, currency, customerEmail,
    recurrent })` → `POST /v1/transactions` con `payment_source_id`, `payment_method.installments: 1`,
    `recurrent: true` y **siempre** la firma de integridad (sin `expirationTime`).
  - El cliente HTTP gana `post` **sin reintento**. Un `400`/`422` de Wompi se traduce a `AppError`
    `422` con mensaje fijo (nunca el cuerpo de Wompi).
  - El stub implementa las tres operaciones de forma determinista (aprobada, rechazada, `PENDING`).
- **Tarjeta guardada** (`payment_methods`, ADR 0026 §4 y `docs/data-model.md`):
  - `POST /api/billing/payment-method` — body estricto `{ cardToken, recurringAuthorizationVersion }`.
    Valida la versión contra `LEGAL_RECURRING_VERSION` (409 si no es la vigente) y el prefijo del
    token contra `WOMPI_ENV`. Obtiene los tokens de Wompi con `obtenerTokensAceptacion()`, crea la
    fuente con el correo del usuario principal, espera a que quede `AVAILABLE` (consulta cada 2 s,
    como máximo 10 s, si nace `PENDING`), lee `public_data`, deriva la marca del `bin` y solo admite
    Visa y Mastercard. En **una transacción** marca `removed` la tarjeta activa anterior y guarda la
    nueva con sus aceptaciones (versión recurrente, fecha, IP de `req.ip`, los dos tokens de Wompi) y
    `createdBy`. No toca el switch. `201` con la tarjeta.
  - `GET /api/billing/payment-method` — la tarjeta activa (`brand`, `last4`, `expMonth`, `expYear`,
    `createdAt`) o `null`, más los documentos legales que la UI muestra antes de guardar: la
    autorización recurrente (`LEGAL_RECURRING_URL`, `LEGAL_RECURRING_VERSION`) y los dos `permalink`
    de Wompi (o `null` si Wompi no responde, sin romper la lectura de la tarjeta).
  - `DELETE /api/billing/payment-method` — borrado **lógico** (`removed`, `removedAt`,
    `removedBy`) y `renovacionAutomatica: false` en la **misma transacción**. `204`; `404` si no hay
    tarjeta activa.
  - Limitador del `POST` por `tenantId` del token, con el store Redis de HT-PAY-05
    (`RATE_LIMIT_PAYMENT_METHOD_MAX`, 5 por 10 min), entre `requirePrincipal` y `validate`.
- **Switch** — `PATCH /api/billing/subscription/auto-renew` con `{ enabled }` (estricto):
  - `enabled: true` → `409` sin tarjeta activa, sin plan contratado (`sin_plan`) o sin perfil fiscal
    completo (la factura de la renovación lo necesita). Comprueba la tarjeta y escribe el switch en
    una transacción, para que una carrera con `DELETE` nunca deje el switch encendido sin tarjeta.
  - `enabled: false` → siempre se puede.
  - Responde la suscripción con la forma de `GET /api/billing/subscription`.
- **Rutas:** las cuatro en `billing.routes.ts`, solo principal (`base` actual) y **sin
  `requireCurrentSubscription`** (ADR 0026 §10, que amplía la lista de ADR 0025 §3). Entran al
  inventario de `app.gating-inventory.test.ts`.
- **Pagos** (`payments`, `docs/data-model.md`):
  - Campos nuevos `origin` (`checkout` | `renewal`, default `checkout`; los anteriores se leen como
    `checkout`), `renewalFor`, `renewalAttempt` (`1` | `2`) y `paymentMethodId`.
  - Índice único parcial `{ tenantId, renewalFor, renewalAttempt }` sobre `origin: 'renewal'`.
  - **Detalle del pago de renovación** (lo que el ADR 0026 dejó a esta spec):
    - `expiraEn` = creación + **60 min** (`RENEWAL_PAYMENT_TTL_MINUTES`, constante). Si el `POST` a
      Wompi falló sin dejar transacción, la conciliación de HT-PAY-03 lo expira por la regla de
      siempre; un `PENDING` de Wompi nunca se expira.
    - `intentadoPor` = `createdBy` de la tarjeta con la que se cobra.
    - `aceptaciones` **ausente**: el pago de renovación no vuelve a pedir aceptaciones; se apoya en
      las de la tarjeta (`paymentMethodId` → `payment_methods.acceptance`), como dice el ADR 0026.
      El esquema pasa a exigir `aceptaciones` solo cuando `origin` no es `renewal`.
    - `fiscalData` = copia del perfil fiscal vigente al crear el pago (como el `checkout`).
  - El historial (`GET /api/billing/payments`) expone `origin` en cada fila.
  - Un intento manual (`POST /api/billing/attempts`) **nunca reutiliza ni expira** un pago de
    renovación `PENDIENTE`: responde `409` («Estamos procesando el cobro automático de tu plan»).
- **Suscripción:** campo `renewalIssue` (`{ code: 'price_missing' | 'plan_inactive', detectedAt }` |
  `null`). Se limpia al crear un cobro de renovación y al aprobarse un pago de la suscripción (en
  `activateSubscriptionFromPayment`, misma transacción).
- **Barrido de renovación** (worker, ADR 0020 y 0026 §6–§9):
  - Cola `subscription-renewal`, scheduler con `upsertJobScheduler` cada 60 min (constante). El job
    `sweep` lee cross-tenant las suscripciones `activa` con `renovacionAutomatica: true` y
    `now < vigenciaHasta ≤ now + RENEWAL_DAYS_BEFORE días`, proyectando solo `{ _id, tenantId }`.
  - Por cada una decide con una función pura qué toca en el ciclo (`renewalFor` = `vigenciaHasta`):
    primer cobro, reintento, en curso, esperando el reintento, agotado o ya pagado. Si toca cobrar,
    encola un job `charge` con `jobId` `renewal-<subscriptionId>-<renewalFor ms>-<attempt>` y
    `attempts: 1` (sin reintento de BullMQ: es un cobro).
  - El job `charge` relee todo *scoped* y vuelve a decidir. Después:
    1. tenant `suspendido` → no cobra (ADR 0026 §6, **pendiente de decisión**, ver abajo);
    2. sin tarjeta activa → no cobra y lo registra;
    3. plan inactivo o sin precio para el periodo → no crea pago y anota `renewalIssue`;
    4. crea el pago `PENDIENTE` `origin: 'renewal'` (referencia nueva, monto del plan con
       `decimal.js`, snapshot de precio); un duplicado del índice del ciclo o del índice de un solo
       `PENDIENTE` termina sin cobrar;
    5. limpia `renewalIssue` y llama a `chargePaymentSource` con el `providerPaymentSourceId` de la
       tarjeta activa del **mismo** tenant;
    6. aplica la respuesta del `POST` con `aplicarTransaccionProveedor(..., 'consulta')`; un error
       del `POST` deja el pago `PENDIENTE` para la conciliación (sin reintentar el `POST`).
  - **Fallo** = el pago de renovación termina `RECHAZADO`, `ERROR`, `EXPIRADO` o `ANULADO`. Se
    reintenta **una vez** (`renewalAttempt: 2`, referencia nueva) cuando pasan
    `RENEWAL_RETRY_AFTER_HOURS` desde su `finalizadoEn`, si la suscripción sigue `activa` con la misma
    `vigenciaHasta`. Tras el segundo fallo no hay más intentos en el ciclo. El switch sigue
    encendido.
  - **Cobro `PENDING`** (3DS u otra espera de Wompi): el barrido lo trata como «en curso» y no crea
    otro intento. Lo cierran el webhook o la conciliación, que nunca expira un `PENDING`. Con 3RI
    (cobros iniciados por el comercio) no se espera desafío; si nunca se resuelve y la vigencia pasa,
    aplica el vencimiento de siempre.
- **Configuración** (`config/renewal-env.ts` + `env.ts`, Zod): `RENEWAL_DAYS_BEFORE` (int 1–15,
  default 3), `RENEWAL_RETRY_AFTER_HOURS` (int 1–72, default 24; debe ser menor que
  `RENEWAL_DAYS_BEFORE × 24`), `LEGAL_RECURRING_URL` (URL, default la landing `…/#terminos`),
  `LEGAL_RECURRING_VERSION` (default `2026-12`) y `RATE_LIMIT_PAYMENT_METHOD_MAX` (default 5).
- **Estado de la renovación** en `GET /api/billing/subscription`: `autoRenew` y un bloque `renewal`
  con `nextChargeAt`, `nextChargeAmountCop` (string, precio actual), `inProgress`, `lastFailure`
  (`{ attempt, failedAt, retryAt | null }`), `issue` y `cardExpiresBeforeNextCharge` (derivado de
  `expMonth`/`expYear`; `false` si Wompi no los dio).
- **Webhook:** no cambia. Wompi no emite eventos para fuentes de tarjeta (solo `transaction.updated`,
  `nequi_token.updated` y `bancolombia_transfer_token.updated`): la renovación se confirma con
  `transaction.updated`, y los otros dos siguen registrándose como no soportados.
- **Docs:** `docs/api-contract.md` (filas nuevas y cambios), `docs/data-model.md` (detalle del pago
  de renovación, `aceptaciones` condicional), `docs/multi-tenancy.md` §5 (entrada 10, barrido de
  renovación), `docs/integrations/wompi.md` §8, §9 y §12 (cerrar los ⚠️ con lo verificado),
  `docs/00-deploy.md` (variables), `docs/architecture.md` (cola nueva) y `apps/backend/CLAUDE.md`
  (lista de exentas).

**Fuera (y a dónde va):**

- Toda la UI: diálogo de la tarjeta con el Widget en modo tokenización, switch, avisos y CTA →
  **HU-BILL-12**. El backend solo recibe el token de un uso.
- El **desafío 3DS al crear la fuente** (`PENDING` que pide al titular): ver la decisión abajo.
- Otros medios como fuente (Nequi, PSE, Bancolombia), periodo de gracia, prueba gratuita,
  suspensión automática y correos (plan 06 §1).
- Cambiar plan o periodo desde el switch, bajar de plan, prorrateo y crédito (plan 06 §1).
- Pedir de nuevo la autorización recurrente a las tarjetas ya guardadas cuando cambie
  `LEGAL_RECURRING_VERSION` (ADR 0026 §3).
- Anular la fuente en Wompi al borrar la tarjeta: la documentación verificada no trae ese endpoint;
  el borrado es lógico en SofiApp y la fuente queda inservible sin la llave privada.
- Panel de ingresos (HU-SAAS-07) y salida a producción, incluida la activación del 3DS para fuentes
  con el equipo de fraude de Wompi (HT-PAY-06).
- Migrar a inglés los campos legados.

> **Decidido 2026-12-05 (tenant `suspendido`): no se cobra.** El ADR 0026 §6 dice que el barrido no cobra a un
> tenant `suspendido`, pero el plan 06 no lo dice. Esta spec lo diseña así (paso 1 del job
> `charge`, CA 14), coherente con ADR 0025 §2: un pago aprobado no levanta un `suspendido`, así que
> cobrarle sería cobrar por un servicio que no recibe. Si Johan decide cobrarle, se quita ese paso y
> el CA 14 se invierte; nada más cambia.

> **Decidido 2026-12-05 (fuente que queda `PENDING` por 3DS): `422` sin guardar (recomendación).** Si tras 10 s de consulta la
> fuente sigue `PENDING` (desafío 3DS que pide al titular), esta spec responde `422` («Tu banco pide
> una verificación adicional que aún no admitimos. Prueba con otra tarjeta») y **no** guarda nada
> (CA 6). La alternativa es guardarla como `pending` y devolver los datos del desafío para que
> HU-BILL-12 lo muestre, lo que añade un estado a `payment_methods` y un contrato que hoy no se puede
> verificar (la forma de `three_ds_method_data` no está confirmada en sandbox y el 3DS para fuentes
> aún no está activado en la cuenta). Recomendación: la primera, con una spec propia para el desafío
> cuando HT-PAY-06 active el 3DS.

## Criterios de aceptación

1. **Configuración.** Sin variables, `RENEWAL_DAYS_BEFORE = 3`, `RENEWAL_RETRY_AFTER_HOURS = 24`,
   `LEGAL_RECURRING_VERSION = '2026-12'`, `LEGAL_RECURRING_URL` = la landing y
   `RATE_LIMIT_PAYMENT_METHOD_MAX = 5`. Valores fuera de rango, no enteros, una URL inválida o un
   reintento ≥ `RENEWAL_DAYS_BEFORE × 24` horas hacen fallar el arranque (Zod).
2. **Proveedor Wompi.** `createPaymentSource` envía `type: 'CARD'`, `token`, `customer_email`,
   `acceptance_token` y `accept_personal_auth` con `Bearer` de la llave privada; `chargePaymentSource`
   envía `amount_in_cents`, `currency`, `reference`, `customer_email`, `payment_source_id` numérico,
   `payment_method: { installments: 1 }`, `recurrent: true` y `signature` =
   `SHA256(reference + amountInCents + currency + integritySecret)`. Ninguno de los dos `POST` se
   reintenta ante timeout, red, 429 o 5xx; un `400`/`422` sale como `AppError` 422 con mensaje fijo.
   `getPaymentSource` mapea `bin`, `last_four`, `exp_month` y `exp_year` (`null` si faltan) y un
   estado desconocido como `null`. Ningún mensaje ni log incluye llaves, el token, el correo ni el
   cuerpo de Wompi.
3. **Guardar tarjeta.** Con versión vigente y un token válido, `POST /api/billing/payment-method`
   crea la fuente, guarda una `payment_method` `active` con `providerPaymentSourceId`, `brand`
   derivada del `bin`, `last4`, `expMonth`/`expYear`, `acceptance` (`recurringVersion`,
   `acceptedAt`, `ip`, los dos tokens de Wompi) y `createdBy`, y responde `201` con
   `{ id, brand, last4, expMonth, expYear, createdAt }`. El documento **no** contiene el token de la
   tarjeta, el `bin`, el titular ni el cuerpo de Wompi. El switch no cambia.
4. **Reemplazo.** Guardar una segunda tarjeta deja la anterior `removed` (con `removedAt` y
   `removedBy`) y la nueva `active`, en una transacción: nunca hay dos activas (índice único
   parcial), tampoco con dos `POST` concurrentes (el perdedor responde `409`, o, si la transacción
   se reintenta tras el conflicto de escritura, reemplaza a la primera: en ambos casos queda una sola activa).
5. **Validaciones del `POST`.** Versión recurrente distinta de la vigente → `409` sin llamar a Wompi.
   Body con claves extra, sin `cardToken` o con un token de otro entorno (`tok_prod_` en sandbox) →
   `400` sin llamar a Wompi. Tarjeta que no es Visa ni Mastercard → `422` y no se guarda. Wompi
   rechaza el token → `422`. Más de `RATE_LIMIT_PAYMENT_METHOD_MAX` intentos en 10 min del mismo
   tenant → `429`.
6. **Fuente `PENDING`.** Si la fuente nace `PENDING`, se consulta cada 2 s: `AVAILABLE` → se guarda
   (CA 3); `DECLINED`, `ERROR` o `VOIDED` → `422`; sigue `PENDING` a los 10 s → `422` y no se guarda
   (decidido 2026-12-05).
7. **Leer y borrar.** `GET /api/billing/payment-method` devuelve la tarjeta activa o `null`, y los
   documentos `recurring: { url, version }` y `wompi: { termsUrl, personalDataUrl }` (`wompi: null` si
   Wompi falla, con `200`). `DELETE` deja la tarjeta `removed` y `renovacionAutomatica: false` en la
   misma transacción → `204`; sin tarjeta activa → `404`.
8. **Switch.** `PATCH /api/billing/subscription/auto-renew` con `{ enabled: true }` responde `409` sin
   tarjeta activa, con la suscripción `sin_plan` o sin perfil fiscal completo; con todo en orden deja
   `renovacionAutomatica: true` y responde la suscripción. `{ enabled: false }` siempre la apaga.
   Ejecutados a la vez `DELETE` de la tarjeta y `PATCH` de encendido, el resultado final nunca es
   «switch encendido sin tarjeta activa».
9. **Solo el principal, exento del bloqueo.** Las cuatro rutas responden `403` a un admin no
   principal y al superadmin, y responden normalmente a un tenant bloqueado (sin `402`). El
   inventario de `app.gating-inventory.test.ts` las incluye como exentas.
10. **Barrido: a quién toma.** Solo suscripciones `activa`, con el switch encendido y
    `vigenciaHasta` dentro de los próximos `RENEWAL_DAYS_BEFORE` días; una con la vigencia más lejos,
    con el switch apagado, `vencida`, `sin_plan` o con `vigenciaHasta` ya pasada no genera cobro. La
    lectura global devuelve solo `{ _id, tenantId }`.
11. **Cobro de renovación.** Para una candidata, se crea un `payment` `PENDIENTE` con
    `origin: 'renewal'`, `renewalFor` = `vigenciaHasta`, `renewalAttempt: 1`, `paymentMethodId` de la
    tarjeta activa, el **mismo** `planId` y `periodo` de la suscripción, `planVersion` y `precio` del
    plan **actual**, `amountInCents` calculado del precio del plan (nunca de un cliente),
    `intentadoPor` = `createdBy` de la tarjeta, `fiscalData` = perfil vigente, sin `aceptaciones`,
    `expiraEn` = creación + 60 min; y se llama a `chargePaymentSource` con su referencia, su monto y
    el `providerPaymentSourceId` de esa tarjeta.
12. **Aprobado = camino de siempre.** Un `transaction.updated` `APPROVED` (o la conciliación, o la
    respuesta del `POST`) de un pago de renovación lo deja `APROBADO` por
    `aplicarTransaccionProveedor`; la suscripción queda con `vigenciaHasta` = anterior + meses del
    periodo (sumado desde `vigenciaHasta`, ADR 0023 §6), `ultimoPagoId` = ese pago y
    `renewalIssue: null`, y nace la factura `pending_issue`. No hay otra llamada a la activación.
13. **Un solo cobro por ciclo.** Dos jobs `charge` del mismo ciclo e intento ejecutados a la vez (o
    dos barridos solapados) crean **un** pago y llaman **una** vez a `chargePaymentSource`. Un ciclo
    con un pago de renovación `PENDIENTE` o `APROBADO` no genera otro.
14. **Tenant `suspendido`.** Una suscripción candidata de un tenant `suspendido` no genera pago ni
    llamada a Wompi (decidido 2026-12-05).
15. **Reintento único.** Si el intento 1 termina `RECHAZADO`, `ERROR`, `EXPIRADO` o `ANULADO`, antes de
    `finalizadoEn + RENEWAL_RETRY_AFTER_HOURS` no se cobra de nuevo; después se crea el intento 2 con
    referencia nueva y se cobra una vez. Si el intento 2 también falla, ningún barrido posterior crea
    un tercero para ese ciclo. El switch sigue encendido en todos los casos.
16. **Sin precio o plan inactivo.** Si el plan de la suscripción está inactivo o no tiene precio para
    su periodo, no se crea pago ni se llama a Wompi, y la suscripción guarda
    `renewalIssue: { code: 'plan_inactive' | 'price_missing', detectedAt }` (un barrido posterior con
    el mismo motivo no cambia `detectedAt`). Al crearse un cobro de renovación, o al aprobarse un pago
    de la suscripción, `renewalIssue` vuelve a `null`.
17. **Convivencia con el pago manual.** Si hay un intento manual `PENDIENTE`, el barrido no cobra en
    esa pasada y lo intenta en la siguiente. Si hay un pago de renovación `PENDIENTE`,
    `POST /api/billing/attempts` responde `409` sin reutilizarlo, expirarlo ni firmar un checkout con
    su referencia.
18. **Error al cobrar.** Si `chargePaymentSource` falla (timeout, red, 5xx o 422), el pago queda
    `PENDIENTE`, el job no reintenta el `POST` y no lanza; la conciliación lo resuelve (lo aplica si
    Wompi tiene la transacción o lo expira tras `expiraEn`), y ese `EXPIRADO` cuenta como fallo para
    el reintento.
19. **Cobro `PENDING`.** Si la transacción queda `PENDING`, el pago sigue `PENDIENTE` con
    `providerTransactionId`; mientras tanto ningún barrido crea otro intento del ciclo y la
    conciliación no lo expira.
20. **Estado de la renovación.** `GET /api/billing/subscription` devuelve `autoRenew` y `renewal`:
    `nextChargeAt` = `vigenciaHasta − RENEWAL_DAYS_BEFORE` días (o `null` si el switch está apagado o
    la suscripción no está `activa`), `nextChargeAmountCop` = precio actual del plan para el periodo
    (string, `null` si hay `issue`), `inProgress`, `lastFailure` con `retryAt` (o `null` si ya no hay
    reintento), `issue` y `cardExpiresBeforeNextCharge` (`true` solo si la tarjeta activa tiene
    `expMonth`/`expYear` y su último día es anterior a `nextChargeAt`). El historial de pagos
    incluye `origin` y los pagos anteriores a esta spec salen como `checkout`.
21. **Webhook sin cambios.** El `transaction.updated` de un pago de renovación se procesa igual que
    el de un `checkout` (resuelve el tenant por la referencia); cualquier otro evento sigue
    registrándose como no soportado.
22. **Logs sin PII.** Barrido y cobros registran solo `tenantId`, `subscriptionId`, `paymentId`,
    `reference`, intento y motivo; nunca el token de la tarjeta, el correo, datos fiscales ni el
    cuerpo de Wompi.
23. **Aislamiento multi-tenant.** Con los tenants A y B: A nunca lee, borra ni ve la tarjeta de B por
    ningún endpoint; el cobro de renovación de A usa solo la tarjeta activa de A (si A no tiene
    tarjeta, no se cobra aunque B tenga una) y su pago, su `renewalIssue` y su factura solo tocan
    datos de A. El `tenantId` sale siempre del token en los endpoints y de la fila propia en el
    barrido; toda relectura y escritura va por `*Scoped`. La excepción del barrido queda en
    `docs/multi-tenancy.md` §5.
24. **Calidad.** `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) y
    `pnpm --filter @sofiapp/api test` en verde, incluidos los tests de aislamiento y de inventario.

## Dependencias

- **Requiere (ya en la rama apilada):** HT-PAY-04 (modelos `payments`/`subscriptions`, máquina de
  estados, referencia, `decimal.js`), HT-PAY-01 (`IPaymentProvider`, cliente HTTP, firma, stub,
  validación de llaves), HT-PAY-02 (webhook, `aplicarTransaccionProveedor`), HT-PAY-03
  (conciliación y expiración de `PENDIENTE`), HT-PAY-05 (store Redis de los limitadores, `req.ip`
  confiable), HU-BILL-03 (activación en la misma transacción que la aprobación, suma desde
  `vigenciaHasta`), HU-BILL-07 (factura `pending_issue` en el mismo enganche), HU-BILL-08 (catálogo,
  perfil fiscal, `createAttempt`), HU-BILL-10 (lista de exentas y test de inventario). ADR 0005,
  0020, 0021, 0022, 0023, 0024, 0025 y **0026**.
- **Habilita:** HU-BILL-12 (UI de Facturación para el cobro automático), HU-SAAS-07 (el panel de
  ingresos distingue `origin`) y las pruebas de renovación del checklist de HT-PAY-06.
