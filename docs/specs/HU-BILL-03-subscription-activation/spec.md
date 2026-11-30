# HU-BILL-03 — Activación automática y vigencia; activación manual con plan + periodo (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Es el primer paso de la cadena `docs/plans/03-facturacion-activacion-conciliacion-dian.md`
> (orden 1 de 3): un pago `APROBADO` activa la suscripción del tenant con su vigencia, y el
> superadmin activa a mano con el **mismo** modelo (plan + periodo). Hereda D1–D10 de
> `docs/plans/01-pasarela.md` y D1–D9 del plan de la cadena.

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que esta spec define es en inglés (funciones, tipos,
> campos nuevos `activatedBy`/`activatedAt`, claves JSON nuevas `period`, `subscription`,
> `pendingReactivation`). Los campos legados de `subscriptions`, `payments`, `plans` y `tenants`
> (`estado`, `periodo`, `vigenciaDesde`, `vigenciaHasta`, `origen`, `ultimoPagoId`, `planVersion`,
> `fotografiaFinancieraContratada`, valores `activa`/`mensual`/`prueba`…) se leen y escriben tal
> cual, **solo en el borde**; no se renombran aquí.

## Historia

> Como **usuario principal** de una empresa quiero que, al aprobarse mi pago, mi plan quede activo
> con la vigencia que pagué (sumada a la que me quedaba), sin esperar al superadministrador. Como
> **superadministrador** quiero activar a mano un plan con su periodo y ver hasta cuándo queda
> vigente, con el mismo resultado que un pago.

## Objetivo

Hoy un pago `APROBADO` no tiene efecto: `aplicarTransaccionProveedor` deja un hueco
(`// HU-BILL-03`) y la suscripción del tenant sigue `sin_plan`; la asignación manual de plan
(`PATCH /api/tenants/:id/plan`, HU-SAAS-02) solo escribe `Tenant.planId` y la fotografía financiera,
sin periodo ni vigencia. Esta spec:

1. Añade **una sola función de dominio** de activación por pago, llamada desde
   `aplicarTransaccionProveedor` cuando la transición a `APROBADO` se **aplica** (D1). Webhook,
   polling del retorno y conciliación (HT-PAY-03) la heredan sin código propio.
2. Calcula la vigencia con una función pura (D3): se suma desde `vigenciaHasta` si la suscripción
   sigue `activa` y vigente; si no, desde ahora. Meses de calendario, en UTC.
3. Garantiza que el mismo pago nunca suma dos periodos (D2) y que, de webhook y polling
   simultáneos, solo uno activa.
4. Convierte la activación manual en **plan + periodo obligatorios** (D4), escribiendo la misma
   `subscription` con `origen: 'manual'` y auditoría (`activatedBy`, `activatedAt`).
5. Aplica D5: un pago aprobado pasa el tenant de `prueba` a `activo`, pero **nunca** levanta un
   `suspendido`; al admin se le muestra la nota de contacto.
6. Muestra en el frontend la vigencia real (billing del admin, retorno) y pide el periodo en la
   asignación de plan del superadmin.

## Alcance

**Incluye:**

- **Dominio (`features/billing/`):**
  - `computeValidity(current, period, now)`: función pura (D3), meses de calendario en UTC con
    recorte al último día del mes (31 ene + 1 mes = 28/29 feb).
  - `activateSubscriptionFromPayment(tenantId, paymentId, options)`: lee el pago scoped, calcula la
    vigencia sobre la suscripción actual y escribe `estado: 'activa'`, `planId`, `planVersion`,
    `periodo`, `vigenciaDesde`, `vigenciaHasta`, `origen: 'pago'`, `ultimoPagoId`, `activatedAt`
    (y `activatedBy: null`). Idempotente por `ultimoPagoId` + escritura condicional (D2).
  - `activateSubscriptionManually(tenantId, planId, period, actorId)`: misma regla de vigencia,
    `origen: 'manual'`, `activatedBy: actorId`, `activatedAt`. **No** toca `ultimoPagoId`.
  - Ambas actualizan el tenant: `Tenant.planId`, `planContratadoVersion`, `fechaContratacion` y
    `fotografiaFinancieraContratada` reutilizando el flujo de `assignPlanToTenant` (HU-SAAS-02),
    y pasan `tenant.estado` de `prueba` a `activo` con escritura condicional; un tenant `activo`
    no cambia y uno `suspendido` **sigue `suspendido`** (D5).
- **Atomicidad:** en un pago, la transición `PENDIENTE → APROBADO` y la activación (suscripción +
  tenant) ocurren en **una misma transacción de Mongo**: o quedan las dos, o ninguna, y el pago
  sigue `PENDIENTE` para que lo reintente el webhook, el polling o la conciliación. Así no puede
  quedar un pago `APROBADO` con la suscripción sin activar.
- **Enganche en `aplicarTransaccionProveedor`** solo en la rama `tx.estado === 'APROBADO'` con
  transición aplicada. Los demás destinos (`RECHAZADO`, `ERROR`, `EXPIRADO`, `ANULADO`) y los
  `sin_cambio` no activan nada.
- **Punto de extensión para HU-BILL-07:** tras una activación por pago con resultado
  `activated`, dentro de la misma transacción, queda un comentario-marcador donde HU-BILL-07 creará
  la factura `pending_issue`. La activación manual **no** genera factura (no deja enganche).
- **API del superadmin:** `PATCH /api/tenants/:id/plan` (montado en `/api/admin/tenants`) exige
  `{ planId, period }` (Zod, `.strict()`; sin `period` → 400). Acepta cualquiera de los cuatro
  periodos **aunque el plan no tenga precio para él**. La respuesta es la del tenant más
  `subscription` (la suscripción resultante, con `activatedBy`/`activatedAt`). Cambio aditivo en
  la respuesta.
- **`PATCH /api/admin/tenants/:id`** pierde `planId` y su body pasa a `.strict()` (decisión de
  Johan, ver más abajo).
- **API del admin (usuario principal):**
  - `GET /api/billing/subscription` gana `pendingReactivation: boolean` (tenant `suspendido` +
    suscripción `activa` de `origen: 'pago'`).
  - `GET /api/billing/attempts/:reference` gana `pendingReactivation: boolean` (pago `APROBADO` +
    tenant `suspendido`).
- **Frontend (regla 7: skills de diseño, shadcn/ui, light y dark):**
  - Panel de la empresa del superadmin (`TenantUsagePanel` dentro del modal de edición): el
    `<select>` que asignaba el plan al cambiar se sustituye por un formulario explícito con plan y
    periodo **obligatorios** (los cuatro periodos), botón de confirmación y, al terminar, la
    vigencia resultante.
  - Formulario de edición de la empresa (`TenantForm`): se quita el selector de plan en modo
    edición (en el alta se conserva).
  - `/settings/billing`: la tarjeta de suscripción muestra plan, periodo y vigencia reales (ya
    existentes en la UI, ahora con datos) y la nota de D5 cuando `pendingReactivation`.
  - `/settings/billing/return`: el texto de `APROBADO` deja de decir "se activará en breve" (ya está
    activo) y, si `pendingReactivation`, muestra la nota de D5.
- **Docs:** `docs/data-model.md` (`subscriptions`: `activatedBy`, `activatedAt`, `periodo` con
  `mensual`; quitar "las escrituras llegan con HU-BILL-03"), `docs/domain.md` (vigencia: meses de
  calendario, 1/3/6/12 meses, D5 sobre `suspendido`) y `docs/api-contract.md` si lista el endpoint.

**Fuera (y a dónde va):**

- Barrido de pendientes, expiración de checkouts abandonados y marca `vencida` → **HT-PAY-03**
  (reutiliza `aplicarTransaccionProveedor`, sin camino nuevo).
- Factura `pending_issue` al activar por pago → **HU-BILL-07** (aquí solo el marcador).
- Prorrateo, cambio de plan a mitad de vigencia con ajuste de precio, gracia o suspensión
  automática por impago (D6 del plan). Un cambio de plan manual o pagado con suscripción vigente
  **suma** el periodo desde `vigenciaHasta` con el plan nuevo, sin prorratear.
- Reactivar un tenant `suspendido` por pago: lo decide el superadmin con el switch de estado que ya
  existe (`PATCH /api/tenants/:id/status`).
- Que la suscripción `vencida`/`sin_plan` bloquee el uso del producto: no cambia `requireActiveTenant`.
- Avisos por correo/notificaciones, panel de ingresos, anulaciones desde la UI.
- Migrar a inglés los campos legados de `subscriptions`/`payments`.
- Una consulta previa de la suscripción del tenant en el panel del superadmin (endpoint nuevo): la
  vigencia se muestra con la respuesta de la activación.

> **Decidido por Johan (2026-11-28), opción (a):** de las otras dos vías que escribían
> `Tenant.planId` sin pasar por la suscripción, `PATCH /api/admin/tenants/:id` **pierde `planId`**
> y su body pasa a `.strict()` (si llega `planId`, 400), y el formulario de edición `TenantForm` deja
> de ofrecer el plan. La única vía para cambiar el plan de una empresa existente es
> `PATCH /:id/plan`. `POST /api/admin/tenants` (alta) **no cambia**: la empresa nace `prueba` y
> `sin_plan`, y el plan precargado solo fija límites.

## Criterios de aceptación

1. **Vigencia (función pura).** `computeValidity` devuelve: si `current.estado === 'activa'` y
   `current.vigenciaHasta > now`, `vigenciaDesde` = la actual y `vigenciaHasta` = actual + N meses;
   si no (sin suscripción, `sin_plan`, `vencida`, o `activa` con `vigenciaHasta <= now`),
   `vigenciaDesde = now` y `vigenciaHasta = now + N meses`. N = 1, 3, 6, 12 según el periodo
   (`MESES_POR_PERIODO_COBRO`). Meses de calendario en UTC con recorte: `2027-01-31 + 1 mes =
   2027-02-28`; `2028-01-31 + 1 mes = 2028-02-29`; `2028-02-29 + 12 meses = 2029-02-28`; la hora
   UTC se conserva.
2. **Activación por pago.** Aplicar una transacción `APROBADO` cuya transición se aplica deja la
   suscripción `activa` con `planId`, `planVersion` y `periodo` **del pago** (snapshot, no del plan
   actual), `origen: 'pago'`, `ultimoPagoId = paymentId`, `activatedAt` y la vigencia del criterio 1.
   Si el tenant no tenía documento de suscripción, se crea (upsert).
3. **Idempotencia (D2).** La misma referencia aplicada dos veces (evento repetido, webhook +
   polling, o llamada directa a `activateSubscriptionFromPayment` con el mismo `paymentId`) deja
   **un solo** periodo sumado. La segunda llamada directa devuelve `already_applied` sin escribir.
4. **Concurrencia.** Dos `aplicarTransaccionProveedor` simultáneos del mismo pago `APROBADO`
   (webhook y polling) terminan con un solo periodo sumado y el pago `APROBADO` una sola vez.
5. **Atomicidad.** Si la activación falla después de la transición (fallo simulado), el pago sigue
   `PENDIENTE`, la suscripción no cambia y el error sube (el job de webhook reintenta). Una nueva
   aplicación del mismo evento activa normalmente.
6. **Renovación antes de vencer.** Un pago aprobado sobre una suscripción `activa` con
   `vigenciaHasta` futura suma desde `vigenciaHasta` y conserva `vigenciaDesde`.
7. **Pago sobre vencida.** Un pago aprobado sobre una suscripción `vencida` (o `activa` con la
   vigencia ya pasada) cuenta desde ahora.
8. **Estado del tenant (D5).** Tenant `prueba` → `activo` al activar. Tenant `activo` → sigue
   `activo`. Tenant `suspendido` → **sigue `suspendido`**, con la suscripción `activa` y su vigencia;
   `GET /api/billing/subscription` y `GET /api/billing/attempts/:reference` devuelven
   `pendingReactivation: true`. En cualquier otro caso, `false`.
9. **Tenant (HU-SAAS-02).** La activación (pago o manual) escribe `Tenant.planId`,
   `planContratadoVersion` (la del pago, o la vigente del plan en la manual), `fechaContratacion` y,
   si hay TRM, `fotografiaFinancieraContratada`. La activación por pago **no** exige que el plan
   siga `activo` (se cobró cuando lo estaba); la manual sí (409 `Plan no disponible.`).
10. **Otros destinos no activan.** `RECHAZADO`, `ERROR`, `ANULADO`, `EXPIRADO`, `PENDIENTE` y los
    `sin_cambio` no tocan la suscripción ni el tenant; `ANULADO` sobre `APROBADO` sigue siendo
    `requiere_revision` sin tocar la suscripción.
11. **Manual: periodo obligatorio.** `PATCH /api/admin/tenants/:id/plan` sin `period`, con un
    periodo fuera de los cuatro o con claves extra → **400**. Sin token → 401; con rol distinto de
    `superadmin` → 403.
12. **Manual: periodo sin precio.** Con un plan activo que no tiene precio para el periodo elegido,
    responde **200** con la suscripción `activa`, `origen: 'manual'`, `periodo` elegido,
    `activatedBy` = el `sub` del token del superadmin y `activatedAt`; `ultimoPagoId` queda como
    estaba. La vigencia sigue el criterio 1 (suma si estaba vigente).
13. **Manual: respuesta.** La respuesta trae los campos de siempre del tenant más `subscription`
    (`estado`, `planId`, `planVersion`, `periodo`, `vigenciaDesde`, `vigenciaHasta`, `origen`,
    `ultimoPagoId`, `renovacionAutomatica`, `activatedBy`, `activatedAt`). Empresa inexistente → 404.
    El tenant `prueba` pasa a `activo`; el `suspendido` sigue `suspendido`.
14. **Sin fuga de auditoría.** `GET /api/billing/subscription` (admin del tenant) **no** expone
    `activatedBy`.
15. **Frontend — superadmin.** El panel de la empresa pide plan y periodo (los cuatro, ninguno
    preseleccionado), no envía nada hasta confirmar, muestra el estado de carga y el error, y al
    terminar muestra "Vigente del … al …" con la respuesta. Ya no asigna el plan al cambiar el
    selector.
16. **Frontend — admin.** `/settings/billing` muestra plan, periodo y "Vigente hasta el …" reales y,
    con `pendingReactivation`, un `Alert` con el texto exacto «Tu pago fue recibido. Ponte en
    contacto con SofiApp para la activación de tu cuenta». La pantalla de retorno con `APROBADO`
    muestra la misma nota cuando `pendingReactivation`, y si no, que el plan ya está activo. Todo
    con componentes shadcn/ui, en light y dark.
17. **Una sola vía para cambiar el plan.** `PATCH /api/admin/tenants/:id` con `planId` en el body
    (o cualquier otra clave no admitida) → **400**, sin escribir nada; sin `planId` sigue
    funcionando como antes (nombre, NIT, contacto, notas de voz). El formulario de edición de la
    empresa ya no muestra el selector de plan ni envía `planId`. `POST /api/admin/tenants` con
    `planId` sigue respondiendo 201 como hoy.
18. **Aislamiento multi-tenant.** Aprobar el pago del tenant A nunca crea ni modifica la
    suscripción ni el tenant de B (ni con un `paymentId` de B pasado con el `tenantId` de A: 404 sin
    escrituras). La activación manual del tenant A no toca a B. Toda lectura/escritura de
    `subscriptions` y `payments` va por `*Scoped`.
19. **Calidad.** `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en
    verde; `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde.

## Dependencias

- **Requiere (en `develop`):** HT-PAY-04 (modelos `subscriptions`/`payments`, máquina de estados),
  HT-PAY-01 (proveedor), HT-PAY-05 (seguridad), HT-PAY-02 (`aplicarTransaccionProveedor`, worker de
  eventos), HU-BILL-01 (precios por periodo), HU-BILL-02 (`/api/billing/*`, pantallas de billing y
  retorno), HU-SAAS-02 (`assignPlanToTenant`, fotografía financiera). ADR 0005, 0020 §6, 0021,
  0022, 0023.
- **Habilita:** HT-PAY-03 (la conciliación activa vía `aplicarTransaccionProveedor` sin código
  propio, y marcará `vencida` sobre lo que escribe esta spec) y HU-BILL-07 (crea la factura
  `pending_issue` en el marcador, dentro de la misma transacción).
