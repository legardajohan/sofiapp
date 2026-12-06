# Prueba manual de la pasarela Wompi (sandbox)

Todo en **sandbox**: tarjetas de prueba, ningún cobro real. Marca cada casilla al confirmarla.

## 0. Preparación

- [ ] `.env` del backend con `PAYMENTS_PROVIDER=wompi`, `WOMPI_ENV=sandbox` y las 4 llaves de sandbox
      (`pub_test_…`, `prv_test_…`, eventos, integridad) más `WOMPI_REDIRECT_URL=<web>/settings/billing/return`.
- [ ] Levantar API, **worker** y web: `pnpm --filter @sofiapp/api dev:web`,
      `pnpm --filter @sofiapp/api dev:worker` y `pnpm --filter @sofiapp/web dev`.
- [ ] Como superadmin: el plan de prueba está activo y tiene precio en el periodo que vas a usar.
- [ ] Una empresa de prueba **sin plan** con su usuario principal, y su perfil fiscal completo.
- [ ] Sin URL pública para el webhook (ngrok), la confirmación llega por la conciliación del worker
      (unos minutos). Con ngrok, registra `<url>/api/webhooks/wompi` en el panel de Wompi.

Tarjetas de sandbox: **4242 4242 4242 4242** = aprobada · **4111 1111 1111 1111** = rechazada.
Cualquier CVC de 3 dígitos y fecha futura.

## 1. Pago manual (UI, ya existe)

- [ ] Entrar como el principal: la app redirige a **Facturación** con la navegación bloqueada.
- [ ] Elegir plan y periodo → aceptar términos → pagar en el Widget con **4242**.
- [ ] Vuelve a `/settings/billing/return` y, al aprobarse, la suscripción queda `activa` con su vigencia,
      la navegación se desbloquea y aparece la factura **por emitir** en el panel del superadmin.
- [ ] Repetir con **4111**: el pago queda rechazado, la suscripción **no** cambia y se puede reintentar.
- [ ] Iniciar un pago y cerrar el Widget sin pagar: a los 30 min el pago pendiente se cierra solo.

## 2. Tarjeta guardada y switch

> `VITE_WOMPI_PUBLIC_KEY` del frontend debe ser del **mismo entorno** que `WOMPI_ENV` del backend
> (`pub_test_` con sandbox); si no, el guardado responde 400 «Token de tarjeta inválido».

### 2.A Por la UI (`/settings/billing`, sección «Cobro automático»)

- [ ] Sin tarjeta: el switch está apagado y deshabilitado; al pasar el ratón o enfocarlo con teclado dice «Guarda una tarjeta para activar el cobro automático».
- [ ] «Agregar tarjeta» abre el diálogo; «Continuar con Wompi» sigue deshabilitado hasta marcar la casilla; el diálogo no tiene campos de tarjeta.
- [ ] «Continuar con Wompi» cierra el diálogo y abre el Widget de Wompi; escribe la 4242 (CVC 123, fecha futura). **Anota el prefijo del token** si lo ves en la pestaña Red (debe ser `tok_test_…`).
- [ ] Al terminar aparece «Validando tu tarjeta…», el toast «Tarjeta guardada» y «Visa •••• 4242» con su vencimiento. El switch sigue apagado.
- [ ] Cerrar el Widget sin tarjeta (Esc o la X): no pasa nada, vuelves al diálogo de consentimiento (puede tardar ~1 s).
- [ ] Encender el switch: toast «Cobro automático activado» y «Próximo cobro: {fecha} · {monto}». Apagarlo: «Cobro automático desactivado».
- [ ] «Cambiar» abre el diálogo con «Cambiar tarjeta»; con otra tarjeta reemplaza la anterior y no toca el switch.
- [ ] Sin datos de facturación completos (con tarjeta): el switch está deshabilitado con su tooltip.
- [ ] Revisa todo en **light y dark**, y que el historial marque con «Cobro automático» los cobros del barrido.

### 2.B Alternativa por API (`curl`)

Usa el token JWT del principal (`Authorization: Bearer <jwt>`) contra `http://localhost:4000`.

1. Tokenizar la tarjeta en Wompi (como lo hará el Widget):
   ```bash
   curl -s https://sandbox.wompi.co/v1/tokens/cards -H "Authorization: Bearer pub_test_…" \
     -H "Content-Type: application/json" \
     -d '{"number":"4242424242424242","cvc":"123","exp_month":"12","exp_year":"29","card_holder":"Prueba"}'
   ```
   Copia `data.id` (`tok_test_…`). El token es **de un solo uso**: pide otro para cada intento.
2. Comprobar:
- [ ] `PATCH /api/billing/subscription/auto-renew` con `{"enabled":true}` **sin tarjeta** → **409**.
- [ ] `POST /api/billing/payment-method` con `{"cardToken":"tok_test_…","recurringAuthorizationVersion":"2026-12"}`
      → 201, con marca `VISA` y `last4` `4242`.
- [ ] Mismo POST con `recurringAuthorizationVersion` distinta → **409**.
- [ ] `GET /api/billing/payment-method` → devuelve la tarjeta, sin token ni número.
- [ ] `PATCH …/auto-renew` `{"enabled":true}` → 200 y `autoRenew: true`.
- [ ] Guardar una segunda tarjeta (otro token) → reemplaza la anterior; en `payment_methods` solo hay una `active`.
- [ ] Seis POST seguidos en menos de 10 min → el sexto responde **429**.
- [ ] Con un usuario **no principal** de la misma empresa → **403** en los cuatro endpoints.

## 3. Renovación automática (worker)

Necesita la suscripción `activa`, el switch encendido y una tarjeta guardada.

- [ ] En Mongo (`subscriptions` de la empresa) pon `vigenciaHasta` a **2 días** desde hoy.
- [ ] Reinicia el worker: el barrido corre al arrancar y luego cada hora.
- [ ] En `payments` aparece **un** pago con `origin: "renewal"`, `renewalAttempt: 1`, mismo plan y periodo,
      al precio actual del plan.
- [ ] Al aprobarse: `vigenciaHasta` se suma **desde la fecha anterior** (no desde hoy) y hay una nueva
      factura por emitir.
- [ ] Reinicia el worker otra vez: **no** se crea un segundo cobro para ese ciclo.
- [ ] `GET /api/billing/subscription` muestra `autoRenew` y el bloque `renewal` con el próximo cobro.

**Fallo y reintento**
- [ ] Guarda la tarjeta **4111**, vuelve a poner `vigenciaHasta` a 2 días y reinicia el worker →
      intento 1 `RECHAZADO`; `renewal.lastFailure` aparece en `GET /api/billing/subscription`.
- [ ] En ese pago fallido, retrocede `updatedAt` 25 h y reinicia el worker → intento 2 con referencia nueva.
- [ ] Tras el segundo fallo, reiniciar el worker no crea un tercer intento.
- [ ] Si Wompi rechaza **guardar** la 4111 (422), anótalo: entonces el fallo solo se prueba con HT-PAY-06.

**Casos que no cobran**
- [ ] Quita el precio del periodo al plan (o desactiva el plan) → no se crea pago y
      `renewal.issue` = `price_missing` / `plan_inactive`.
- [ ] Empresa en `suspendido` → no se cobra.
- [ ] Hay un pago manual `PENDIENTE` en curso → el barrido no cobra.

## 4. Borrar la tarjeta

- [ ] Por la UI: «Eliminar» → «¿Eliminar tu tarjeta?» → «Cancelar» no hace nada; «Eliminar tarjeta» muestra «Tarjeta eliminada. El cobro automático quedó apagado» y el switch queda apagado y deshabilitado.

Por API:

- [ ] `DELETE /api/billing/payment-method` → 204, y `autoRenew` pasa a `false` en la misma operación.
- [ ] `DELETE` otra vez → **404**.

## 5. Pendiente de confirmar en sandbox (anota lo que veas)

Anota lo observado (fecha y resultado) en `docs/integrations/wompi.md` §12.3 y §13.4, y quita el ⚠️ que cierres.

- [ ] ¿El cobro recurrente exige que el correo coincida con el usado al guardar la tarjeta?
      Observado: ____
- [ ] ¿Algún cobro con tarjeta guardada queda `PENDING` pidiendo 3DS (no-COF)? ¿Qué estado devuelve?
      Observado: ____

> Las secciones 6 a 10 las agrega HT-PAY-06. Los resultados van en la tabla de
> `docs/integrations/wompi.md` §13.4 (fecha y observado), no aquí.

## 6. PSE pendiente que se concilia solo

Wompi sandbox: PSE con banco de prueba «que aprueba»; puede quedar `PENDING` un rato.

- [ ] Sin túnel (sin webhook), paga con PSE y deja el pago `PENDIENTE`; no hagas nada más.
- [ ] El barrido `payments-reconcile` del worker (cada `PAYMENTS_RECONCILE_EVERY_MINUTES`, sobre pagos
      pendientes de más de `PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES`) lo pasa a `APROBADO` sin
      intervención: suscripción `activa` y factura por emitir.
- [ ] Con el banco «que rechaza»: el pago queda `RECHAZADO` y la suscripción no cambia.

## 7. Evento duplicado

Necesita túnel (ngrok) con `<url>/api/webhooks/wompi` registrada en el panel de sandbox.

- [ ] Haz un pago aprobado (4242) y anota la `vigenciaHasta` resultante.
- [ ] En el panel de Wompi, reenvía el **mismo** evento `transaction.updated`.
- [ ] La vigencia **no** se suma otra vez y `payment_events` tiene el evento **una sola vez**.

## 8. Renovación por la UI (HU-BILL-12 fusionada)

Complementa §2.A y §3 (que ya cubren guardar tarjeta, switch y barrido).

- [ ] Guarda la tarjeta con el Widget en modo tokenización (4242), enciende el switch y fuerza el barrido
      como en §3: renovación **aprobada** (suma desde `vigenciaHasta`, nueva factura por emitir).
- [ ] Reemplaza la tarjeta por la **4111** y fuerza el barrido: renovación **rechazada** con su único
      reintento (§3, «Fallo y reintento»).
- [ ] Si Wompi no deja **guardar** la 4111 (`422`), usa la tarjeta de sandbox que Wompi documente para
      rechazar cobros posteriores; si no hay ninguna, anótalo como **no verificable en sandbox**.
- [ ] Confirma `TOKEN_FIELD`: en la pestaña Red, el campo del token se llama `payment_source_token` y
      el prefijo es `tok_test_…` (deducido de `widget.js`; ver `wompi.md` §12.1).

## 9. CSP del SPA contra el Widget

- [ ] En un *preview* de Vercel con la consola abierta: el pago con Widget (§1) y la tokenización (§2.A)
      no muestran violaciones de CSP. Anota cualquier origen bloqueado: se agrega a la CSP con su test.

## 10. Prueba de contrato (nunca ejecutada)

- [ ] Con llaves de sandbox en el entorno: `WOMPI_CONTRACT_TEST=1 pnpm --filter @sofiapp/api test -- wompi.contract`
      (opcionales `WOMPI_CONTRACT_TX_ID` / `WOMPI_CONTRACT_TX_REF` y
      `WOMPI_CONTRACT_EVENT_BODY` / `WOMPI_CONTRACT_EVENT_CHECKSUM`).
- [ ] Cierra los ⚠️ de `wompi.md`: mayúsculas del checksum (§4), autenticación de
      `GET /transactions?reference=` (§9) y estados adicionales (§5). Anota lo observado.
