# HT-PAY-02 — Webhook de eventos Wompi (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Es el cuarto paso de la pasarela (`docs/plans/01-pasarela.md`, orden 4): recibir los
> eventos `transaction.updated` de Wompi, autenticarlos, encolarlos y aplicar su resultado al pago
> guardado, con idempotencia y sin fugas entre tenants.

**Estado:** implementado

## Objetivo

Hoy el dominio de pagos existe (HT-PAY-04), el cliente Wompi sabe verificar un evento (HT-PAY-01) y
el limitador del webhook ya está montado en `/api/webhooks/wompi` (HT-PAY-05), pero **detrás no hay
ninguna ruta**: Wompi no tiene a quién avisar. Esta spec cierra ese hueco. Un evento auténtico llega,
se encola en una cola nueva `payments` y un worker lo concilia con el `payment` guardado. Lo hace
verificando monto, moneda y referencia (D4) y re-consultando la transacción en la API de Wompi antes
de mover el estado.

Deja además **una sola función de dominio** (`aplicarTransaccionProveedor`) que decide qué hacer con
el resultado de una transacción. La reutilizan el polling del retorno (HU-BILL-02), la conciliación
(HT-PAY-03) y la activación (HU-BILL-03), para que no haya dos caminos que muevan un pago.

## Alcance

Incluye:
- **`POST /api/webhooks/wompi`**: sin JWT y exento de CSRF (ya lo está por el prefijo `/api/webhooks/`
  en `csrfGuard`). Hereda el limitador montado por HT-PAY-05 y usa su propio `express.json`, porque
  se monta antes del parser global.
- **Autenticidad primero**: `getPaymentProvider().verificarEvento(body, X-Event-Checksum)`. Si no es
  válido → `401` y no se encola nada.
- **Cola `payments`** (BullMQ) con un job `wompi-event` y un `jobId` derivado de la clave de
  idempotencia. El job lleva **solo** el `EventoProveedor` ya verificado, nunca el cuerpo crudo.
- **Worker `processPaymentEventJob`**:
  1. registra el evento en `payment_events` (un duplicado es un no-op);
  2. resuelve el tenant por `reference` (ADR 0022);
  3. re-consulta la transacción con `consultarTransaccion`;
  4. aplica el resultado con `aplicarTransaccionProveedor`;
  5. marca el evento como procesado con su `resultado`.
- **`aplicarTransaccionProveedor(tenantId, paymentId, transaccion, origen)`**: verificación D4, mapa
  de estados, transición condicional y el caso `ANULADO` sobre `APROBADO` → `requiere_revision`
  (ADR 0021 §15).
- Documentación: `docs/integrations/wompi.md` (§4 webhook, §7 dónde se aplica) y `docs/api-contract.md`
  (la ruta y su contrato de respuesta).

Fuera de alcance (otros features):
- **Activar la suscripción** cuando el pago queda `APROBADO`, calcular la vigencia y congelar la
  fotografía financiera → **HU-BILL-03**. Aquí el pago pasa a `APROBADO` y se deja un punto de
  extensión documentado.
- Barrido de `PENDIENTE` viejos, `EXPIRADO` y `vencida` → **HT-PAY-03** (reutilizará
  `aplicarTransaccionProveedor` con `origen: 'conciliacion'`).
- Endpoints de billing del tenant y polling del retorno → **HU-BILL-02**.
- Eventos distintos de `transaction.updated` (por ejemplo, `nequi_token.updated` o los de payment
  sources de HU-BILL-04): se registran como `error` (evento no soportado) y no mueven nada.
- Panel de eventos para el superadmin, alertas o correos.

## Decisiones de esta spec

1. **Stack y orden de entrega.** HT-PAY-02 sale de `develop`. HU-BILL-01 sale de `feat/HT-PAY-02` y
   HU-BILL-02 sale de `feat/HU-BILL-01`. Las tres se liberan juntas en **un solo PR a `develop`**
   desde `feat/HU-BILL-02` (`/sdd-release` se corre una vez).
2. **Primero se encola y después se responde 200.** Encolar en Redis tarda milisegundos y sigue
   cumpliendo la regla 6 (respuesta inmediata, trabajo pesado en BullMQ). Si Redis no responde, la
   ruta devuelve `500` para que Wompi **reintente**: Wompi solo reintenta 3 veces en 24 h, y
   responder `200` sin haber encolado perdería la confirmación. Es una diferencia consciente con el
   webhook de Meta, que responde antes de encolar. Aun así, la red de seguridad final es la
   conciliación (HT-PAY-03).
3. **La clave de idempotencia** es `sha256(evento | transaccionId | estadoProveedor)`, en hex:
   - un reintento del mismo cambio de estado se deduplica aunque Wompi cambie el `timestamp`;
   - `PENDING` y luego `APPROVED` de la misma transacción son dos eventos distintos y ambos se procesan.

   El `jobId` es `wompi-<hex>`: sin `:` ni enteros puros, que BullMQ rechaza (convención HT-AI-02).
4. **Manda la API, no el evento.** El worker re-consulta `GET /transactions/:id`. El estado, el monto,
   la moneda y la referencia que se aplican son los de la API. Si difieren de los del evento (un
   checksum válido con datos inconsistentes no debería ocurrir), no se transiciona y el evento queda
   como `requiere_revision`.
5. **D4 no se negocia.** Si el `amount_in_cents`, la `currency` o la `reference` de la transacción no
   coinciden con el `payment` guardado, el pago **no se mueve** y el evento queda como
   `monto_no_coincide`, con un `logger.error` sin datos sensibles.
6. **`PENDING` no transiciona.** Un evento cuyo estado mapea a `PENDIENTE` (PSE en curso) solo deja
   registrado el `providerTransactionId` y el `metodo` si aún faltaban, y su resultado es `sin_cambio`.
7. **Un estado de Wompi desconocido** (`mapearEstadoWompi` → `null`) no mueve el pago: el resultado
   es `error`, como anticipó la decisión 4 de HT-PAY-01.
8. **Errores reintentables y no reintentables.**
   - Si `consultarTransaccion` falla por red o por un 5xx de Wompi, el processor **lanza**, BullMQ
     reintenta (5 intentos con backoff exponencial) y el evento queda sin `procesadoEn`.
   - Los fallos de negocio (referencia desconocida, monto distinto, transición rechazada) **no
     lanzan**: se registran como resultado y el job termina.

## Criterios de aceptación

1. **Ruta montada.** `app.ts` monta `/api/webhooks/wompi` como `limitador → rutas`, antes de
   `express.json()` global, de `cookieParser` y de `csrfGuard`. Un test de orden de montaje lo fija,
   igual que el del webhook de Meta.
2. **Checksum inválido.** Un cuerpo con el checksum alterado, con el `X-Event-Checksum` distinto del
   `signature.checksum`, sin `signature` o con JSON malformado responde `401 { message }`, **no
   encola** ningún job y no escribe en `payment_events`.
3. **Evento válido.** Un evento firmado con el stub (`construirEventoFirmado`) responde `200` y deja
   **un** job en `payments` con `name = 'wompi-event'` y `jobId = wompi-<sha256 hex>`. Sus datos son
   solo los campos de `EventoProveedor`, sin `signature` ni el body.
4. **Redis caído.** Si `paymentsQueue.add` lanza, la ruta responde `500` y no `200`.
5. **Duplicado.** El mismo evento enviado dos veces (también con otro `timestamp` y otro checksum
   válido) produce el mismo `jobId`. Si el processor corre dos veces con los mismos datos, la segunda
   vez `registrarEvento` devuelve `nuevo: false` y el pago no cambia. Hay un solo documento en
   `payment_events` y una sola transición.
6. **Aprobado.** Un evento `APPROVED` con monto, moneda y referencia correctos mueve el pago de
   `PENDIENTE` a `APROBADO` con `origenTransicion: 'webhook'`, `providerTransactionId` y `metodo`.
   El evento queda `procesadoEn != null` y `resultado: 'aplicado'`.
7. **Rechazado, anulado o con error.** `DECLINED`, `VOIDED` y `ERROR` llevan el pago `PENDIENTE` a
   `RECHAZADO`, `ANULADO` y `ERROR`, respectivamente.
8. **Monto alterado.** Si la API devuelve un `amount_in_cents` distinto del guardado, el pago sigue
   `PENDIENTE` y el evento queda `monto_no_coincide`. Lo mismo vale para una moneda distinta de `COP`.
9. **La API discrepa del evento.** Si el evento dice `APPROVED` y la API devuelve `DECLINED` o un monto
   distinto, no se transiciona con el dato del evento y el resultado es `requiere_revision`.
10. **Referencia desconocida.** Una referencia con formato válido que no existe resulta en
    `referencia_desconocida`, sin tenant resuelto y sin efecto en ningún pago. Una referencia con
    formato inválido da el mismo resultado sin consultar Mongo.
11. **Pendiente.** Un evento `PENDING` no cambia el estado (`sin_cambio`). Sí completa
    `providerTransactionId` y `metodo` si estaban vacíos.
12. **Anulado sobre aprobado.** Un `VOIDED` sobre un pago ya `APROBADO` no lo mueve (los terminales son
    inmutables) y el resultado es `requiere_revision`, con un `logger.error`.
13. **Estado desconocido.** Un estado que `mapearEstadoWompi` no conoce resulta en `error`, sin
    transición.
14. **Fallo transitorio.** Si `consultarTransaccion` lanza un `AppError` 502 o 504, el processor
    lanza y el evento queda sin `procesadoEn`. Al reintentar con la API sana, se aplica una vez.
15. **Función de dominio única.** `aplicarTransaccionProveedor` es el único lugar que traduce una
    `TransaccionProveedor` en una transición del pago. El processor la usa, y sus tests cubren cada
    rama de 6–13 sin pasar por HTTP.
16. **Sin datos sensibles.** Ni los logs ni los datos del job contienen el `signature.checksum`, el
    `customer_email` ni el cuerpo crudo. Un test busca esos valores en las llamadas al logger
    simulado.
17. **Aislamiento multi-tenant.** Con pagos `PENDIENTE` en los tenants A y B, un evento con la
    referencia de A solo modifica el pago de A. El de B queda intacto, aunque el evento traiga un
    `amount_in_cents` igual al de B. Tras resolver el tenant, todas las lecturas y escrituras usan el
    repositorio scoped con ese `tenantId` (ADR 0022). `pnpm --filter @sofiapp/api typecheck`
    (`tsc --noEmit`) y `pnpm --filter @sofiapp/api test` en verde.

## Dependencias

- **Requiere:** HT-PAY-04 (`transicionarPago`, `registrarEvento`, `marcarEventoProcesado`,
  `resolverTenantPorReferencia`), HT-PAY-01 (`IPaymentProvider.verificarEvento`, `consultarTransaccion`,
  el stub con `construirEventoFirmado`) y HT-PAY-05 (limitador del webhook, redacción de logs). Todas
  están en `develop`.
- **Habilita:** HU-BILL-02 (polling del retorno con `aplicarTransaccionProveedor`), HU-BILL-03
  (activación sobre `APROBADO`) y HT-PAY-03 (conciliación por la misma función).
- ADRs: 0021 (modelo de cobro, §15 y §16), 0022 (tenant por referencia), 0020 §6 (escrituras
  condicionales).
