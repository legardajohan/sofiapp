# HT-PAY-02 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que
> TODO esté en verde. Rama: `feat/HT-PAY-02`, creada **desde `develop`**. Es la primera de una pila de
> tres (HT-PAY-02 → HU-BILL-01 → HU-BILL-02) que se libera en **un solo PR a `develop`** desde
> `feat/HU-BILL-02`.

## Implementación

> Excepción al patrón de 6 archivos, como el webhook de Meta: no hay modelo nuevo y no hay
> `validation.ts`, porque la validación es el checksum.

### Backend

- [ ] `config/queues.ts`: `PAYMENTS_QUEUE_NAME`, `PAYMENT_EVENT_JOB`, `PAYMENT_EVENT_JOB_OPTS` y
      `paymentsQueue`. (CA 3)
- [ ] `billing.types.ts`: `WompiEventJobData`, `ResultadoAplicacion` y `AplicarTransaccionResult`.
- [ ] `payment-event.service.ts`: si hace falta, ampliar el resultado de `registrarEvento` con
      `procesado` y `resultado` para el caso `nuevo: false`, manteniendo sus tests. (CA 5)
- [ ] `payment.service.ts`: `completarDatosProveedor()` condicional (`estado: 'PENDIENTE'`,
      `providerTransactionId: null`). (CA 11)
- [ ] `payment.aplicacion.ts`: `aplicarTransaccionProveedor()` según el algoritmo del plan, con el
      comentario `// HU-BILL-03` en el punto de extensión. (CA 6–8, 11–13, 15)
- [ ] `wompi-webhook.service.ts`: `claveIdempotenciaEvento`, `jobIdEvento` y `recibirEventoWompi`
      (verificar → `AppError 401` → encolar). (CA 2–5)
- [ ] `wompi-webhook.controller.ts`: `recibirEventoWompiController` (lee `X-Event-Checksum` y
      responde `200`), sin try/catch. (CA 3)
- [ ] `wompi-webhook.routes.ts`: `POST /` con `express.json({ limit: '64kb' })` y un manejador local
      que convierte un JSON malformado en `401`. (CA 2)
- [ ] `workers/payment-event.processor.ts`: `processPaymentEventJob` (registrar → evento soportado →
      resolver tenant → re-consultar → comparar evento y API → aplicar → marcar). Los fallos de red
      relanzan. (CA 5, 9, 10, 13, 14)
- [ ] `worker.ts`: un `Worker` de `payments` con dispatch por `job.name`, agregado a `workers[]`.
- [ ] **Montaje en `app.ts`**:
      `app.use('/api/webhooks/wompi', crearLimitadorWebhookPagos(), wompiWebhookRoutes)` en el lugar
      del limitador actual, antes de `express.json()`. (CA 1)

### Documentación

- [ ] `docs/integrations/wompi.md` §4: flujo encolar → 200, clave de idempotencia, `jobId`, 401 sin
      detalle y 500 si Redis cae. §7: `payment.aplicacion.ts` y el processor. §10: prueba con el stub.
- [ ] `docs/api-contract.md`: la ruta del webhook y sus códigos (200, 401, 429, 500).

## Tests

- [ ] `wompi-webhook.routes.test.ts` (supertest sobre `app` + la cola simulada):
  - [ ] checksum alterado, cabecera distinta, sin `signature` o JSON malformado → `401`, sin `add` y
        sin escribir en `payment_events`. (CA 2)
  - [ ] evento firmado con el stub → `200`, un `add` con `name`, `jobId = wompi-<64 hex>` y datos sin
        `signature` ni campos extra. (CA 3, 16)
  - [ ] mismo evento con otro `timestamp` → mismo `jobId`. (CA 5)
  - [ ] `add` que lanza → `500`. (CA 4)
  - [ ] orden de montaje: la ruta queda antes de `express.json`, `cookieParser` y `csrfGuard`. (CA 1)
- [ ] `payment.aplicacion.test.ts` (Mongo Memory Server, patrón de `feedback-vitest-setup`):
  - [ ] APROBADO, RECHAZADO, ANULADO y ERROR desde PENDIENTE. (CA 6, 7)
  - [ ] monto distinto y moneda distinta → `monto_no_coincide`, el pago intacto. (CA 8)
  - [ ] PENDIENTE → `sin_cambio` y completa `providerTransactionId`/`metodo`. (CA 11)
  - [ ] ANULADO sobre APROBADO → `requiere_revision` + `logger.error`. (CA 12)
  - [ ] estado `null` → `error`. (CA 13)
  - [ ] ningún resultado escribe en `subscriptions` (punto de extensión de BILL-03). (CA 15)
- [ ] `payment-event.processor.test.ts` (stub del proveedor):
  - [ ] el mismo job dos veces → un documento en `payment_events` y una transición. (CA 5)
  - [ ] el evento dice APPROVED y la API DECLINED → `requiere_revision`, sin transición. (CA 9)
  - [ ] referencia inexistente y formato inválido → `referencia_desconocida`. (CA 10)
  - [ ] `consultarTransaccion` lanza un 504 → el processor lanza y `procesadoEn` queda `null`; el
        segundo intento con la API sana aplica una vez. (CA 14)
  - [ ] evento distinto de `transaction.updated` → `error`.
  - [ ] el logger simulado nunca recibe el checksum, `customer_email` ni el body. (CA 16)
- [ ] `wompi-webhook.isolation.test.ts`: pagos PENDIENTE en A y B con el mismo monto; un evento con la
      referencia de A → solo A cambia, B queda intacto en estado y en `providerTransactionId`. (CA 17)

## Verificación final

- [ ] `pnpm --filter @sofiapp/api typecheck` sin errores.
- [ ] `pnpm --filter @sofiapp/api test` en verde (la suite completa, incluidos los de webhook de Meta
      y de seguridad).
- [ ] Prueba a mano con el stub y `curl` (ver `plan.md` §Verificación).
- [ ] Checklist de PR de `docs/multi-tenancy.md` §9: el único acceso sin scope es
      `resolverTenantPorReferencia` (ADR 0022) y todo lo demás es `*Scoped`.
- [ ] `git status`: ninguna captura ni `.env` en el cambio.
- [ ] `spec.md` → `**Estado:** implementado`.

## Definición de "hecho"

Wompi puede notificar a `/api/webhooks/wompi`. Un evento falso nunca entra a la cola. Un evento
auténtico se procesa una sola vez aunque llegue repetido, y solo mueve el pago de **su** tenant, y solo
si la API de Wompi confirma el estado y el monto coincide con lo guardado. Existe una única función de
dominio para aplicar resultados de transacciones, lista para BILL-02, BILL-03 y PAY-03.
