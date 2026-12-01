# HU-BILL-08 — Facturación simple: plan contratado a la vista y modal de compra con dos aceptaciones y regla de mejora (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Fila 4 del plan `docs/plans/04-catalogo-planes-y-checkout-simple.md` (alcance §4
> «HU-BILL-08», decisiones D8, D9 y D10). Aplica el ADR 0024 §5 (regla de mejora) y §6 (dos
> aceptaciones), reutiliza `PlanCard`/`FeaturedGlow`/`catalogPlanToCardData` de **DSN-05** y
> `PlanPeriodPicker` (con `disabledReasons`) y `restrictToPeriod` de **HU-SAAS-05**. Rehace la pantalla
> de **HU-BILL-02** y conserva lo de **HU-BILL-03** (nota de suspensión) y **HU-BILL-07** (facturas).

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que define esta spec va en inglés (funciones, tipos,
> claves JSON nuevas `daysRemaining`, `plan`, `profileCount`, `limits.admins`, componentes, tests). Los
> campos legados (`estado`, `periodo`, `vigenciaHasta`, `aceptaciones`, `tokenAceptacionWompi`,
> `limites`, `perfilesPermitidos`, valores `activa`/`vencida`/`sin_plan`…) se leen y escriben tal cual,
> **solo en el borde**. Textos de UI y mensajes de `AppError`, en español.

## Historia

> Como **usuario principal** de una empresa quiero abrir `Configuración → Facturación` y ver de un
> vistazo qué plan tengo, hasta cuándo y qué he pagado, sin formularios por delante; y cuando quiera
> pagar, renovar o mejorar, hacerlo en un solo modal por pasos, aceptando solo lo de SofiApp, sin poder
> bajar de plan por mi cuenta.

## Objetivo

Hoy `/settings/billing` (HU-BILL-02) es un formulario largo siempre a la vista: selector de periodo
global, cards propias (`PlanOptionCard` + `PeriodToggle`), el formulario fiscal completo con el DV
escrito a mano, **cuatro** casillas (dos de Wompi con sus tokens) y el resumen. Esta spec:

1. **Backend (D8, D9):**
   - Deja el pago con **dos** aceptaciones de SofiApp: `POST /api/billing/attempts` ya no pide ni
     valida tokens de Wompi, `GET /api/billing/terms` deja de consultar `/merchants/info`, y los tokens
     pasan a ser opcionales en `payment.aceptaciones` (los pagos anteriores siguen válidos).
   - Aplica la **regla de mejora** en `createAttempt`: con suscripción vigente, un plan de `tier`
     menor que el actual responde **409** «Para bajar de plan, contáctanos»; el mismo `tier` o uno
     mayor se permite.
   - Amplía `GET /api/billing/subscription` con los datos de la card del plan contratado (incluidos
     `tier` y `featured`) y los días restantes, y amplía el catálogo `GET /api/billing/plans` con el
     límite de administradores y el **número** de perfiles permitidos, para que la card del admin
     muestre las mismas capacidades que la del superadmin.
2. **Frontend (D10):** `/settings/billing` sin formularios a la vista (plan contratado o estado vacío,
   resumen fiscal, historial con facturas) y un **modal de compra en tres pasos** (plan → datos de
   facturación → resumen y pago) que se abre con «Ver planes», «Renovar», «Mejorar plan», «Editar» o
   la URL `?plans=open`.

## Alcance

**Incluye:**

- **Backend — aceptaciones (D9, ADR 0024 §6):**
  - `createAttemptSchema`: `acceptances` estricto con solo `{ sofiTermsVersion, dataPolicyVersion }`.
    Unas claves de Wompi en `acceptances` responden 400 (body estricto, como hoy con cualquier clave
    extra).
  - `validateAcceptances` compara solo las dos versiones con `LEGAL_TERMS_VERSION` /
    `LEGAL_POLICY_VERSION` (409 «Los términos cambiaron; acéptalos de nuevo» si no coinciden). Se
    retira la caché de tokens.
  - `GET /api/billing/terms` devuelve solo `{ sofiapp: ILegalDocument[] }` y no llama al proveedor.
  - `payment.aceptaciones.tokenAceptacionWompi` y `tokenDatosPersonalesWompi` pasan a
    `required: false` (y opcionales en `IAceptaciones`). Sin migración. Los pagos nuevos no los llevan.
  - `IPaymentProvider.obtenerTokensAceptacion()` se conserva (respaldo del ADR 0024 y sonda del panel
    de HU-BILL-01), sin cambios.
- **Backend — regla de mejora (D8, ADR 0024 §5):** en `createAttempt`, después de validar plan y
  precio y antes del perfil fiscal: si la suscripción del tenant del token está vigente (`activa` y
  `vigenciaHasta > now`) y el plan pedido tiene un `tier` menor que el del plan vigente → `AppError`
  409 «Para bajar de plan, contáctanos». Sin plan, con el plan vencido, o si alguno de los dos `tier`
  no existe (plan legado sin nivel o plan borrado), no hay restricción.
- **Backend — suscripción del tenant:** `GET /api/billing/subscription` añade:
  - `plan`: la card del plan contratado con la misma forma y allow-list que el catálogo
    (`ICatalogPlan`, con `tier`, `featured`, límites, `profileCount` y los precios de los periodos que
    tienen precio hoy), aunque el plan ya no esté activo o no sea pagable; `null` sin plan.
  - `daysRemaining`: días enteros que faltan (redondeo hacia arriba) si la suscripción está `activa` y
    `vigenciaHasta > now`; `0` si está `activa` con la fecha ya pasada; `null` en `vencida` y
    `sin_plan`.
  - Se mantienen `planName` y `pendingReactivation`; sigue sin exponer la auditoría.
- **Backend — catálogo:** `ICatalogPlan.limits` gana `admins` (`limites.administradores`) y
  `ICatalogPlan` gana `profileCount` (cantidad de `perfilesPermitidos`). Nunca la lista de perfiles ni
  datos de costeo. Un solo constructor de la card del catálogo, compartido por `/plans` y
  `/subscription`.
- **Frontend — `/settings/billing` (D10):**
  - **Con plan vigente** (`activa`): la card del plan contratado (`PlanCard` en modo `display`, con el
    brillo si es `featured`, restringida al periodo contratado), el estado, el periodo, la vigencia
    («Vigente del … al …») y los días restantes, y los botones «Renovar» y «Mejorar plan». Debajo, el
    resumen de los datos de facturación con «Editar», y el historial de pagos con las facturas.
  - **Sin plan o vencida:** un estado vacío claro («Aún no tienes un plan» / «Tu plan {X} venció el …»)
    con el CTA «Ver planes». El historial se muestra si hay pagos.
  - Se mantiene la nota de suspensión (`PendingReactivationNotice`, D5 del plan 03).
  - Ningún formulario, casilla ni selector de periodo en la página.
- **Frontend — modal de compra** (`Dialog` de shadcn, tres pasos con progreso visible):
  1. **Plan:** `PlanPeriodPicker` con los planes pagables. Con plan vigente, los de `tier` menor
     aparecen deshabilitados con «Contáctanos para bajar de plan».
  2. **Datos de facturación:** si el perfil está completo, un resumen (sin formulario) con «Editar»;
     si no, el formulario simplificado. El DV del NIT se calcula con `nit-check-digit.ts` y solo se
     muestra (no se escribe). Las responsabilidades fiscales quedan plegadas en «Opciones avanzadas»
     (`Accordion`), con `R-99-PN` por defecto.
  3. **Resumen y pago:** plan, periodo, base, IVA y total (tal como los da el backend), una línea con
     lo que pasa con la vigencia, las **dos** casillas de SofiApp (Términos y Condiciones; Privacidad y
     Tratamiento de Datos) y «Pagar», que abre el Widget de Wompi. Volver de Wompi sigue llevando a
     `BillingReturnPage`.
  - Puertas: «Ver planes» y «Mejorar plan» abren el paso 1 sin selección; «Renovar» abre el paso 1
    con el plan y el periodo actuales elegidos; «Editar» (resumen fiscal de la página) abre el modal
    solo con el paso de datos de facturación, en modo edición, y se cierra al guardar.
  - `/settings/billing?plans=open` abre el modal en el paso 1 (lo usará HU-BILL-09); al cerrarlo se
    quita el parámetro de la URL. «Intentar de nuevo» de `BillingReturnPage` lleva a esa URL.
- **Frontend — retiro:** `PlanOptionCard`, `PeriodToggle` y `SubscriptionSummaryCard` dejan de
  existir; `LegalAcceptance` pasa a dos casillas sin nada de Wompi; `useCheckoutStore` guarda solo dos
  aceptaciones y el estado del modal.
- **Docs:** `docs/api-contract.md` (filas de `/plans`, `/subscription`, `/terms`, `/attempts`).
  `docs/data-model.md`, `docs/domain.md` y `docs/integrations/wompi.md` ya los actualizó el ADR 0024:
  solo se revisa que coincidan y se anota el resultado de la prueba en sandbox (ver CA 19).

**Fuera (y a dónde va):**

- Aviso en el app shell y botón «Ver planes» fuera de Facturación → **HU-BILL-09** (aquí solo queda
  lista la URL `?plans=open`).
- Bajar de plan por autoservicio, prorrateo o crédito por el tiempo no usado (fuera del plan 04).
- Cambiar la API de `PlanCard`, `FeaturedGlow` o `PlanPeriodPicker` → **DSN-05** / **HU-SAAS-05**
  (aquí solo se consumen).
- Cambiar la regla de vigencia: sigue la de D3 del plan 03 / ADR 0023 §6 (HU-BILL-03), sin cambios.
- Paywall o bloqueo por falta de pago; renovación automática y tarjeta guardada (HU-BILL-04); salida a
  producción (HT-PAY-06).
- Migrar a inglés los campos legados de `Payment`, `Subscription` y `Plan` (regla 8).
- Implementar el **respaldo** del ADR 0024 (línea legal + tokens vigentes): solo se activa si la
  prueba en sandbox muestra que el Widget no recoge la aceptación de Wompi; en ese caso se abre con su
  propia spec (los tokens ya quedan opcionales y `obtenerTokensAceptacion` se conserva).

## Criterios de aceptación

1. **Intento sin tokens de Wompi.** `POST /api/billing/attempts` con `{ planId, period, acceptances:
   { sofiTermsVersion, dataPolicyVersion } }` vigentes responde **201** con `DatosCheckout`; el
   `payment` creado guarda en `aceptaciones` las dos versiones, `aceptadoEn` e `ip`, y **no** tiene
   `tokenAceptacionWompi` ni `tokenDatosPersonalesWompi`. El proveedor **no** recibe ninguna llamada a
   `obtenerTokensAceptacion`.
2. **Versiones viejas y body estricto.** Con una versión de términos o de política distinta de la
   vigente → **409** «Los términos cambiaron; acéptalos de nuevo», sin crear pago. Con
   `wompiAcceptanceToken` (o cualquier clave extra) en `acceptances`, o sin una de las dos versiones →
   **400**.
3. **Pagos anteriores válidos.** Un `payment` con los dos tokens de Wompi (creado antes) sigue
   leyéndose, transicionando (webhook, consulta, conciliación) y listándose en el historial sin error;
   uno nuevo sin tokens pasa la validación del modelo.
4. **Términos.** `GET /api/billing/terms` responde 200 con `{ sofiapp: [terms, privacy, data-policy] }`
   (`type`, `title`, `url`, `version`), sin la clave `wompi`, y sin llamar al proveedor (también si
   Wompi está caído).
5. **Regla de mejora: bajar → 409.** Con suscripción `activa` y `vigenciaHasta > now` en un plan de
   `tier` 2, un intento con un plan pagable de `tier` 1 responde **409** «Para bajar de plan,
   contáctanos» y no crea pago, aunque la petición se arme a mano.
6. **Regla de mejora: renovar y subir.** En la misma situación, un intento con el mismo plan, con otro
   plan del mismo `tier` o con uno de `tier` mayor responde 201.
7. **Regla de mejora: sin restricción.** Sin suscripción (`sin_plan`), con la suscripción `vencida`,
   con `activa` pero `vigenciaHasta <= now`, o cuando el plan vigente o el pedido no tienen `tier`, se
   puede elegir cualquier plan pagable (201).
8. **Suscripción con la card del plan.** `GET /api/billing/subscription` de un tenant con plan devuelve
   `plan` con `{ id, name, description, tier, featured, limits: { users, admins, messagesPerMonth,
   leads, campaignsPerMonth }, profileCount, prices }` (aunque el plan esté inactivo) y
   `daysRemaining` según la regla de alcance (vectores: faltan 36 h → 2; faltan 24 h → 1; vencida →
   `null`; `sin_plan` → `plan: null`, `daysRemaining: null`). No contiene `perfilesPermitidos`,
   `costoEstimado`, `fotografiaFinanciera`, `precio`, `activatedBy` ni `planChangedBy` (test por
   claves).
9. **Catálogo ampliado.** Cada plan de `GET /api/billing/plans` trae `limits.admins` y `profileCount`
   (número). El JSON no contiene `perfilesPermitidos` ni ningún dato de costeo (test por claves).
10. **Página con plan: nada de formularios.** Con suscripción `activa`, `/settings/billing` muestra la
    card del plan contratado en modo `display` (sin `radio` ni `Select` de periodo), con «Recomendado»
    y el borde si `featured`, el estado «Activa», el periodo, «Vigente del … al …», «Quedan N días»
    («Queda 1 día» con 1; «Vence hoy» con 0), «Renovar» y «Mejorar plan», el resumen de datos de facturación con «Editar» y el
    historial con la columna de factura. No hay ningún `form`, `textbox`, `checkbox`, `radio` ni
    `combobox` en la página con el modal cerrado.
11. **Página sin plan o vencida.** Con `sin_plan` se ve «Aún no tienes un plan» y el CTA «Ver planes»;
    con `vencida`, «Tu plan {X} venció el …» y el mismo CTA. Ni «Renovar» ni «Mejorar plan». La nota de
    suspensión aparece cuando `pendingReactivation` es `true`.
12. **Botones según el catálogo.** «Mejorar plan» solo aparece si el catálogo tiene algún plan de
    `tier` mayor que el vigente. «Renovar» solo aparece si el plan vigente está en el catálogo
    pagable; si no, se ofrece «Ver planes».
13. **Modal: paso 1.** El modal muestra el progreso «1 Plan · 2 Datos de facturación · 3 Resumen» con
    el paso actual marcado (`aria-current="step"`). Con plan vigente de `tier` 2, las cards de `tier` 1
    están deshabilitadas con el texto «Contáctanos para bajar de plan» (enlazado por
    `aria-describedby`) y no se pueden elegir; las de `tier` 2 y 3 sí. Sin plan o vencida, ninguna se
    deshabilita por nivel. «Continuar» está deshabilitado sin selección. «Renovar» abre con el plan
    actual y su periodo ya elegidos.
14. **Modal: paso 2.** Con el perfil completo se muestra el resumen de los datos (sin `form`) con
    «Editar» y «Continuar» lleva al paso 3. Con el perfil incompleto se muestra el formulario: con NIT
    no hay campo para el DV y se ve «DV {n}» calculado al escribir el número; las responsabilidades
    están plegadas en «Opciones avanzadas» y, si el perfil no tenía ninguna, se envía `['R-99-PN']`.
    Guardar envía `checkDigit` calculado (o `null` si no es NIT) y, al guardar bien, avanza al paso 3.
15. **Modal: paso 3 y aceptaciones.** El resumen muestra plan, periodo, base, IVA y total del catálogo,
    y una línea de vigencia («Los N meses se suman a tu vigencia actual, hasta el …» con plan vigente;
    «Tu plan queda vigente desde que se apruebe el pago» sin él). Hay **exactamente dos** casillas con
    enlace a sus documentos, ninguna de Wompi; «Pagar» está deshabilitado hasta marcar las dos. Al
    pagar se envía `acceptances: { sofiTermsVersion, dataPolicyVersion }` con las versiones de
    `GET /terms`, el modal se cierra y se abre el Widget; al terminar va a
    `/settings/billing/return?ref=…`.
16. **Errores del pago.** Un 409 muestra el mensaje del backend; si es de términos, las casillas se
    reinician y los términos se vuelven a pedir. Un 429 muestra su mensaje. El modal no se cierra ante
    un error.
17. **URL y edición.** `/settings/billing?plans=open` abre el modal en el paso 1; al cerrarlo, la URL
    queda en `/settings/billing` (sin el parámetro, con `replace`). «Editar» del resumen fiscal de la
    página abre solo el paso de datos en modo edición y se cierra al guardar. «Intentar de nuevo» de
    `BillingReturnPage` navega a `/settings/billing?plans=open`.
18. **Regla 7 y tema.** Antes de escribir los componentes se invocan `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`; se usan `Dialog`, `Button`, `Badge`,
    `Card`, `Checkbox`, `Accordion`, `Input`, `Select`, `Alert` y `PlanCard`/`PlanPeriodPicker`; cero
    colores arbitrarios; todo legible en light y dark; el halo de la card destacada no queda recortado
    por el `Dialog`; transiciones de paso ≤ 200 ms con `motion-reduce`.
19. **Sandbox de Wompi.** Antes del merge se comprueba en sandbox que el Widget, abierto sin
    `acceptance_token`, muestra y exige la aceptación de Wompi, y se deja constancia (fecha y
    resultado) en `docs/integrations/wompi.md` §6. Si no fuera así, se detiene el merge y se abre la
    spec del respaldo del ADR 0024.
20. **Aislamiento multi-tenant.** El principal de A no ve en `GET /api/billing/subscription` ni en
    `GET /api/billing/payments` nada de B; la regla de mejora de A usa **solo** la suscripción de A (que
    B tenga un plan de `tier` mayor no bloquea ni habilita nada en A); un `tenantId` en body, query o
    params no cambia nada. Toda lectura de `subscriptions` y `payments` va por `*Scoped` con el
    `tenantId` del token.
21. **Calidad.** `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde;
    `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y
    `pnpm --filter @sofiapp/web test` en verde (incluido `check-bundle-secrets`).

## Dependencias

- **Requiere (en `develop`):** HU-BILL-02 (endpoints `/api/billing/*`, `createAttempt`, perfil fiscal,
  Widget, `BillingReturnPage`), HU-BILL-03 (activación por pago y regla de vigencia, `obtenerSuscripcion`,
  `PendingReactivationNotice`), HU-BILL-07 (facturas en el historial), HT-PAY-05 (limitador y CSP).
- **Requiere (cadena, sin implementar aún; se usan como contrato):** HU-SAAS-04 (`tier`, `featured`,
  `savingsPct` en `GET /api/billing/plans`, orden por `tier`), DSN-05 (`PlanCard` `display`/
  `selectable`, `FeaturedGlow`, `catalogPlanToCardData`, nota del halo y el `overflow` del `Dialog`),
  HU-SAAS-05 (`PlanPeriodPicker` con `disabledReasons`/`defaultPeriods`, `restrictToPeriod`). Esta rama
  parte de `feat/HU-SAAS-05`.
- **ADR:** 0024 §5 y §6 (y su respaldo), 0023 (precio por periodo y vigencia), 0021 (enmendado en las
  aceptaciones), 0005 (dinero), y `docs/multi-tenancy.md`.
- **Habilita:** HU-BILL-09 (reusa `GET /api/billing/subscription` con `daysRemaining` y la URL
  `?plans=open`).
- **Riesgo de despliegue:** el body de `/attempts` cambia de forma incompatible (tokens → 400). Backend
  y frontend se despliegan juntos; una pestaña abierta con la versión anterior recibe 400 y se arregla
  recargando. Se acepta (D9 pide el body estricto).
