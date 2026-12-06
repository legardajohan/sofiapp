# HU-BILL-12 — Tasks (checklist ejecutable)

> Ejecutar en orden con `/sdd-implement HU-BILL-12-billing-autorenew-ui`, en la rama
> `feat/HU-BILL-12` (parte de `develop`, con HU-BILL-04 ya fusionada). Marca cada casilla al terminar.
> No cierres el feature hasta que TODO esté en verde. Código, comentarios y nombres de tests en inglés;
> textos de la UI en español. Solo frontend: el patrón de 6 archivos del backend no aplica.

## 0. Antes de escribir código

- [ ] **Verificar en sandbox el modo de tokenización decidido (opción B, `spec.md` decisión 14,
      `plan.md` §0)** antes de escribir `lib/wompi-tokenize.ts`, con `pub_test_…` y la 4242, en una
      página de prueba local sin commit (`<form method="POST">` + `<script src=".../widget.js"
      data-render="button" data-widget-operation="tokenize" data-public-key="pub_test_…">`):
  - [ ] **nombre del campo** que agrega el Widget con el token (no está documentado) y qué otros
        campos agrega;
  - [ ] **prefijo del token de sandbox** (no está documentado; debe cumplir `^tok_(test|prod)_`);
  - [ ] cómo envía el formulario (evento `submit` o `HTMLFormElement.submit()`) y que con
        `preventDefault` (y, si hace falta, el `submit()` de la instancia sustituido) el token se lee
        **sin navegar**;
  - [ ] que el botón que pinta el script abre el Widget con `click()` desde un contenedor oculto fuera
        del `Dialog`, si avisa al cerrarse sin tokenizar y si convive con el `widget.js` de pago;
  - [ ] con el token, `POST /api/billing/payment-method` responde `201`;
  - [ ] orígenes que carga el Widget en este modo (para la CSP: `script-src`, `frame-src`,
        `connect-src`, `form-action`);
  - [ ] anotar todo en `docs/integrations/wompi.md` §12.1 (cerrar el ⚠️);
  - [ ] **si B no entrega el token sin navegar, si el prefijo no cumple la regex o si el Widget no se
        abre sin pintar el botón de Wompi en el diálogo: detenerse y devolver `NEEDS_DECISION`** con el
        respaldo C (Web Checkout, ADR 0026 §2). Nunca un formulario propio de tarjeta.
- [ ] **Regla 7:** invocar `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design`, y anotar sus criterios para:
  - [ ] `AutoRenewSection` (jerarquía aviso → tarjeta → switch → próximo cobro);
  - [ ] `SavedCardDialog` (consentimiento, `saving`, error) y `RemoveCardDialog`;
  - [ ] `AutoRenewSwitch` (deshabilitado con tooltip, foco, `pending`);
  - [ ] `RenewalNotices`, el badge del historial y el cambio en `CurrentPlanCard`.
- [ ] Confirmar que `dialog`, `alert-dialog`, `switch`, `tooltip`, `alert`, `badge`, `button`,
      `checkbox`, `label` y `skeleton` están en `src/components/ui/` (si falta alguno:
      `pnpm dlx shadcn@3.8.5 add <componente>`).

## 1. Tipos, API y hooks

- [ ] `types/index.ts` (TOCAR): `PaymentOrigin`, `CardBrand`, `RenewalIssueCode`, `IRenewalFailure`,
      `IRenewalStatus`, `ISavedCard`, `IPaymentMethodView`, `SavePaymentMethodPayload`;
      `ISubscription` + `autoRenew`, `renewal`; `IPaymentHistoryItem` + `origin` (plan §2.1).
- [ ] `types/wompi-widget.d.ts`: sin cambios (el modo `<script>` no usa la API JS del Widget).
- [ ] `api.ts` (TOCAR): `SAVE_CARD_TIMEOUT_MS`, `fetchPaymentMethod`, `savePaymentMethod` (timeout
      30 s), `removePaymentMethod`, `setAutoRenew`. Rutas sin `/api`.
- [ ] `hooks/useBilling.ts` (TOCAR): `BILLING_KEYS.paymentMethod`, `usePaymentMethod`,
      `useSavePaymentMethod` (`retry: 0`, `gcTime: 0`, sin toast de error), `useRemovePaymentMethod`,
      `useSetAutoRenew` (plan §2.3).
- [ ] `billing.test-fixtures.ts` (TOCAR): suscripción con `autoRenew: false` y `renewal` vacío por
      defecto; `paymentMethodView` con y sin tarjeta; historial con una fila `renewal`.

## 2. Lógica pura

- [ ] `lib/auto-renew.ts` (NUEVO): `getAutoRenewAvailability`, `AUTO_RENEW_BLOCK_TEXT`,
      `getRenewalNotices`, `getNextChargeText`, `isSectionVisible` y la constante del mensaje del 409
      de versión (plan §2.5–§2.6).
- [ ] `lib/format.ts` (TOCAR): `CARD_BRAND_LABEL`, `formatCardExpiry`, `formatDateTime` (Bogotá).
- [ ] `lib/wompi-tokenize.ts` (NUEVO, plan §2.4): `tokenizeCard(publicKey)` monta en `document.body`
      un contenedor oculto con `<form method="POST">` (action del mismo origen) y un `<script>` nuevo
      con `data-render="button"`, `data-widget-operation="tokenize"` y `data-public-key`; pulsa el
      botón que pinta; intercepta el envío (`preventDefault` y, si la tarea 0 lo pide, el `submit()`
      de la instancia); `extractCardToken(formData)` lee solo `TOKEN_FIELD` (nombre verificado en la
      tarea 0) y lo valida con la regex; desmonta el contenedor siempre. No usa `loadWidget()` ni
      `WidgetCheckout`. Sin `console.*`; error con mensaje fijo.

## 3. UI (con los criterios de la tarea 0)

- [ ] `components/auto-renew/useSavedCardFlow.ts` (NUEVO): estados `idle → consent → widget → saving
      → idle | error`; token solo en variables locales; `mutateAsync` + `reset()`; clasificación de
      errores (409 de versión → refetch y casilla desmarcada; timeout → «No sabemos si se guardó…» y
      refetch; resto → `motivo()`).
- [ ] `components/auto-renew/SavedCardDialog.tsx` (NUEVO): estados `consent`, `saving` (sin cierre por
      `Esc` ni clic fuera, `aria-live`) y `error` (`role="alert"`); casilla con enlace y versión;
      línea de Wompi o aviso con «Reintentar»; «Continuar con Wompi» habilitado solo con casilla +
      `legal.wompi` + llave pública. Sin ningún campo de tarjeta.
- [ ] `components/auto-renew/RemoveCardDialog.tsx` (NUEVO): `AlertDialog` con textos de la decisión 7
      y acción `pending`.
- [ ] `components/auto-renew/SavedCardSummary.tsx` (NUEVO): «Visa •••• 4242», «Vence 12/2030»,
      «Cambiar», «Eliminar»; vacío con «Agregar tarjeta»; sin llave pública, deshabilitados con tooltip.
- [ ] `components/auto-renew/AutoRenewSwitch.tsx` (NUEVO): `Switch` + `Label` + descripción;
      envoltorio enfocable con `Tooltip` cuando no se puede encender; deshabilitado mientras responde.
- [ ] `components/auto-renew/RenewalNotices.tsx` (NUEVO): un `Alert` por aviso con su variante, textos
      de la decisión 10 y CTA («Ver planes», «Pagar ahora», «Cambiar tarjeta»).
- [ ] `components/auto-renew/AutoRenewSection.tsx` (NUEVO): región «Cobro automático»; avisos,
      tarjeta (skeleton / error con «Reintentar»), switch solo con `activa`, próximo cobro; monta los
      dos diálogos.
- [ ] `components/CurrentPlanCard.tsx` (TOCAR): `chargeInProgress` deshabilita «Renovar» y «Mejorar
      plan» con tooltip.
- [ ] `components/PaymentHistoryTable.tsx` (TOCAR): badge `outline` «Cobro automático» con
      `origin === 'renewal'`.
- [ ] `pages/BillingPage.tsx` (TOCAR): `usePaymentMethod()`, `isSectionVisible`, monta
      `AutoRenewSection` tras el plan actual y pasa `chargeInProgress`.
- [ ] Revisar cada componente nuevo o tocado en light y dark, con foco visible, transiciones ≤ 200 ms y
      `motion-reduce`. Cero `bg-[#…]`/`text-[#…]`.
- [ ] CSP (plan §3): confirmar que `vercel.json` ya admite `https://checkout.wompi.co` en `script-src`,
      `frame-src` y `form-action`, y `https://*.wompi.co` en `connect-src`. Si la tarea 0 encontró
      orígenes nuevos, agregarlos a `apps/frontend/vercel.json` y a `src/lib/vercel-config.test.ts`;
      si no, ambos sin cambios y el test en verde. Sin `'unsafe-inline'` en `script-src`.

## 4. Tests (Vitest + Testing Library)

- [ ] `lib/auto-renew.test.ts`:
  - [ ] `getAutoRenewAvailability`: sin tarjeta, sin perfil, todo en orden, encendido (CA 9);
  - [ ] `getRenewalNotices`: no `activa` → `[]`; `issue` gana a `failed`; `failed` solo con switch
        encendido; `in-progress`; `card-expiring`; orden (CA 12–15);
  - [ ] `getNextChargeText`: futuro, pasado sin fallo → `imminent`, pasado con fallo → `null`, switch
        apagado → `null` (CA 11);
  - [ ] `isSectionVisible` (CA 1).
- [ ] `lib/wompi-tokenize.test.ts`: `extractCardToken` acepta `tok_test_…`/`tok_prod_1_…` en
      `TOKEN_FIELD`, ignora los demás campos y devuelve `null` con el campo ausente, vacío o con otro
      formato; `tokenizeCard` con un Widget simulado en jsdom (el `<script>` no se descarga: el test
      pinta el botón, agrega el campo y envía el formulario) monta el `<script>` con los tres `data-*`
      y la llave, devuelve el token, deja el evento `defaultPrevented` y no navega (también por el
      camino de `submit()` si aplica), desmonta el contenedor tras token, cierre y error, devuelve
      `closed` al cerrar y lanza con un token inválido sin incluir el valor en el mensaje; ningún
      `console.*` (espía) (CA 6 y 19).
- [ ] `components/auto-renew/AutoRenewSection.test.tsx` (`tokenizeCard` mockeado, `apiClient` espiado):
  - [ ] CA 2: con y sin tarjeta; vencimiento visible solo con `expMonth`/`expYear`;
  - [ ] CA 3: «Continuar con Wompi» deshabilitado sin casilla; con `legal.wompi: null` sigue
        deshabilitado y hay «Reintentar»; no existe ningún `input` salvo la casilla;
  - [ ] CA 4: con token → un `POST` con el cuerpo exacto, toast, invalidaciones, switch sin cambio;
        `closed` → sin `POST`;
  - [ ] CA 5: `422` → mensaje del backend y `tokenizeCard`/`POST` llamados una sola vez; `409` de
        versión → `GET /billing/payment-method` de nuevo y casilla desmarcada; `429` → mensaje;
        timeout → «No sabemos si se guardó…» y refetch;
  - [ ] CA 6: tras éxito y tras error, ni el `QueryCache` ni el `MutationCache` contienen `tok_`, ni
        `sessionStorage`/`localStorage`, ni `window.location`;
  - [ ] CA 7: «Cambiar» abre el diálogo con «Cambiar tarjeta» y el texto de reemplazo;
  - [ ] CA 8: «Cancelar» no llama a `DELETE`; confirmar → `DELETE`, toast, switch apagado y
        deshabilitado; `404` → revalida y mensaje;
  - [ ] CA 9: sin tarjeta, switch deshabilitado y tooltip con `hover` y con `tab`; sin perfil completo,
        el otro tooltip;
  - [ ] CA 10: encender → `PATCH { enabled: true }`, deshabilitado mientras responde, toast; apagar →
        `{ enabled: false }`; `409` → mensaje y estado previo;
  - [ ] CA 11: «Próximo cobro: …» con fecha y monto; «en las próximas horas»; nada con el switch
        apagado;
  - [ ] CA 12–13: avisos de fallo (con y sin `retryAt`) y de `issue`; «Pagar ahora» abre el modal con
        la selección vigente; «Ver planes» sin selección;
  - [ ] CA 15: «Cambiar tarjeta» del aviso abre el diálogo de cambio;
  - [ ] CA 17: sin `VITE_WOMPI_PUBLIC_KEY` (`vi.stubEnv`), botones deshabilitados y `tokenizeCard` no
        se llama.
- [ ] `pages/BillingPage.test.tsx` (TOCAR): CA 1 (sección con `activa`; oculta sin `activa` ni tarjeta;
      solo tarjeta sin switch con `vencida` + tarjeta); CA 14 («Renovar»/«Mejorar plan» deshabilitados
      con `inProgress`). Adaptar los casos existentes a las fixtures nuevas.
- [ ] `components/PaymentHistoryTable.test.tsx` (NUEVO): CA 16 (badge solo en `renewal`).
- [ ] Suite existente de Facturación (`billing.test.tsx`, `PurchaseDialog.test.tsx`,
      `BillingReturnPage.test.tsx`, `BillingNoticeBanner.test.tsx`) en verde con los campos nuevos de
      `ISubscription`.

## 5. Docs

- [ ] `docs/integrations/wompi.md` §12.1: modo de tokenización B verificado en la tarea 0 (embed
      `<form>` + `<script>`, nombre del campo, prefijo de sandbox, forma de envío, que `WidgetCheckout`
      no tokeniza) y, si cambió, la lista de orígenes de la CSP en §11.
- [ ] `apps/frontend/CLAUDE.md`: nota «Cobro automático (HU-BILL-12)» en el App Shell / Facturación:
      la tarjeta se escribe solo en el Widget de Wompi (`lib/wompi-tokenize.ts`), el token no se guarda
      ni se registra, y está prohibido un formulario propio de tarjeta.
- [ ] `PRUEBA-MANUAL-PASARELA.md`: §2 y §4 por la UI (agregar, cambiar y eliminar tarjeta; switch con y
      sin tarjeta; avisos), conservando el `curl` solo como alternativa; nota de que
      `VITE_WOMPI_PUBLIC_KEY` debe ser del mismo entorno que `WOMPI_ENV`.

## Verificación final

- [ ] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` sin errores.
- [ ] `pnpm --filter @sofiapp/web test` en verde.
- [ ] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` siguen en verde.
- [ ] `rg -n "tokens/cards|cc-number|cc-csc|cc-exp" apps/frontend/src` → sin resultados (CA 19).
- [ ] `rg -n "console\." apps/frontend/src/features/billing/lib/wompi-tokenize.ts apps/frontend/src/features/billing/components/auto-renew`
      → sin resultados.
- [ ] Checklist de `docs/multi-tenancy.md` §9 aplicable a frontend: ninguna petición nueva envía
      `tenantId` (CA 20).
- [ ] Sin Playwright: dejar a Johan la lista de casos de `PRUEBA-MANUAL-PASARELA.md` §2–§4 para revisar
      en el navegador con sandbox, en light y dark.
- [ ] Actualizar **Estado** de `spec.md` a `implementado`.

## Definición de "hecho"

En `/settings/billing`, el principal agrega su tarjeta escribiéndola solo en el Widget de Wompi, después
de aceptar la autorización de cobro recurrente y de ver la línea legal de Wompi; ve la marca y los
últimos 4, puede cambiarla y eliminarla con confirmación. El switch «Cobro automático» está
deshabilitado y explica por qué sin tarjeta o sin datos de facturación; encendido, muestra el próximo
cobro con fecha y monto. Si el cobro falla, falta precio, hay un cobro en curso o la tarjeta vence
antes, Facturación lo dice con la acción para resolverlo. El historial marca los cobros automáticos. El
token nunca se guarda ni se reenvía, y todo queda prolijo en light y dark.
