# HT-PAY-03 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que
> TODO esté en verde. Rama: `feat/HT-PAY-03`, que parte de `feat/HU-BILL-03` (la activación debe
> estar implementada antes: esta spec la usa y no la toca). Código nuevo en inglés (regla 8); campos
> legados en el borde. Sin frontend ni endpoints.

## Implementación

### Configuración y colas

- [x] `config/reconcile-env.ts` (nuevo): `reconcileEnvShape` con
      `PAYMENTS_RECONCILE_EVERY_MINUTES` (int, 1–60, default 5) y
      `PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES` (int, 1–1440, default 15). Comentarios en inglés.
      (CA 1)
- [x] `config/env.ts`: incorporar `...reconcileEnvShape` en `EnvSchema`. (CA 1)
- [x] `config/queues.ts`: `PAYMENTS_RECONCILE_QUEUE_NAME = 'payments-reconcile'`,
      `PAYMENTS_RECONCILE_JOB = 'reconcile'`, `PAYMENTS_RECONCILE_SCHEDULER_ID = 'payments-reconcile'`,
      `paymentsReconcileQueue`; corregir el comentario de `payments` («HT-PAY-03 le agregará la
      conciliación» → la conciliación tiene cola propia, D6). (CA 2)

### Backend — billing (types → model → service)

- [x] **types** (`billing.types.ts`): `IReconcileCandidate`, `PendingReconcileOutcome`,
      `IPendingReconcileSummary`, `ILapsedSummary`, `IReconcileSummary`, `ReconcileDeps` (plan §2.3).
      (CA 3–12)
- [x] **model** (`subscription.model.ts`): índice `{ estado: 1, vigenciaHasta: 1 }` con el comentario
      de barrido cross-tenant (plan §2.6). (CA 11, 14)
- [x] **service** (`reconciliation.service.ts`, nuevo):
  - [x] `listPendingCandidates` y `listLapsedSubscriptions` (internas): las **únicas** lecturas sin
        `*Scoped`, con `.select({ _id: 1, tenantId: 1 })`, `sort _id`, `limit` y `_id > afterId`;
        comentario que remite a `docs/multi-tenancy.md` §5 entrada 9. (CA 10, 14)
  - [x] `reconcilePendingPayment(tenantId, paymentId, { provider, now })`: relectura scoped
        (`obtenerPago`), `buscarPorReferencia`, `aplicarTransaccionProveedor(..., 'conciliacion')` o
        `transicionarPago(..., 'EXPIRADO', { origen: 'conciliacion' })` según plan §2.4; nada de
        llamar a la activación directamente. (CA 3–7)
  - [x] `reconcilePendingPayments(deps)`: paginación por `_id`, secuencial, `try/catch` por
        elemento con `logger.warn` solo de ids/referencia, conteo del resumen. (CA 9, 10, 13)
  - [x] `markLapsedSubscriptions({ now, batchSize })`: `findOneAndUpdateScoped` condicional
        `{ _id, estado: 'activa', vigenciaHasta: { $lt: now } }` → `{ $set: { estado: 'vencida' } }`;
        `try/catch` por elemento; no toca `Tenant`. (CA 11, 12)
  - [x] `RECONCILE_BATCH_SIZE = 100` exportada.

### Worker

- [x] `workers/payments-reconcile.processor.ts` (nuevo): `processPaymentsReconcileJob(overrides?)`
      con `now` leído una vez, paso 1 y luego paso 2, log `info` de resumen solo si hubo cambios o
      fallos (plan §2.5). (CA 3–13)
- [x] `worker.ts`: `Worker` de `PAYMENTS_RECONCILE_QUEUE_NAME` con `concurrency: 1` (job desconocido
      → `warn`), añadido a `workers`; `paymentsReconcileQueue.upsertJobScheduler(
      PAYMENTS_RECONCILE_SCHEDULER_ID, { every: env.PAYMENTS_RECONCILE_EVERY_MINUTES * 60_000 },
      { name: PAYMENTS_RECONCILE_JOB, opts: { removeOnComplete: 100, removeOnFail: 100 } })` junto a
      los demás schedulers. (CA 2)
- [x] Comprobar que `app.ts` no cambia (no hay rutas nuevas).

### Docs

- [x] `docs/multi-tenancy.md` §5: entrada **9** «Barrido de conciliación de pagos (HT-PAY-03)» con el
      texto del plan §2.7. (CA 14)
- [x] `docs/data-model.md` § `subscriptions`: índice `{ estado: 1, vigenciaHasta: 1 }` (barrido de
      HT-PAY-03, cross-tenant); quitar la nota «Las escrituras llegan con HU-BILL-03… y HT-PAY-03…» o
      dejarla en pasado con quién escribe qué.
- [x] `docs/integrations/wompi.md`: §5 fila `EXPIRADO` (lo marca el barrido cuando `expiraEn` pasó y
      Wompi no tiene transacción; un `PENDING` de Wompi no se expira); §7 fila «Conciliación y
      expiración» con `reconciliation.service.ts` y la cola `payments-reconcile`.
- [x] `docs/00-deploy.md`: fila «Conciliación (HT-PAY-03)» con `PAYMENTS_RECONCILE_EVERY_MINUTES` y
      `PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES` (no obligatorias, defaults 5 y 15 min; la expiración
      sigue siendo `BILLING_CHECKOUT_TTL_MIN`).
- [x] `docs/architecture.md`: añadir `payments-reconcile` (y `payments` si falta) en la lista de
      colas del worker.

## Tests

> Reloj por inyección de `now`; proveedor por inyección del stub de HT-PAY-01 (`sembrarTransaccion`)
> o de un envoltorio que rechaza para una referencia concreta. Patrón de Mongo de los tests de
> billing existentes (`MongoMemoryReplSet`: la activación de HU-BILL-03 usa transacciones).

### `config/reconcile-env.test.ts`

- [x] Sin valores → 5 y 15. `'0'`, `'-1'`, `'2.5'`, `'abc'` → `safeParse` falla en cada variable.
      (CA 1)

### `features/billing/reconciliation.service.test.ts`

- [x] Pendiente de más de X min + transacción `APPROVED` correcta → pago `APROBADO`,
      `origenTransicion: 'conciliacion'`; suscripción `activa`, `ultimoPagoId` = pago; resultado
      `applied`. (CA 3)
- [x] `DECLINED` / `ERROR` / `VOIDED` → `RECHAZADO` / `ERROR` / `ANULADO`, `origenTransicion:
      'conciliacion'`, suscripción sin cambios. (CA 4)
- [x] Sin transacción y `expiraEn <= now` → `EXPIRADO`, `finalizadoEn`, `origenTransicion:
      'conciliacion'`; suscripción sin cambios; resultado `expired`. (CA 5)
- [x] Sin transacción, más de X min, `expiraEn` futuro → sigue `PENDIENTE`, `still_pending`. (CA 5, 7)
- [x] Transacción `PENDING` (PSE) con `expiraEn` vencido → sigue `PENDIENTE`, gana
      `providerTransactionId` y `metodo`; no se expira. (CA 6)
- [x] Pendiente de menos de X min y `expiraEn` futuro → no aparece como candidato; espía sobre
      `buscarPorReferencia` sin llamadas; documento intacto. (CA 7)
- [x] Pendiente con `expiraEn` vencido aunque tenga menos de X min (TTL < X) → candidato y se
      expira. (CA 5)
- [x] Monto distinto en Wompi → sigue `PENDIENTE`, resultado `unchanged`, no se expira. (CA 4)
- [x] **Carrera barrido vs webhook:** `Promise.all([reconcilePendingPayments(deps),
      processPaymentEventJob(evento del mismo APPROVED)])` → pago `APROBADO` una vez, un solo periodo
      (`vigenciaHasta` = desde + N meses una vez), `ultimoPagoId` = pago. (CA 8)
- [x] Webhook aplica primero, luego barrido → `skipped`, sin escrituras. Barrido expira y luego
      llega un `transicionarPago` de otro origen → no pisa el `EXPIRADO` (`rechazada`). (CA 8)
- [x] **Fallos aislados:** tres candidatos, el proveedor rechaza para el segundo → primero y tercero
      reconciliados, el segundo sigue `PENDIENTE`, `failed: 1`, la función no lanza; segunda pasada
      con el proveedor sano → el segundo se reconcilia. Ídem con `aplicarTransaccionProveedor` que
      lanza para uno (activación que aborta: el pago sigue `PENDIENTE`). (CA 9)
- [x] **Lotes:** `batchSize: 2` con 5 candidatos (algunos quedan `still_pending`) → los 5 consultados
      una sola vez cada uno, sin bucle infinito. (CA 10)
- [x] **`vencida`:** `activa` con `vigenciaHasta` pasada → `vencida` y conserva `planId`,
      `planVersion`, `periodo`, `vigenciaDesde`, `vigenciaHasta`, `origen`, `ultimoPagoId`; `activa`
      vigente, `sin_plan` y `vencida` → sin cambios; `Tenant.estado` (`prueba`, `activo`,
      `suspendido`) intacto en todos los casos. (CA 11)
- [x] **Carrera `vencida` vs activación:** la suscripción cambia a `activa` con vigencia futura entre
      la lista y la escritura (simular escribiendo antes de `markLapsedSubscriptions` con una lista
      ya obtenida, o con un `now` anterior) → sigue `activa`. Barrido primero y luego un pago
      aprobado → `activa` desde ahora. (CA 12)

### `features/billing/reconciliation.isolation.test.ts`

- [x] Tenants A y B, cada uno con su pendiente y su suscripción: el pendiente de A se aprueba en
      Wompi y el de B no ha vencido → tras el barrido, A `APROBADO` + suscripción de A `activa`; pago
      y suscripción de B **intactos** (ni creados ni modificados). (CA 14)
- [x] Suscripción de A vencida y de B vigente → solo A pasa a `vencida`. (CA 14)
- [x] Las dos lecturas globales devuelven objetos con **solo** las claves `_id` y `tenantId`. (CA 14)
- [x] Espía sobre `findOneAndUpdateScoped`/`findByIdScoped`: cada escritura y relectura del barrido
      usa el `tenantId` de su propia fila. (CA 14)

### `workers/payments-reconcile.processor.test.ts`

- [x] Sin overrides usa `env.PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES` y `getPaymentProvider()`;
      el mismo `now` para ambos pasos; paso 1 antes que paso 2 (un pendiente aprobado en la misma
      pasada no deja la suscripción `vencida`). (CA 1, 3, 11)
- [x] Un fallo por elemento no hace lanzar al job; el resumen refleja `failed`. (CA 9)
- [x] El log de resumen solo lleva conteos (espía sobre `logger.info`); el `warn` de fallo solo
      `tenantId`, `paymentId`, `reference` y `reason`. (CA 13)

### Regresión

- [x] Tests existentes de HT-PAY-02 (`payment.aplicacion.test.ts`, `payment-event.processor.test.ts`,
      `wompi-webhook.*`), HU-BILL-02 (`billing-attempt.service.test.ts`) y HU-BILL-03 en verde, sin
      tocar su código. (CA 15)

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` en verde. (CA 15)
- [x] `pnpm --filter @sofiapp/api test` en verde, incluido el aislamiento. (CA 14, 15)
- [x] Revisión de `worker.ts`: scheduler `payments-reconcile` con `upsertJobScheduler` y
      `every` en ms desde la variable en minutos. (CA 2)
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: las dos únicas lecturas sin `*Scoped` están en
      `reconciliation.service.ts`, proyectan solo `{ _id, tenantId }` y están documentadas en §5;
      toda escritura por `*Scoped`; sin rutas nuevas; test de aislamiento añadido.
- [x] Logs revisados: sin PII ni respuestas crudas de Wompi. (CA 13)
- [x] `git status` sin capturas `*.png`/`*.jpg` sueltas.

## Definición de "hecho"

- Un `PENDIENTE` sin evento se reconcilia solo en ≤ X + N minutos y, si Wompi lo aprobó, activa la
  suscripción por la misma función y transacción de HU-BILL-03 (y deja la factura vía su enganche
  cuando exista HU-BILL-07).
- Un checkout abandonado queda `EXPIRADO` tras su `expiraEn`; un PSE en curso no.
- Una suscripción `activa` con la vigencia pasada queda `vencida` sin tocar al tenant.
- El barrido cross-tenant está justificado y documentado en `docs/multi-tenancy.md` §5.
- Todos los criterios de `spec.md` en verde; `spec.md` pasa a `**Estado:** implementado` al cerrar
  `/sdd-implement`.
