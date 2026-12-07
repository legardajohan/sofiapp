# 05 — Alta de empresa sin plan, pago primero y bloqueo por falta de pago: hoja de ruta de SPECs

> Fuente: conversación con Johan del 2026-12-01, sobre `develop` (con los planes 01 y 04 ya
> fusionados: HU-SAAS-05, DSN-05, HU-BILL-08/09). No redefine reglas: manda el `CLAUDE.md` raíz,
> `docs/multi-tenancy.md` y los ADR 0005, 0021, 0022, 0023 y 0024.

**Estado:** aprobado

## Contexto

Hoy el superadmin crea la empresa, le elige plan y periodo y la deja activa a mano (HU-SAAS-05, D6
del plan 04). Además, la app no se bloquea nunca: `requireActiveTenant` existe, pero ninguna ruta lo
usa. El plan 01 (D6) y el plan 04 («Fuera») dejaron el bloqueo fuera a propósito, y ninguna spec
pendiente del plan 01 lo cubre (solo quedan HU-BILL-04, renovación automática, y HT-PAY-06,
producción).

Flujo nuevo:
1. El superadmin da de alta la empresa y su usuario principal, sin plan.
2. El usuario principal entra y aterriza en Facturación. El resto de la app está deshabilitado.
3. El usuario principal elige su plan y paga en Wompi.
4. El webhook activa la suscripción (HU-BILL-03, ya existe) y se habilita todo.

Esta iniciativa también incluye tres retoques visuales que pidió Johan y un control para que los
precios no se carguen en USD.

## 1. Objetivo y límites

Ninguna empresa opera sin una suscripción vigente: la que no ha pagado, o la que dejó vencer su plan,
solo puede pagar. El alta de empresa ya no ofrece plan y muestra al usuario principal integrado en el
formulario. Las cards de planes quedan más sobrias. Los precios de los planes no se pueden guardar
por debajo de un mínimo en COP.

**Se verifica cuando:**
- Crear una empresa no muestra planes y exige el usuario principal. La empresa nace sin suscripción.
- El usuario principal de una empresa sin plan, o con el plan vencido, entra directo a
  `/settings/billing` con el modal de compra abierto. El resto de la navegación aparece deshabilitado.
- Cualquier ruta operativa de la API responde **402** para ese tenant, aunque se fuerce la petición.
  Facturación, auth y cambio de contraseña siguen abiertos.
- Sin plan vigente no se pueden crear usuarios, porque `/api/users` también queda bloqueado.
- Con el plan vencido, los usuarios no principales ven «Tu empresa no tiene un plan activo» y el
  worker no responde con IA ni envía campañas. Los mensajes entrantes se siguen guardando.
- Pagar en Wompi desbloquea la app sin recargar a mano.
- El `Select` de periodo de la `PlanCard` es compacto y no rompe el borde en el diálogo del
  superadmin.
- El plan destacado seleccionado conserva su cara opaca: el borde sigue girando y la cara muestra un
  barrido de luz sutil. Ya no se ve el centro de colores.
- No se puede guardar un precio de plan por debajo del mínimo en COP.

**Fuera:**
- Periodo de gracia y prueba gratuita: no hay ninguno de los dos.
- Script de migración de empresas: las que están hoy en `prueba` sin plan quedan bloqueadas al
  desplegar y pagan al entrar (decisión de Johan).
- Precios en USD convertidos con la TRM: los precios siguen en COP (D3 del plan 01).
- Corregir los precios ya cargados: Johan los corrige en la UI.
- Renovación automática (HU-BILL-04), salida a producción (HT-PAY-06), prorrateo y bajar de plan por
  autoservicio.
- Avisos por correo de vencimiento o bloqueo.
- Migrar a inglés los campos legados (`estado`, `precios`, `vigenciaHasta`…), según la regla 8.

## 2. Decisiones de base

| # | Decisión |
|---|---|
| D1 | **Alta sin plan.** `createTenantSchema` deja de aceptar `plan`. La empresa nace sin suscripción. «Activar o renovar» y «Cambiar plan» del superadmin se conservan en el detalle de la empresa como salida manual (transferencias, cortesías). |
| D2 | **Usuario principal obligatorio al crear.** `adminUser` pasa a ser obligatorio en `createTenantSchema` y se crea como principal (`esPrincipal: true`, AUTH-05) en la misma transacción. En el formulario es una sección siempre visible, sin el botón de ocultar. |
| D3 | **Tenant habilitado** = tenant no `suspendido` **y** suscripción vigente (`isSubscriptionCurrent`, `billing-plan-rules.ts`). No hay gracia: `sin_plan` y `vencida` bloquean. |
| D4 | **Bloqueo en backend** con un middleware nuevo, `requireCurrentSubscription`. Responde **402** con un código estable (`SUBSCRIPTION_REQUIRED`) y un mensaje en español. Se monta **después de `requireTenant`** en todas las rutas de tenant. Quedan exentas `auth`, `billing`, `invoices`, el cambio de contraseña, `/auth/me` y los datos fiscales del tenant que pide el modal de compra. Se cumple D7 del plan 01: facturación nunca se bloquea. Superadmin y webhooks no pasan por este middleware. |
| D5 | **Bloqueo en el worker.** `ai-reply`, `flow-runtime`, `campaign-broadcast` y `campaign-schedule` verifican D3 antes de actuar y descartan el trabajo de un tenant no habilitado, sin reintentos y con un log sin PII. `inbound-message` y `media-ingest` siguen guardando lo que llega, para que no se pierda. |
| D6 | **Bloqueo en la UI.** Guard de ruta con `GET /api/billing/subscription`. El principal se redirige a `/settings/billing?plans=open` y la navegación se ve deshabilitada (con un tooltip). El no principal ve una pantalla «Tu empresa no tiene un plan activo, contacta a tu administrador» con cerrar sesión. El `apiClient` trata el 402 como la señal para revalidar la suscripción. El `BillingNoticeBanner` (HU-BILL-09) se oculta mientras haya bloqueo, porque es redundante. |
| D7 | Este ADR **enmienda la D6 del plan 01** («no se suspende el tenant») y el «Fuera» del plan 04 («Paywall»). El estado `suspendido` del tenant sigue siendo decisión del superadmin. |
| D8 | **Precio mínimo en COP.** `createPlanSchema` y `updatePlanSchema` rechazan precios por periodo por debajo de `MIN_PLAN_PRICE_COP`, una constante del backend con su gemelo en `packages/shared`. El `PlanForm` etiqueta cada campo «COP, IVA incluido» y muestra el valor formateado en vivo. Cobrar no cambia: ya es COP → `amountInCents`. |
| D9 | **`PlanCard`:** el `Select` de periodo es compacto (`size="sm"`, ancho al contenido, `h-8 text-xs`) y no se sale de la card en diálogos angostos. Al seleccionar el plan destacado, la cara sigue opaca: el estado elegido se marca con un borde o anillo `primary` y una capa encima, nunca con un fondo translúcido. Esa capa lleva un **barrido de luz sutil**: un degradado lineal que cruza una vez al seleccionar y luego en bucle lento, sin moverse con `prefers-reduced-motion`. Las cards normales seleccionadas usan el mismo patrón opaco. |

## 3. Ruta de SPECs (orden de dependencia)

| Orden | ID | Tipo | Título | Depende de |
|---|---|---|---|---|
| 0 | **ADR-0025** | docs | Pago primero: alta sin plan, tenant habilitado por suscripción vigente y bloqueo (402) en API, worker y UI | develop |
| 1 | **HU-SAAS-06** | `/sdd-spec-quick` | Alta de empresa sin plan con usuario principal obligatorio y precio mínimo en COP | ADR-0025 |
| 2 | **DSN-06** | `/sdd-spec-quick` | `PlanCard`: select de periodo compacto y selección opaca con barrido de luz en el destacado | 1 |
| 3 | **HU-BILL-10** | `/sdd-spec` | Bloqueo por falta de pago en backend: `requireCurrentSubscription` (402) y pausa del worker | 2 |
| 4 | **HU-BILL-11** | `/sdd-spec` | Bloqueo por falta de pago en la UI: guard, redirección a Facturación y pantalla para no principales | 3 |

Regla SDD: una spec a la vez y en este orden. Cada rama parte de la anterior y se fusionan a
`develop` en orden, con merge commit. Cada una se cierra con los comandos de calidad del `CLAUDE.md`
en verde.

## 4. Alcance por SPEC

### ADR-0025 — Pago primero y bloqueo por falta de pago
- Registra D1, D3, D4, D5, D6 y D7. Enmienda la D6 del plan 01 y el «Fuera» del plan 04.
  Complementa ADR 0021 y ADR 0024.
- Define la lista cerrada de rutas exentas (D4) y el contrato del 402: código `SUBSCRIPTION_REQUIRED`
  y forma del cuerpo según `docs/api-contract.md`.
- Actualiza los documentos:
  - `docs/domain.md`: glosario de «tenant habilitado» y transición sin plan → activa (pago) → vencida
    (bloqueo).
  - `docs/api-contract.md`: el 402.
  - `docs/product.md`: el flujo de alta.

### HU-SAAS-06 — Alta sin plan, usuario principal y precio mínimo
- **Backend:**
  - `tenant.validation.ts`: quita `plan` de `createTenantSchema` y hace obligatorio `adminUser`.
  - `createTenant`:
    - deja de llamar a `activateSubscriptionManually`;
    - crea el usuario como principal en la misma transacción.
  - `plan.validation.ts` y `MIN_PLAN_PRICE_COP` (D8).
- **Frontend** (regla 7: las tres skills de diseño y shadcn antes de escribir; light y dark):
  - `TenantForm.tsx`:
    - quita el `PlanPeriodPicker` y el aviso «Se activa hoy…»;
    - la sección «Usuario principal» va siempre visible, como un `fieldset` con leyenda y una línea de
      ayuda («Con este usuario la empresa entra a pagar su plan»), con el mismo ritmo visual que el
      resto del formulario;
    - borra el toggle `▲/▼` y el estado `showAdmin`;
    - el formulario deja de pedir `plans` como prop y ya no se cargan los planes en esa pantalla.
  - `PlanForm.tsx`: etiqueta «COP, IVA incluido», vista previa formateada y el error del mínimo.
- **Tests:**
  - Crear sin `adminUser` responde 400.
  - Crear con `plan` en el cuerpo responde 400 o lo descarta, sin que se cree ninguna suscripción.
  - La empresa creada no tiene suscripción y su usuario es principal.
  - Un precio por debajo del mínimo responde 400.
  - Aislamiento: el principal creado pertenece solo a su tenant.

### DSN-06 — `PlanCard` sobria
- Regla 7: las tres skills de diseño antes de escribir. Se usa el `Select` de shadcn y se ve bien en
  light y dark.
- `PlanCard.tsx`:
  - Trigger compacto (D9).
  - El estado `selected` deja `bg-primary/5` por un anillo `primary` con la cara opaca (`bg-card`).
- `index.css`: nueva capa `.featured-glow-sweep`.
  - Un pseudo-elemento con un `linear-gradient` de luz, con baja opacidad y tokens de primer plano.
  - Se desplaza con `transform` en una animación lenta.
  - Solo en el destacado seleccionado.
  - Con `motion-reduce`, sin animación.
  - El brillo del borde (`.featured-glow`) no cambia.
- Revisar el diálogo del superadmin («Activar o renovar», «Cambiar plan») y el modal de compra:
  ninguna card se desborda.
- **Tests:**
  - El destacado seleccionado lleva la clase del barrido y no tiene fondo translúcido.
  - El trigger del periodo lleva la variante compacta.
  - Accesibilidad: rol, nombre y estado siguen iguales.

### HU-BILL-10 — Bloqueo en backend
- `middlewares/require-current-subscription.middleware.ts`:
  - Lee el tenant del token, nunca del body ni de los params.
  - Resuelve D3 con el repositorio scoped y `isSubscriptionCurrent`.
  - Responde 402 con un `AppError` con código.
- Una función de dominio `isTenantEnabled(tenantId, now)` en `billing/`, que reutilizan el middleware
  y el worker.
- Montaje en la cadena de cada router de tenant, justo después de `requireTenant`, salvo las
  exentas (D4).
- Un **test de inventario** recorre los routers montados en `app.ts` y falla si una ruta de tenant no
  exenta no tiene el middleware, para que una ruta nueva no se salte el bloqueo.
- Worker (D5): una guarda al inicio de los procesadores `ai-reply`, `flow-runtime`,
  `campaign-broadcast` y `campaign-schedule`.
- Se retira o se reescribe sobre D3 el `requireActiveTenant` actual, que no se usa y compara solo
  `estado === 'activo'`.
- **Tests:**
  - Sin plan → 402.
  - Vencida → 402.
  - Vigente → pasa.
  - Suspendido con plan vigente → 402.
  - Las rutas de facturación responden con el plan vencido.
  - `/api/users` con POST → 402 sin plan.
  - El worker no llama al LLM ni a Meta para un tenant bloqueado, y el mensaje entrante sí se guarda.
  - Aislamiento: bloquear A no afecta a B.

### HU-BILL-11 — Bloqueo en la UI
- Regla 7: las tres skills de diseño y shadcn (`Tooltip`, `Card`, `Button`). Se ve bien en light y
  dark.
- `RequireCurrentSubscription`: un guard en `AppLayout` o en el router, sobre la query de
  `GET /api/billing/subscription`.
  - Principal → `/settings/billing?plans=open`.
  - No principal → `SubscriptionRequiredScreen`.
- `nav-config.ts`: los ítems se ven deshabilitados con «Activa tu plan para usar esta sección» y solo
  Facturación queda habilitada.
- `apiClient`: si responde 402, se invalida la query de la suscripción. No se cierra la sesión.
- `BillingReturnPage`: cuando el pago queda aprobado, se invalida la suscripción y se navega al
  inicio.
- `BillingNoticeBanner`: se oculta mientras haya bloqueo.
- **Tests:**
  - El guard redirige al principal y muestra la pantalla al no principal.
  - Con un plan vigente no hace nada.
  - Un 402 provoca la revalidación.
  - Los ítems de navegación se ven deshabilitados.

## 5. Controles y trazabilidad

| Riesgo | Control | SPEC |
|---|---|---|
| Saltarse el bloqueo forzando la API | 402 en el backend y no solo en la UI | HU-BILL-10 |
| Una ruta nueva olvida el middleware | Test de inventario sobre los routers montados | HU-BILL-10 |
| Bloquear la facturación impide pagar | Lista cerrada de exentas y test «vencida puede pagar» | ADR-0025, HU-BILL-10 |
| Costo de IA y Meta sin cobro | Guarda en los procesadores del worker | HU-BILL-10 |
| Perder mensajes de clientes durante el bloqueo | `inbound-message` y `media-ingest` siguen guardando | HU-BILL-10 |
| Empresa creada sin nadie que pueda pagar | `adminUser` obligatorio y principal | HU-SAAS-06 |
| Precio cargado en USD que Wompi rechaza por el mínimo | `MIN_PLAN_PRICE_COP` en Zod y vista previa en COP | HU-SAAS-06 |
| Bloqueo de empresas en uso al desplegar | Aceptado por Johan: todas pagan al entrar. Se avisa a los clientes antes de desplegar | HU-BILL-11 |
| Fuga entre tenants en el chequeo de suscripción | Tenant del token, repositorio scoped y tests de aislamiento | HU-BILL-10 |

## 6. Preguntas abiertas (resolver en la spec que corresponde)

1. **HU-SAAS-06:** el valor de `MIN_PLAN_PRICE_COP`. Hay que confirmar en la documentación de Wompi
   el monto mínimo por transacción con tarjeta. Sugerido: el mínimo de Wompi redondeado hacia arriba,
   o un piso de negocio mayor, por ejemplo 10.000 COP, si Johan lo prefiere.
2. **HU-BILL-10:** si `campaign-schedule` cancela la campaña programada de un tenant bloqueado o solo
   la omite y la reintenta al reactivarse. Sugerido: omitirla y marcarla como «no enviada: plan
   inactivo».
3. **HU-BILL-11:** si la pantalla de inicio después de pagar es el dashboard o la configuración de
   WhatsApp, que es el primer paso del onboarding.

Resueltas con Johan (2026-12-01):
- ~~¿Es correcto el flujo?~~ Sí: alta sin plan, pago primero y el webhook activa (D1).
- ~~Dónde se bloquea.~~ En el backend (402), en el worker y en la UI (D4–D6).
- ~~Qué bloquea.~~ `sin_plan` y `vencida`, sin gracia y sin prueba gratuita (D3).
- ~~Los no principales y el bot.~~ Ven un aviso. Sin pago no hay usuarios que crear, y con el plan
  vencido el bot se pausa (D5, D6).
- ~~Activación manual.~~ Se conserva en el detalle de la empresa, pero no al crearla (D1).
- ~~Empresas existentes en `prueba`.~~ Se bloquean todas.
- ~~El monto en Wompi.~~ Fue un error de carga en USD. Se corrige en la UI y se agrega un mínimo
  (D8).
