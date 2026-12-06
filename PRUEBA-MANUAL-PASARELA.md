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

- [ ] ¿El cobro recurrente exige que el correo coincida con el usado al guardar la tarjeta?
- [ ] ¿Algún cobro con tarjeta guardada queda `PENDING` pidiendo 3DS?
