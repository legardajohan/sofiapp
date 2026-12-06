# HU-BILL-12 — UI de Facturación para el cobro automático: tarjeta guardada con el Widget, switch y avisos de renovación (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Es la spec 2 de la cadena `docs/plans/06-cobro-automatico-ingresos-y-produccion.md`
> (§2 D2–D9, §4 «HU-BILL-12»). La rige el
> [ADR 0026](../../adr/0026-cobro-automatico-con-fuente-de-pago.md) y consume el contrato que dejó
> [HU-BILL-04](../HU-BILL-04-automatic-renewal-backend/spec.md) (`docs/api-contract.md`, filas de
> `/api/billing/payment-method`, `/api/billing/subscription/auto-renew`, `GET /api/billing/subscription`
> y `GET /api/billing/payments`). **Solo frontend**: no cambia ningún endpoint.

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Componentes, hooks, tipos, claves de query, props, archivos,
> comentarios y nombres de tests en inglés (`AutoRenewSection`, `SavedCardDialog`, `usePaymentMethod`,
> `getRenewalNotices`, `tokenizeCard`…). Los textos de la UI, en español. Los campos legados de la
> suscripción (`estado`, `periodo`, `vigenciaHasta`) se leen tal cual, solo en el borde.

## Historia

> Como **usuario principal** de una empresa quiero guardar mi tarjeta en Facturación y encender el
> «Cobro automático», ver cuándo y cuánto se me va a cobrar, y enterarme en la misma pantalla si el
> cobro falló o no se puede hacer, para pagar a mano a tiempo y que mi equipo no se quede bloqueado.

## Objetivo

HU-BILL-04 dejó el backend del cobro automático: la tarjeta (`payment_methods`), el switch
(`renovacionAutomatica`) y el barrido de renovación, más el bloque `renewal` en
`GET /api/billing/subscription`. Hoy nada de eso se ve. Esta spec lo lleva a `/settings/billing`:

1. Una sección **«Cobro automático»** con la tarjeta guardada (marca y últimos 4) y sus acciones
   «Cambiar» y «Eliminar» (con confirmación), o «Agregar tarjeta» si no hay ninguna.
2. **Agregar o cambiar la tarjeta** con el **Widget de Wompi en modo tokenización**, después de
   aceptar la autorización de cobro recurrente de SofiApp y de ver la línea legal de Wompi. El
   número, la fecha y el CVC nunca pasan por SofiApp (SAQ-A, ADR 0026 §2).
3. El **switch «Cobro automático»**, deshabilitado sin tarjeta (o sin datos de facturación
   completos), con un tooltip que dice por qué.
4. El **próximo cobro** (fecha y monto al precio actual) y los **avisos** de la renovación: cobro en
   curso, cobro fallido con o sin reintento (D8), plan sin precio o inactivo (D9) y tarjeta que vence
   antes del cobro, cada uno con su acción (pagar a mano, ver planes o cambiar la tarjeta).
5. El **historial de pagos** marca los cobros automáticos (`origin: 'renewal'`).

## Decisiones de esta spec (dentro del marco del plan 06 y del ADR 0026)

1. **Dónde vive.** Una sección nueva en `BillingPage`, entre el plan actual y «Datos de facturación»,
   titulada «Cobro automático». Se muestra si la suscripción está `activa`, **o** si hay una tarjeta
   guardada (para poder eliminarla aunque el plan haya vencido). Sin plan `activa`, el switch no se
   muestra: solo la tarjeta con «Cambiar» y «Eliminar».
2. **Tipos espejo, sin `@sofiapp/shared`.** Los tipos nuevos (`PaymentOrigin`, `RenewalIssueCode`,
   `IRenewalStatus`, `IPaymentMethodView`…) se copian en `features/billing/types/index.ts`, como el
   resto del feature («Mirror of the backend `billing.types.ts`»). No se mueven a `shared`: el backend
   no cambia en esta spec.
3. **Diálogo propio antes del Widget.** «Agregar tarjeta» / «Cambiar» abre un `Dialog` de shadcn
   (`SavedCardDialog`) con:
   - una casilla obligatoria «Autorizo a SofiApp a cobrar en esta tarjeta la renovación de mi plan…»,
     con el enlace a `legal.recurring.url` y su versión (de `GET /api/billing/payment-method`);
   - la línea «Al guardar tu tarjeta aceptas los términos y la autorización de datos de Wompi», con los
     dos `permalink` de `legal.wompi` (ADR 0026 §3);
   - el botón «Continuar con Wompi», habilitado solo con la casilla marcada y con `legal.wompi`
     disponible. Si `legal.wompi` es `null`, el botón queda deshabilitado con «No pudimos cargar los
     términos de Wompi» y un «Reintentar»: la aceptación de Habeas Data tiene que verla el usuario.
   Al pulsar «Continuar con Wompi», el diálogo se cierra (para no pelear con el foco del modal de
   Wompi) y se abre el Widget. Con el token, la UI llama a `POST /api/billing/payment-method` con
   `{ cardToken, recurringAuthorizationVersion }` y vuelve a abrir el diálogo en el estado
   «Validando tu tarjeta…» hasta la respuesta.
4. **El token no se guarda ni se registra.** El token vive solo en la variable local de la llamada:
   no entra en Zustand, en la caché de TanStack Query, en `sessionStorage`, en la URL ni en un log. Es
   de un solo uso: cualquier error obliga a volver a pasar por el Widget, nunca a reenviar el mismo.
5. **Sin reintento automático del guardado.** La mutación del `POST` lleva `retry: 0` y un timeout
   propio de 30 s (el `apiClient` usa 10 s y el backend puede consultar la fuente hasta 10 s más las
   llamadas a Wompi). Ante un error se muestra el mensaje y la persona decide:
   - `422` (incluida la fuente `PENDING` por 3DS, decisión de HU-BILL-04): el mensaje del backend tal
     cual (`motivo()`), con «Intentar con otra tarjeta»;
   - `409` por versión: se vuelve a pedir `GET /api/billing/payment-method`, la casilla se desmarca y
     se avisa «La autorización de cobro recurrente cambió; revísala y acéptala de nuevo»;
   - `409` por guardado concurrente, `429`, `400` y red: el mensaje del backend o uno genérico, con
     «Intentar de nuevo».
6. **Cambiar = agregar.** «Cambiar» abre el mismo diálogo con el título «Cambiar tarjeta» y el texto
   «La nueva tarjeta reemplaza a la actual. El cobro automático sigue como está». El backend reemplaza
   la activa y no toca el switch (HU-BILL-04 CA 3–4).
7. **Eliminar con confirmación.** `AlertDialog` de shadcn: «¿Eliminar tu tarjeta?» / «Se apagará el
   cobro automático y tendrás que pagar a mano para renovar tu plan». Confirmar llama a
   `DELETE /api/billing/payment-method`; con éxito, toast «Tarjeta eliminada. El cobro automático quedó
   apagado» y se revalidan la tarjeta y la suscripción. Un `404` (ya no había tarjeta) revalida y avisa
   con el mensaje del backend.
8. **Switch.** `Switch` de shadcn con `Label` «Cobro automático» y la descripción «Renovamos tu plan
   antes de que venza con la tarjeta guardada. Si el cobro falla, te avisamos aquí». Una función pura,
   `getAutoRenewAvailability`, decide si se puede encender:
   - sin tarjeta → deshabilitado, tooltip «Guarda una tarjeta para activar el cobro automático»;
   - sin datos de facturación completos → deshabilitado, tooltip «Completa tus datos de facturación
     para activar el cobro automático»;
   - encendido → siempre se puede apagar.
   El tooltip va sobre un envoltorio enfocable (un `Switch` deshabilitado no recibe eventos de puntero;
   patrón de HU-BILL-11). Cambiarlo llama a `PATCH /api/billing/subscription/auto-renew` y escribe la
   respuesta en la caché de `['billing','subscription']`. Sin actualización optimista: el switch queda
   deshabilitado mientras la petición está en curso. Un `409` muestra el mensaje del backend y revalida
   tarjeta, suscripción y perfil fiscal. Toasts: «Cobro automático activado» / «Cobro automático
   desactivado». Encender no pide otra confirmación: la autorización recurrente ya se aceptó al guardar
   la tarjeta.
9. **Próximo cobro.** Con el switch encendido y `renewal.nextChargeAt`:
   - si la fecha es futura: «Próximo cobro: {fecha} · {monto}» (monto de `nextChargeAmountCop` con
     `formatCop`; sin monto si es `null`);
   - si ya pasó y no hay cobro en curso ni fallo: «Cobraremos tu renovación en las próximas horas» (el
     barrido corre cada hora).
10. **Avisos de la renovación.** Una función pura, `getRenewalNotices(subscription, now)`, devuelve la
    lista de avisos que se pintan con `Alert` de shadcn dentro de la sección. Solo hay avisos con la
    suscripción `activa`. Orden y textos:
    - `issue` (`renewal.issue`, D9), con el switch encendido:
      - `price_missing`: «Tu plan ya no tiene precio para el periodo {Periodo}. Elige un plan o periodo
        y paga a mano antes del {vigenciaHasta}». CTA «Ver planes» → modal de compra sin selección;
      - `plan_inactive`: «Tu plan ya no está disponible. Elige otro plan y paga a mano antes del
        {vigenciaHasta}». CTA «Ver planes».
    - `failed` (`renewal.lastFailure`, D8), con el switch encendido y sin `issue`:
      - con `retryAt`: «No pudimos cobrar tu renovación. Lo intentaremos de nuevo el {retryAt}». CTA
        «Pagar ahora» → modal de compra con el plan y periodo vigentes (`renewableSelection`);
      - sin `retryAt`: «No pudimos cobrar tu renovación. Paga a mano antes del {vigenciaHasta} para no
        perder el acceso». CTA «Pagar ahora».
      Con el switch **apagado** el fallo no se muestra: ya no habrá reintento y la vigencia se ve en la
      tarjeta del plan.
    - `in-progress` (`renewal.inProgress`): «Estamos procesando el cobro automático de tu plan. Puede
      tardar unos minutos». Sin CTA. Mientras dure, «Renovar» y «Mejorar plan» quedan deshabilitados
      con esa misma explicación (el backend respondería 409, HU-BILL-04 CA 17).
    - `card-expiring` (`renewal.cardExpiresBeforeNextCharge`): «Tu tarjeta vence antes del próximo
      cobro. Cámbiala para no interrumpir la renovación». CTA «Cambiar tarjeta».
    `failed` y `issue` usan la variante destructiva; `in-progress` y `card-expiring`, la neutra o de
    advertencia según los tokens existentes.
11. **Historial.** `IPaymentHistoryItem` gana `origin`. La columna «Plan» muestra, junto al nombre, un
    `Badge` `outline` «Cobro automático» cuando `origin === 'renewal'`. No se añade columna.
12. **Llave pública de Wompi.** El Widget de tokenización usa `VITE_WOMPI_PUBLIC_KEY` (ya tipada y
    vigilada por `check-bundle-secrets`, HT-PAY-05). Si falta, «Agregar tarjeta» queda deshabilitado
    con «El pago con tarjeta no está configurado» y no se abre el Widget. `GET /payment-method` no
    devuelve la llave y esta spec no cambia el backend.
13. **Adaptador único del Widget.** Todo lo que depende de la forma exacta del modo tokenización vive
    en `lib/wompi-tokenize.ts` (`tokenizeCard(publicKey)`), que devuelve `{ status: 'token', token }`,
    `{ status: 'closed' }` o lanza. Acepta solo un string que cumpla `^tok_(test|prod)_[A-Za-z0-9_-]+$`
    y descarta el resto de lo que entregue el Widget. El resto de la UI no conoce el Widget.
14. **Modo de tokenización: Widget por `<script>` dentro de un `<form>` (opción B, decidida por Johan
    el 2026-12-05).** Es el único modo de tokenización que documenta Wompi
    ([fuentes de pago](https://docs.wompi.co/docs/colombia/fuentes-de-pago/), sección «Widget en modo
    de tokenización», consultada el 2026-12-05):

    ```html
    <form method="POST" action="...">
      <script src="https://checkout.wompi.co/widget.js" data-render="button"
              data-widget-operation="tokenize" data-public-key="pub_test_..."></script>
    </form>
    ```

    El token llega «dentro de la respuesta», es decir, en un campo que el Widget agrega al formulario
    al enviarlo; la documentación **no** dice el nombre del campo. `new WidgetCheckout({...})` (el que
    usa `openCheckout` para pagar) **no** tokeniza: su callback solo trae `result.transaction`. Los
    tokens de aceptación no salen del Widget: el backend los pide aparte a `GET /merchants/info`,
    como ya hace. Los ejemplos de la doc usan el prefijo `tok_prod_1_…`; el de sandbox no está
    documentado (el backend acepta `^tok_(test|prod)_`).

    Por eso el adaptador monta ese `<form>` con el `<script>`, **intercepta el envío**
    (`preventDefault`, sin navegar), lee **solo** el campo del token que inyecte el Widget, lo valida
    con la regex y desmonta el formulario. La tarea 0 de `tasks.md` verifica en sandbox, **antes** de
    escribir el adaptador, el nombre del campo, el prefijo del token de sandbox, cómo envía el Widget
    el formulario y cómo se abre desde el botón que pinta, y lo deja en `docs/integrations/wompi.md`
    §12.1.

    Si B no entrega el token sin navegar (o el prefijo de sandbox no cumple la regex del backend), la
    implementación **se detiene** y devuelve la decisión a Johan, con el respaldo del ADR 0026 §2:
    **C, el Web Checkout de Wompi** (redirección y página de retorno; cambia los CA 3–6). Nunca un
    formulario propio de tarjeta ni `POST /v1/tokens/cards` desde el SPA.

## Alcance

**Incluye (solo frontend, `apps/frontend/src/features/billing/`):**

- Tipos espejo: `PaymentOrigin`, `CardBrand`, `RenewalIssueCode`, `IRenewalFailure`, `IRenewalStatus`,
  `ISavedCard`, `IPaymentMethodView`, `SavePaymentMethodPayload`; `ISubscription` gana `autoRenew` y
  `renewal`; `IPaymentHistoryItem` gana `origin`.
- `api.ts`: `fetchPaymentMethod`, `savePaymentMethod` (timeout 30 s), `removePaymentMethod`,
  `setAutoRenew`.
- `hooks/useBilling.ts`: `BILLING_KEYS.paymentMethod`, `usePaymentMethod`, `useSavePaymentMethod`,
  `useRemovePaymentMethod`, `useSetAutoRenew`.
- `lib/`: `wompi-tokenize.ts` (adaptador), `auto-renew.ts` (`getAutoRenewAvailability`,
  `getRenewalNotices`, `getNextChargeText`, `cardLabel`). `types/wompi-widget.d.ts` no cambia: el modo
  por `<script>` no usa la API JS del Widget.
- Componentes: `AutoRenewSection`, `SavedCardSummary`, `SavedCardDialog`, `RemoveCardDialog`,
  `AutoRenewSwitch`, `RenewalNotices`; cambios en `BillingPage`, `CurrentPlanCard` (deshabilitar con
  cobro en curso) y `PaymentHistoryTable` (badge).
- CSP: la de `vercel.json` ya admite `https://checkout.wompi.co` en `script-src`, `frame-src` y
  `form-action`, y `https://*.wompi.co` en `connect-src` (HT-PAY-05). El formulario de tokenización
  no navega, así que no necesita otro destino en `form-action`. Si la tarea 0 ve que el modo
  tokenización carga otros orígenes, se agregan con su test (`vercel-config.test.ts`); sin cambios, el
  test existente sigue en verde.
- Docs: `docs/integrations/wompi.md` §12.1 (cerrar el ⚠️ con lo verificado), `apps/frontend/CLAUDE.md`
  (nota del cobro automático en Facturación) y la guía `PRUEBA-MANUAL-PASARELA.md` §2 y §4 (pasos por
  la UI en vez de `curl`).

**Fuera (y a dónde va):**

- Cualquier cambio de backend o de contrato (HU-BILL-04, ya fusionada). Si la UI necesita algo que el
  contrato no da, se abre un fix propio.
- El desafío 3DS al guardar la tarjeta: la UI muestra el `422` del backend y no reintenta (decisión de
  HU-BILL-04). Va en una spec propia cuando HT-PAY-06 active el 3DS para fuentes.
- Cambiar el plan o el periodo que se renueva desde el switch, bajar de plan, prorrateo (plan 06 §1).
- Otros medios de pago como fuente (Nequi, PSE, Bancolombia): solo Visa y Mastercard.
- Correos y notificaciones fuera de Facturación (plan 06 §1). El `BillingNoticeBanner` global
  (HU-BILL-09) no cambia: está oculto en `/settings/billing`.
- Pedir de nuevo la autorización recurrente a las tarjetas ya guardadas cuando cambie
  `LEGAL_RECURRING_VERSION` (ADR 0026 §3).
- Panel de ingresos (HU-SAAS-07) y salida a producción (HT-PAY-06).
- Migrar a inglés los campos legados.

## Criterios de aceptación

1. **Sección visible.** Con la suscripción `activa`, `BillingPage` muestra la región «Cobro
   automático». Sin `activa` y sin tarjeta, no se muestra. Sin `activa` y con tarjeta, se muestra la
   tarjeta con «Cambiar» y «Eliminar», sin switch.
2. **Tarjeta guardada.** Con `card`, se ve «Visa •••• 4242» (o «Mastercard»), el vencimiento «Vence
   12/2030» si `expMonth`/`expYear` no son `null`, y los botones «Cambiar» y «Eliminar». Sin `card`, se
   ve «Aún no tienes una tarjeta guardada» y el botón «Agregar tarjeta».
3. **Diálogo antes del Widget.** «Agregar tarjeta» abre un diálogo con la casilla de autorización
   recurrente (enlace a `legal.recurring.url`), la línea de Wompi con sus dos enlaces y «Continuar con
   Wompi» deshabilitado hasta marcar la casilla. Con `legal.wompi: null`, el botón sigue deshabilitado
   aunque la casilla esté marcada y se ve «No pudimos cargar los términos de Wompi» con «Reintentar».
   El diálogo no contiene ningún campo de número, fecha ni CVC de tarjeta.
4. **Guardar.** Al continuar, se cierra el diálogo y se llama a `tokenizeCard` una vez con la llave
   pública. Con un token, se hace **un** `POST /billing/payment-method` con exactamente
   `{ cardToken, recurringAuthorizationVersion: legal.recurring.version }`; con `201` aparece el toast
   «Tarjeta guardada», se revalidan `['billing','payment-method']` y `['billing','subscription']`, y se
   ve la tarjeta nueva. El switch no cambia. Si el Widget se cierra sin token, no hay `POST` ni error.
5. **Errores al guardar, sin reintento.** Un `422` muestra el mensaje del backend (incluido el de la
   verificación 3DS) en el diálogo con «Intentar con otra tarjeta», y ni `tokenizeCard` ni el `POST`
   se repiten solos. Un `409` de versión vuelve a pedir la tarjeta y los documentos, desmarca la
   casilla y muestra «La autorización de cobro recurrente cambió; revísala y acéptala de nuevo». `429`,
   `400`, el otro `409` y un error de red muestran el mensaje del backend o uno genérico. Un timeout
   del cliente muestra «No sabemos si se guardó tu tarjeta. Revisa en unos segundos» y revalida la
   tarjeta. En ningún caso se reenvía el mismo token.
6. **El token no se filtra.** Tras guardar (con éxito o con error), el token no está en la caché de
   TanStack Query, en ningún store de Zustand, en `sessionStorage`/`localStorage` ni en la URL, y no
   se pasa a `console.*`. `tokenizeCard` descarta cualquier resultado que no cumpla
   `^tok_(test|prod)_…` y lo trata como error.
7. **Cambiar.** «Cambiar» abre el mismo diálogo con el título «Cambiar tarjeta» y el texto de
   reemplazo; el flujo y los errores son los de los CA 3–6.
8. **Eliminar.** «Eliminar» abre la confirmación. «Cancelar» no llama a la API. «Eliminar tarjeta»
   llama a `DELETE /billing/payment-method`; con `204` aparece el toast «Tarjeta eliminada. El cobro
   automático quedó apagado», se revalidan tarjeta y suscripción, y el switch se ve apagado y
   deshabilitado. Un `404` revalida y muestra el mensaje del backend.
9. **Switch deshabilitado sin tarjeta.** Sin tarjeta, el switch está apagado y deshabilitado, y al
   pasar el ratón o enfocar su envoltorio con el teclado aparece «Guarda una tarjeta para activar el
   cobro automático». Con tarjeta y sin datos de facturación completos, deshabilitado con «Completa tus
   datos de facturación para activar el cobro automático». Con `autoRenew: true` siempre se puede
   apagar.
10. **Switch.** Encenderlo llama a `PATCH /billing/subscription/auto-renew` con `{ enabled: true }`,
    queda deshabilitado mientras responde, escribe la respuesta en `['billing','subscription']` y
    muestra «Cobro automático activado». Apagarlo envía `{ enabled: false }` y muestra «Cobro automático
    desactivado». Un `409` muestra el mensaje del backend, deja el switch como estaba y revalida
    tarjeta, suscripción y perfil fiscal.
11. **Próximo cobro.** Con `autoRenew: true` y `nextChargeAt` futuro se ve «Próximo cobro: {fecha} ·
    {monto}» (fecha en Bogotá, monto con `formatCop`); sin monto si `nextChargeAmountCop` es `null`.
    Con `nextChargeAt` pasado y sin cobro en curso ni fallo, «Cobraremos tu renovación en las próximas
    horas». Con el switch apagado no se ve ninguna de las dos.
12. **Aviso de fallo (D8).** Con `autoRenew: true` y `lastFailure` con `retryAt`, se ve «No pudimos
    cobrar tu renovación. Lo intentaremos de nuevo el {retryAt}»; sin `retryAt`, «… Paga a mano antes
    del {vigenciaHasta} para no perder el acceso». «Pagar ahora» abre el modal de compra con el plan y
    el periodo vigentes. Con `autoRenew: false` el aviso no aparece.
13. **Aviso de falta de precio (D9).** Con `autoRenew: true` e `issue: 'price_missing'` se ve el aviso
    con el periodo; con `'plan_inactive'`, el del plan no disponible. «Ver planes» abre el modal de
    compra sin selección. Con `issue`, el aviso de fallo no se muestra.
14. **Cobro en curso.** Con `inProgress: true` se ve «Estamos procesando el cobro automático de tu
    plan…», y «Renovar» y «Mejorar plan» están deshabilitados con esa explicación. Con `false`, como
    hoy.
15. **Tarjeta por vencer.** Con `cardExpiresBeforeNextCharge: true` se ve «Tu tarjeta vence antes del
    próximo cobro…» y «Cambiar tarjeta» abre el diálogo de cambio.
16. **Historial.** Una fila con `origin: 'renewal'` muestra el badge «Cobro automático» junto al plan;
    una con `checkout` no.
17. **Sin llave pública.** Sin `VITE_WOMPI_PUBLIC_KEY`, «Agregar tarjeta» y «Cambiar» están
    deshabilitados con «El pago con tarjeta no está configurado» y `tokenizeCard` no se llama.
18. **Regla 7 y tema.** Antes de escribir o tocar un componente se invocan `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`, y se aplican sus criterios. Se usan
    `Dialog`, `AlertDialog`, `Switch`, `Tooltip`, `Alert`, `Badge`, `Button`, `Checkbox` y `Label` de
    `src/components/ui/` (instalando con `shadcn@3.8.5` el que falte). Cero colores arbitrarios. La
    sección, los diálogos, los avisos y el badge quedan prolijos en light y dark, con foco visible; las
    animaciones duran ≤ 200 ms y respetan `motion-reduce`.
19. **SAQ-A.** Ningún archivo del SPA contiene un `input` de número de tarjeta, CVC o vencimiento, ni
    llama a `/v1/tokens/cards`. El único `<form>` del flujo es el contenedor del `<script>` del Widget
    en `lib/wompi-tokenize.ts`: no tiene campos propios de tarjeta, su envío se intercepta
    (`preventDefault`) sin navegar y de lo que agrega el Widget solo se lee el campo del token. La CSP
    (`vercel.json`) admite `https://checkout.wompi.co` en `script-src`, `frame-src` y `form-action`, y
    cualquier otro origen que la tarea 0 vea en el modo tokenización; `vercel-config.test.ts` lo
    comprueba. `check-bundle-secrets` sigue en verde.
20. **Aislamiento multi-tenant.** No hay código de backend nuevo. La UI solo usa los cuatro endpoints
    de HU-BILL-04 y `GET /billing/subscription`/`GET /billing/payments`, que toman el `tenantId` del
    token y ya tienen sus tests de aislamiento (HU-BILL-04 CA 23). Ninguna petición nueva envía
    `tenantId`, y las claves de query no incluyen datos de otro tenant.
21. **Calidad.** `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y
    `pnpm --filter @sofiapp/web test` en verde, con la suite existente de Facturación adaptada a los
    campos nuevos. `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` siguen en
    verde, sin cambios.

## Dependencias

- **Requiere (en `develop`):**
  - [HU-BILL-04](../HU-BILL-04-automatic-renewal-backend/spec.md): los cuatro endpoints, `autoRenew` y
    `renewal` en `GET /api/billing/subscription`, `origin` en el historial y los mensajes de los
    `AppError`.
  - [HU-BILL-08](../HU-BILL-08-simple-billing-checkout/spec.md): `BillingPage`, el modal de compra
    (`useCheckoutStore.openPurchase`), `renewableSelection`, `lib/wompi-widget.ts` y el perfil fiscal.
  - [HU-BILL-11](../HU-BILL-11-subscription-gating-ui/spec.md): el patrón de tooltip sobre un control
    deshabilitado y la suite de Facturación con el `QueryClient` nuevo.
  - HT-PAY-05: CSP de `vercel.json` con su test y `check-bundle-secrets`.
  - ADR 0026 (decisiones 2, 3, 5, 8 y 9).
- **Habilita:** HU-SAAS-07 (sigue en la cadena) y las pruebas de renovación por la UI del checklist de
  HT-PAY-06.
