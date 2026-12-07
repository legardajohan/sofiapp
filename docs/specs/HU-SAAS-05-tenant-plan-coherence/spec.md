# HU-SAAS-05 — Superadmin: crear y activar empresa con plan + periodo, y «Cambiar plan» sin tocar la vigencia (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Fila 3 del plan `docs/plans/04-catalogo-planes-y-checkout-simple.md` (alcance §4
> «HU-SAAS-05», decisiones D6 y D7). Aplica el ADR 0024 §4 y reutiliza la activación manual de
> **HU-BILL-03** (`activateSubscriptionManually`, `writePlanAssignment`) y la `PlanCard` de **DSN-05**.

**Estado:** implementado

> **Nota (HU-SAAS-06 / ADR 0025):** CA 1–5 y 14 (crear = activar) reemplazados por HU-SAAS-06 / ADR 0025. «Cambiar plan» y la lectura de suscripción siguen vigentes.

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que define esta spec va en inglés (funciones, tipos,
> claves JSON nuevas `plan`, `period`, `subscription`, campos nuevos `planChangedBy`/`planChangedAt`).
> Los campos legados de `tenants`, `subscriptions` y `plans` (`estado`, `periodo`, `vigenciaDesde`,
> `vigenciaHasta`, `origen`, `nombre`, `precios`, valores `activa`/`prueba`/`mensual`…) se leen y
> escriben tal cual, **solo en el borde**.

## Historia

> Como **superadministrador** quiero elegir **plan + periodo** de la misma forma al crear una empresa
> y al activarla o renovarla, para que nunca quede una empresa con plan pero sin vigencia. Y quiero
> **cambiar el plan** de una empresa sin regalarle ni quitarle tiempo, para pasar una por una las
> empresas actuales al catálogo nuevo (Starter · Pro · Enterprise).

## Objetivo

Hoy hay dos incoherencias en el panel de empresas del superadmin:

1. **Crear con plan no activa nada.** `POST /api/admin/tenants` acepta `planId` suelto: escribe
   `Tenant.planId` (que fija límites), pero la empresa queda `prueba` y **sin suscripción ni
   vigencia**. Es justo lo que HU-BILL-03 eliminó en la edición.
2. **No hay forma de cambiar de plan sin tocar la vigencia.** La única vía es «Activar»
   (`PATCH /:id/plan`), que **suma** un periodo: pasar una empresa del «Estándar» al «Pro» nuevo le
   regalaría meses.

Esta spec:

- Hace que **crear = activar** cuando se elige plan (D6): el periodo es obligatorio y se crea la
  suscripción `activa` con `origen: 'manual'`, con la misma función de dominio que la activación
  manual y **en la misma transacción** que el alta. «Sin plan» sigue dejando la empresa en `prueba`.
- Añade **«Cambiar plan»** (D7, ADR 0024 §4): cambia el plan y su versión en la suscripción y la
  fotografía contratada del tenant, **conserva** periodo, vigencia, estado y origen, y lo audita.
- Unifica la UI: un solo selector **plan + periodo** (`PlanPeriodPicker`, una grilla de `PlanCard`
  en modo `selectable`) al crear y al activar o renovar, y un diálogo propio para «Cambiar plan».

## Alcance

**Incluye:**

- **Backend — crear empresa (D6):**
  - `createTenantSchema.body` reemplaza `planId` por `plan?: { planId, period }` (ambos obligatorios
    dentro de `plan`) y pasa a `.strict()`: un `planId` suelto, o `plan` sin `period`, responde 400.
  - `createTenant` valida el plan **fuera** de la transacción (`buildPlanAssignment` con
    `requireActive: true`, 409 «Plan no disponible.») y, dentro de la transacción del alta, escribe la
    suscripción con el mismo núcleo que `activateSubscriptionManually` (extraído a una función que
    recibe la `session`). El tenant **nunca** recibe un `planId` sin suscripción.
  - El usuario inicial (`adminUser`) se crea **después** de activar, para que las cuotas
    (`assertWithinQuota`) vean el plan, como hoy.
  - La respuesta del alta añade `subscription` (la suscripción resultante, o `null` sin plan).
  - `createTenant` sale de `tenant.service.ts` a un módulo propio para no crear un ciclo de imports
    `tenant.service ↔ subscription.service`.
- **Backend — activar o renovar:** `PATCH /api/admin/tenants/:id/plan` **no cambia** de contrato ni
  de comportamiento; solo se refactoriza por dentro para compartir el núcleo con el alta.
- **Backend — «Cambiar plan» (D7):**
  - Nuevo `PATCH /api/admin/tenants/:id/plan/change` con body estricto `{ planId }`.
  - Escribe `planId`, `planVersion`, `planChangedBy` (el superadmin) y `planChangedAt` en la
    suscripción, y la asignación del tenant (`writePlanAssignment`), en una transacción y con
    escritura condicional sobre lo leído.
  - Conserva `periodo`, `vigenciaDesde`, `vigenciaHasta`, `estado`, `origen`, `ultimoPagoId`,
    `activatedBy` y `activatedAt`. No toca el `estado` del tenant. No crea pago ni factura.
  - 409 si la empresa no tiene suscripción (sin documento o `sin_plan`), si el plan pedido es el
    mismo que el actual o si el plan no está activo.
- **Backend — lectura para el panel:** nuevo `GET /api/admin/tenants/:id/subscription` (superadmin,
  solo lectura, lectura perezosa) para que el panel muestre la vigencia actual antes de activar o
  cambiar el plan.
- **Modelo:** `subscriptions.planChangedBy` (`ObjectId` ref `User`, `null`) y `planChangedAt`
  (`Date`, `null`), ya documentados en `docs/data-model.md` por el ADR 0024. Sin índices nuevos ni
  colecciones nuevas.
- **Frontend (regla 7: skills de diseño, shadcn/ui, light y dark):**
  - **`PlanPeriodPicker`** compartido (`src/components/billing/`): grilla de `PlanCard` en modo
    `selectable` dentro de un `RadioGroup`, con un periodo por card. El periodo de la card elegida es
    el que se envía. Opción explícita «Sin plan» opcional. Queda lista para el modal de HU-BILL-08.
  - **`TenantForm`** (alta): el `<select>` nativo se reemplaza por `PlanPeriodPicker` con «Sin plan»
    preseleccionado.
  - **`AssignPlanForm`** pasa a «Activar o renovar»: muestra la vigencia actual, usa
    `PlanPeriodPicker` (sin «Sin plan») y, al terminar, la vigencia resultante. Desaparecen el
    `Select` de plan y el `PeriodToggle` de este formulario.
  - **`ChangePlanDialog`** («Cambiar plan»): muestra plan, periodo y vigencia actuales con la
    aclaración de que no cambian, deja elegir el plan nuevo y pide confirmación antes de enviar.
    Deshabilitado, con motivo, cuando la empresa no tiene suscripción.
  - El error de guardar una empresa muestra el mensaje del backend cuando lo hay.
- **Docs:** `docs/api-contract.md` (alta con `plan`, `/:id/plan/change`, `/:id/subscription`).

**Fuera (y a dónde va):**

- Eliminar los planes actuales (Básico, Estándar, Pro (anterior)): lo hace Johan a mano.
- Pasar las empresas en lote o con un script de mapeo: se hace una por una con «Cambiar plan».
- Prorrateo, crédito o ajuste de precio al cambiar de plan; cobrar o facturar el cambio.
- Bajar de plan por autoservicio, regla de mejora por `tier`, modal de compra y `/settings/billing`
  → **HU-BILL-08**. Aviso en el app shell → **HU-BILL-09**.
- Cambiar la API de `PlanCard` o su brillo → **DSN-05** (aquí solo se consume).
- Activar un periodo **sin precio** desde la UI del superadmin (ver nota en Dependencias). El backend
  de `PATCH /:id/plan` lo sigue aceptando (HU-BILL-03 CA 12), sin cambios.
- Quitar el plan a una empresa o cancelar su suscripción.
- Migrar a inglés los campos legados (regla 8).

## Criterios de aceptación

1. **Alta: validación.** `POST /api/admin/tenants` con `plan: { planId }` sin `period`, con un
   `period` fuera de los cuatro, con `plan: { period }` sin `planId`, o con un `planId` suelto en la
   raíz del body (o cualquier otra clave no admitida) → **400**, sin escribir nada. Sin `plan` sigue
   respondiendo 201 como hoy.
2. **Alta con plan + periodo.** Responde **201** con la empresa y `subscription`: `estado: 'activa'`,
   `planId`, `planVersion` (la vigente del plan), `periodo` elegido, `vigenciaDesde = now` y
   `vigenciaHasta = now + N meses` (regla de `computeValidity`, meses de calendario UTC),
   `origen: 'manual'`, `activatedBy` = el `sub` del token del superadmin, `activatedAt`. El tenant
   queda con `planId`, `planContratadoVersion` y `fechaContratacion` (y la fotografía financiera si
   hay TRM) y en estado `activo` (D5 de HU-BILL-03: `prueba → activo`).
3. **Alta sin plan.** Responde 201 con `subscription: null`; el tenant queda `prueba`, sin `planId`, y
   **no** existe documento en `subscriptions` para él.
4. **Alta: plan no disponible y atomicidad.** Con un plan inexistente o inactivo → **409** «Plan no
   disponible.» y no se crea ni la empresa ni la suscripción. Si algo falla dentro de la transacción
   (p. ej. la cuota del usuario inicial, 429, o un email duplicado), no queda ni el tenant, ni la
   suscripción, ni el usuario.
5. **Alta: cuotas.** El usuario inicial cuenta contra el plan elegido: con un plan de `usuarios: 0`
   el alta responde 429 y no deja nada (regresión del test actual, ahora con `plan`).
6. **Activar o renovar sin cambios.** `PATCH /api/admin/tenants/:id/plan` mantiene su contrato y sus
   criterios de HU-BILL-03 (11–13): sus tests siguen en verde sin modificarse en lo observable.
7. **Cambiar plan: conserva la vigencia.** Sobre una suscripción `activa` (o `vencida`),
   `PATCH /api/admin/tenants/:id/plan/change` con `{ planId }` de otro plan activo responde **200**
   con la empresa y `subscription`, donde cambian **solo** `planId`, `planVersion` (la vigente del
   plan nuevo), `planChangedBy` (= `sub` del superadmin) y `planChangedAt`; `periodo`,
   `vigenciaDesde`, `vigenciaHasta`, `estado`, `origen`, `ultimoPagoId`, `activatedBy` y
   `activatedAt` quedan **idénticos**. El tenant queda con el `planId` y la `planContratadoVersion`
   nuevos y su `estado` no cambia. No se crea ningún pago ni factura.
8. **Cambiar plan: rechazos.** Sin documento de suscripción (o con `estado: 'sin_plan'`) → **409**
   «La empresa no tiene un plan activo. Actívalo primero.». Mismo plan que el actual → **409** «La
   empresa ya tiene ese plan.». Plan inexistente o inactivo → **409** «Plan no disponible.». Empresa
   inexistente → **404**. Body sin `planId`, con `planId` inválido o con claves extra (p. ej.
   `period`) → **400**. En ningún rechazo se escribe nada.
9. **Cambiar plan: concurrencia.** Si la suscripción cambia entre la lectura y la escritura (p. ej. un
   pago aprobado simultáneo), el cambio no pisa lo escrito: se relee y reintenta, y agotados los
   intentos responde 409, nunca deja la vigencia de un lado y el plan del otro.
10. **Suscripción para el panel.** `GET /api/admin/tenants/:id/subscription` devuelve la suscripción
    con auditoría (`activatedBy`, `activatedAt`, `planChangedBy`, `planChangedAt`); sin documento
    devuelve `estado: 'sin_plan'` con todo en `null` y **no** escribe nada. Empresa inexistente →
    404.
11. **Sin fuga de auditoría.** `GET /api/billing/subscription` (usuario de la empresa) no expone
    `planChangedBy` ni `activatedBy`.
12. **Autorización.** Los tres endpoints nuevos o tocados (`POST /`, `PATCH /:id/plan/change`,
    `GET /:id/subscription`) responden 401 sin token y 403 con un token de rol `admin` (usuario de
    empresa), sin escribir nada.
13. **`PlanPeriodPicker`.** Muestra una `PlanCard` `selectable` por plan dentro de un `radiogroup`.
    Elegir una card emite `{ planId, period }` con el periodo **de esa card**; cambiar el periodo de la
    card elegida actualiza el `period` emitido; cambiar el de otra card no cambia la selección. Con
    «Sin plan» habilitado, elegirlo emite `null`. Un plan sin ningún periodo con precio aparece
    deshabilitado con el motivo «Sin precios de cobro: cárgalos en Planes para poder elegirlo.».
14. **Alta en la UI.** El formulario de nueva empresa ya no tiene `<select>` nativo: muestra
    `PlanPeriodPicker` con «Sin plan» preseleccionado y los planes **activos**. Con un plan elegido
    envía `plan: { planId, period }` y ningún `planId` suelto; con «Sin plan» no envía `plan`. Tras
    crear con plan, el toast dice hasta cuándo queda vigente. Un error del backend se muestra con su
    mensaje.
15. **Activar o renovar en la UI.** El panel de la empresa muestra la vigencia actual (o «Sin plan»),
    usa `PlanPeriodPicker` sin «Sin plan», no envía nada hasta confirmar con «Activar plan» (o
    «Renovar plan» si hay suscripción `activa`), envía el periodo de la card elegida y al terminar
    muestra «Vigente del … al …».
16. **Cambiar plan en la UI.** El botón «Cambiar plan» abre un diálogo con el plan, el periodo y la
    vigencia actuales y el texto «La vigencia no cambia». Las cards muestran solo el precio del periodo
    contratado (sin `Select` de periodo); el plan actual aparece deshabilitado con «Plan actual». Se
    confirma en un segundo paso («{Plan A} → {Plan B}. Periodo y vigencia hasta el … no cambian. No se
    cobra ni se factura.») y solo entonces se envía `{ planId }`. Sin suscripción, el botón está
    deshabilitado con el motivo «Primero activa un plan». Al terminar se refrescan la tabla, el panel
    y la suscripción.
17. **Regla 7 y tema.** Antes de escribir los componentes se invocan `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`; se usan `RadioGroup`, `Dialog`,
    `Button`, `Badge` y `PlanCard`; cero colores arbitrarios; todo legible en light y dark, y el halo
    de la card destacada no queda recortado por el `Dialog`.
18. **Aislamiento multi-tenant.** Cambiar el plan de la empresa A no modifica la suscripción ni el
    tenant de B; crear una empresa con plan no crea ni toca la suscripción de otra; la lectura
    `GET /:id/subscription` de A nunca devuelve datos de B. Toda lectura y escritura de
    `subscriptions` va por `*Scoped` con el `tenantId` de la empresa objetivo (el `:id` de la ruta
    superadmin, excepción ya documentada).
19. **Calidad.** `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde;
    `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y
    `pnpm --filter @sofiapp/web test` en verde.

## Dependencias

- **Requiere (en `develop`):** HU-SAAS-01 (CRUD de empresas, transacción del alta), HU-SAAS-02
  (cuotas, `assertWithinQuota`, fotografía financiera), HU-BILL-03 (`activateSubscriptionManually`,
  `writeSubscriptionActivation`, `buildPlanAssignment`, `writePlanAssignment`, `promoteTrialTenant`,
  `computeValidity`, `IAdminSubscriptionResponse`).
- **Requiere (cadena, sin implementar aún; se usan como contrato):** HU-SAAS-04 (`tier`, `featured`,
  `savingsPct` en `GET /api/admin/plans`), DSN-05 (`PlanCard` `selectable`/`display`, `period`
  controlado, `disabled` + `disabledReason`, `adminPlanToCardData`). Esta rama parte de `feat/DSN-05`.
- **ADR:** 0024 §4 (cambiar plan), 0023 (precio por periodo), 0005 (dinero), y `docs/multi-tenancy.md`.
- **Nota de diseño (consecuencia de D4 + DSN-05):** la `PlanCard` solo ofrece los periodos con
  precio, así que desde la UI el superadmin elige un periodo con precio. Los planes sin ningún precio
  aparecen deshabilitados. El backend no cambia esa regla (`PATCH /:id/plan` sigue aceptando un
  periodo sin precio, HU-BILL-03 CA 12).
- **Habilita:** HU-BILL-08 (reutiliza `PlanPeriodPicker` con `disabledReasons` para los niveles
  inferiores) y el paso de las empresas al catálogo nuevo con «Cambiar plan».
