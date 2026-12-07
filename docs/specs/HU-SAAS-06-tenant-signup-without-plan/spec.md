# HU-SAAS-06 — Alta de empresa sin plan, usuario principal obligatorio y precio mínimo en COP (spec ligero)

> SDD camino ligero: el QUÉ y las tasks en un solo archivo. Sin plan.md ni tasks.md.
> Fila 1 del plan `docs/plans/05-alta-sin-plan-y-bloqueo-por-pago.md` (D1, D2, D8 y §4
> «HU-SAAS-06»). Aplica la decisión 1 del [ADR 0025](../../adr/0025-pago-primero-y-bloqueo-por-falta-de-pago.md)
> y revierte la parte de «crear = activar» de [HU-SAAS-05](../HU-SAAS-05-tenant-plan-coherence/spec.md).
> La rama `feat/HU-SAAS-06` parte de `docs/ADR-0025`.

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Lo que define esta spec va en inglés (`MIN_PLAN_PRICE_COP`,
> funciones, props, tests). Los campos legados (`nombre`, `contacto`, `adminUser`, `esPrincipal`,
> `precios`, `estado`, `rolEmpresa`) se leen y escriben tal cual, solo en el borde. Los textos de UI y
> los `message` de `AppError` van en español.

## Objetivo

El superadmin da de alta una empresa **sin plan** y **siempre** con su usuario principal, que es
quien entrará a pagar el plan (ADR 0025 §1). Además, los precios de cobro de un plan no se pueden
guardar por debajo de un mínimo en COP, para que no vuelva a pasar que se carguen en USD y Wompi
rechace el monto.

## Endpoints

| Método | Ruta | Rol | Cambio |
|---|---|---|---|
| POST | `/api/admin/tenants` | superadmin | Body estricto `{ nombre, slug, nit?, contacto, adminUser }`. `plan` deja de existir (→ 400) y `adminUser` pasa a ser obligatorio. La empresa nace en `prueba` y sin suscripción. El usuario se crea como principal en la misma transacción. Respuesta `201`: la empresa, sin `subscription`. |
| POST | `/api/admin/plans` | superadmin | `precios.<periodo>` < `MIN_PLAN_PRICE_COP` → 400. |
| PATCH | `/api/admin/plans/:id` | superadmin | Igual para cada `precios.<periodo>` que no sea `null` (`null` sigue borrando el periodo). |

Sin cambios: `PATCH /api/admin/tenants/:id/plan` («Activar o renovar»), `PATCH
/api/admin/tenants/:id/plan/change` («Cambiar plan») y `GET /api/admin/tenants/:id/subscription`.
Siguen siendo la salida manual del superadmin, en el detalle de la empresa (D1).

## Decisiones de esta spec (dentro del marco del plan)

1. **`plan` en el cuerpo del alta → 400**, no se descarta en silencio. `createTenantSchema` ya es
   `.strict()`: basta con quitar la clave.
2. **La respuesta del alta deja de llevar `subscription`.** Siempre sería `null` y solo invitaría a
   leer algo que ya no existe. `ICreateTenantResponse` desaparece y `createTenant` devuelve
   `ITenantResponse` (backend y tipo gemelo del frontend).
3. **Sin chequeo de cuotas al crear al principal.** Una empresa recién creada no tiene plan, y
   `assertWithinQuota` no hace nada sin plan. Se quitan las dos llamadas de `createTenant`: dejarlas
   sugiere una regla que ya no aplica. Las cuotas siguen en `POST /api/users`, que además quedará
   bloqueado sin plan vigente (HU-BILL-10).
4. **`MIN_PLAN_PRICE_COP` vive en un solo sitio: `packages/shared/src/billing.ts`**, exportado por el
   índice. El backend (`plan.validation.ts`) y el frontend (`PlanForm`) lo importan de ahí. El backend
   ya importa constantes de runtime de `@sofiapp/shared` (`PERIODOS_COBRO`), así que no hace falta
   duplicar el número. Valor: `10_000` (COP, IVA incluido, entero), que decidió Johan. Se compara
   con `Decimal`, porque el dinero viaja como string (ADR 0005).
5. **El mínimo aplica a cada periodo con precio** (`mensual`, `trimestral`, `semestral`, `anual`).
   Un periodo vacío u omitido no se valida. Un plan con un precio antiguo por debajo del mínimo se
   puede seguir editando sin tocar `precios`. Si el `PATCH` lleva ese precio, responde 400, y así se
   obliga a corregirlo.
6. **`AdminTenantsPage` sigue consultando los planes**, porque los usan la tabla (nombre del plan) y
   `TenantUsagePanel` («Activar o renovar», «Cambiar plan»). Lo que se quita es la prop `plans` de
   `TenantForm`: el formulario de alta ya no los pide ni los usa.

## Criterios de aceptación

1. **Alta: validación.** `POST /api/admin/tenants` **sin `adminUser`**, con `adminUser` incompleto
   (sin `nombre`, `email` o `password`, `password` < 8 caracteres o email inválido), o con una clave
   `plan` (con cualquier valor), un `planId` suelto u otra clave desconocida → **400**. No se escribe
   nada: ni tenant, ni usuario, ni suscripción.
2. **Alta correcta.** Con `{ nombre, slug, nit?, contacto, adminUser }` responde **201** con la
   empresa. El tenant queda en `estado: 'prueba'`, sin `planId`, `planContratadoVersion` ni
   `fechaContratacion`. **No** existe ningún documento en `subscriptions` para él, y
   `GET /api/admin/tenants/:id/subscription` devuelve `estado: 'sin_plan'`. La respuesta no lleva
   la clave `subscription`.
3. **Usuario principal.** En la misma alta existe exactamente un usuario del tenant, con
   `esPrincipal: true`, `rol: 'admin'`, `rolEmpresa: 'administrador'`, `activo: true`,
   `coordinadorId: null` y la contraseña hasheada (nunca en claro). Puede iniciar sesión con las
   credenciales del alta, y `GET /api/admin/tenants/:id/principal` lo devuelve.
4. **Atomicidad.** Si crear el usuario falla dentro de la transacción (por ejemplo, un email que ya
   usa otro tenant → 409), no queda ni el tenant ni el usuario, y el slug sigue libre. Un slug
   repetido → 409 sin escribir nada (como hoy).
5. **Activación manual intacta.** `PATCH /:id/plan`, `PATCH /:id/plan/change` y
   `GET /:id/subscription` mantienen el contrato y los tests de HU-BILL-03 y HU-SAAS-05. Activar a
   mano una empresa recién creada sin plan funciona igual que antes: `sin_plan → activa` y
   `prueba → activo`.
6. **Precio mínimo en el backend.** En `POST /api/admin/plans` y `PATCH /api/admin/plans/:id`, un
   `precios.<periodo>` menor que `MIN_PLAN_PRICE_COP` (p. ej. `"9999.99"` o `"49"`) → **400** con el
   mensaje «El precio mínimo por periodo es $10.000 COP (IVA incluido).» y el `path` del periodo.
   `"10000"` es válido. En el `PATCH`, `null` sigue borrando el periodo, y omitir `precios` no
   valida nada. Se mantienen las validaciones actuales (formato decimal, mayor que 0, sin claves
   extra).
7. **Constante compartida.** `MIN_PLAN_PRICE_COP` se exporta desde `@sofiapp/shared` y la usan el
   backend y el frontend. No hay otro literal `10000` / `10_000` con ese sentido en `apps/**`.
8. **`TenantForm`, alta.**
   - No muestra `PlanPeriodPicker`, ni el aviso «Se activa hoy…», ni ninguna opción de plan.
   - Muestra siempre la sección «Usuario principal»: un `fieldset` con `legend`, la ayuda «Con este
     usuario la empresa entra a pagar su plan.» y los campos Nombre, Email y Contraseña,
     obligatorios. Tiene el mismo ritmo visual que el resto del formulario: borde superior y
     espaciado como el `fieldset` «Notas de voz», sin la caja `bg-muted`.
   - No existe el botón «▲ Ocultar / ▼ Agregar administrador inicial» ni los estados `showAdmin` y
     `adminError`. La obligatoriedad la cubren los `required` nativos y el 400 del backend.
   - Al enviar, el payload es `{ nombre, slug, nit?, contacto, adminUser }`, sin `plan`.
   - `TenantForm` ya no recibe la prop `plans`.
9. **`TenantForm`, edición.** No muestra la sección «Usuario principal» (el principal se gestiona con
   las acciones de AUTH-05) y sigue igual que hoy: notas de voz, slug no editable.
10. **Toast del alta.** Al crear, el toast dice «Empresa creada. Su usuario principal ya puede entrar
    a pagar el plan.». Desaparece la rama «con plan vigente hasta…». Un error del backend se sigue
    mostrando con su mensaje.
11. **`PlanForm`.**
    - Cada campo de precio lleva la indicación «COP, IVA incluido», además de la leyenda del grupo
      que ya existe.
    - Debajo de cada campo con un valor válido se ve, en vivo, el monto formateado en COP
      (`formatCurrency(…, 'COP')`, p. ej. «$ 119.000»).
    - Si el valor es menor que `MIN_PLAN_PRICE_COP`, el campo se marca inválido (`aria-invalid`), se
      muestra «Mínimo $10.000 COP» enlazado con `aria-describedby`, y el formulario no se envía. Si
      el backend responde 400 de todos modos, su mensaje se muestra.
12. **Regla 7 y tema.** Antes de tocar `TenantForm` y `PlanForm` se invocan `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`. Se usan los primitivos shadcn ya
    vendorizados (`Input`, `Label`, `Button`). Cero colores arbitrarios: el error usa los tokens
    `destructive`. Todo se lee bien en light y dark.
13. **Aislamiento multi-tenant.**
    - El principal creado tiene el `tenantId` de la empresa nueva. No aparece en los usuarios de otro
      tenant (`findScoped` con otro `tenantId` no lo devuelve), y crear la empresa B no cambia los
      usuarios ni las suscripciones de A.
    - El usuario se crea con `createScoped`, nunca con `UserModel.create`.
    - El `tenantId` sale del tenant recién creado, nunca del body.
14. **Documentación.** En `docs/api-contract.md`:
    - La fila de `POST /api/admin/tenants` describe el contrato nuevo.
    - Las filas de `GET/POST` y `PATCH /api/admin/plans` mencionan el mínimo en COP.
15. **Calidad.** En verde:
    - `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test`.
    - `pnpm --filter @sofiapp/web build`, `pnpm --filter @sofiapp/web lint` y
      `pnpm --filter @sofiapp/web test`.
    - `tsc --noEmit` sin errores.

## Fuera

- Bloqueo por falta de pago en la API, el worker o la UI → HU-BILL-10 y HU-BILL-11.
- Cambios a `PlanCard` → DSN-06.
- Migrar o activar empresas existentes, y corregir los precios ya cargados (lo hace Johan en la UI).
- El campo `precio` (referencia de costeo en USD) y la conversión con la TRM de `PlanForm`: no
  cambian.
- Precios en USD, periodo de gracia o prueba gratuita.
- Migrar a inglés los campos legados (`nombre`, `contacto`, `adminUser`, `precios`…).

## Tasks (ejecutar con /sdd-implement)

### Shared
- [x] `packages/shared/src/billing.ts`: añadir `export const MIN_PLAN_PRICE_COP = 10_000;` con un
      comentario (COP, IVA incluido, por periodo con precio; piso de negocio que fijó Johan para
      que un precio cargado en USD no llegue a Wompi). Exportarlo en `packages/shared/src/index.ts`. Recompilar `shared` si
      el workspace lo exige.

### Backend — alta sin plan (D1, D2)
- [x] `tenant.validation.ts`: quitar `planSelectionSchema` y la clave `plan` de
      `createTenantSchema`. `adminUser` pasa a ser obligatorio (sin `.optional()`), con
      `password` 8–128 como en AUTH-05. Se mantiene `.strict()`. Actualizar el comentario.
- [x] `tenant.types.ts`: quitar `plan` de `CreateTenantDTO` y hacer `adminUser` obligatorio. Quitar
      `PlanSelectionDTO` y `ICreateTenantResponse` si ya no los usa nadie (revisar con grep).
- [x] `tenant-create.service.ts` (`createTenant`):
  - Quitar `buildPlanAssignment`, `applyManualActivation`, la variable `activation` y las llamadas a
    `assertWithinQuota`.
  - Crear el usuario siempre como principal con `createScoped(UserModel, tenant._id, …, { session })`
    dentro de la misma `withTransaction`.
  - Devolver `ITenantResponse`.
  - El log `tenant: created` queda con `{ tenantId, actorId }`, sin PII.
  - Actualizar el JSDoc (ya no hay «crear = activar»). Si el módulo ya no necesita importar
    `subscription.service`, decidir si vuelve a `tenant.service.ts`; si no se mueve, dejar el
    archivo como está.
- [x] `tenant.controller.ts`: ajustar el tipo de la respuesta. Sigue delgado (sin `try/catch`).
- [x] Revisar con grep las llamadas a `POST /admin/tenants` o a `createTenant` con `plan` o sin
      `adminUser` en tests, seeds y scripts, y adaptarlas.

### Backend — precio mínimo (D8)
- [x] `plan.validation.ts`: añadir a `montoCop` un `refine` (protegido por `FORMATO_MONTO`, como el
      actual) con `new Decimal(v).gte(MIN_PLAN_PRICE_COP)` y el mensaje «El precio mínimo por
      periodo es $10.000 COP (IVA incluido).». Construir el mensaje con la constante, formateada
      en `es-CO`. Aplica a `preciosCreateSchema` y `preciosUpdateSchema`, y `null` se sigue
      aceptando en el update.

### Backend — tests
- [x] `tenant.plan-coherence.routes.test.ts`: reescribir el bloque «create = activate» con el
      nuevo contrato:
  - CA 1: sin `adminUser` → 400; con `plan` → 400; `planId` suelto → 400; nada creado.
  - CA 2: 201 sin suscripción; el tenant queda `prueba` y sin `planId`.
  - Se conservan 401 y 403.
  - El bloque de `/:id/plan/change` y `/:id/subscription` no cambia.
- [x] `tenant.service.test.ts` y `tenant.delete.test.ts`: dar a todos los `createTenant` un
      `adminUser`, borrar los casos «con plan» y los de cuota del usuario inicial (ya no aplican), y
      añadir:
  - CA 3: un solo usuario, principal, con los campos esperados.
  - CA 4: email duplicado → 409 sin tenant ni usuario.
- [x] `billing.isolation.test.ts`: el caso «creating a tenant with a plan…» pasa a ser «crear una
      empresa no crea ninguna suscripción ni toca la de otra»: `Subscription.countDocuments({})`
      no cambia y A sigue igual.
- [x] Test de aislamiento (CA 13): crear A y B, comprobar que cada principal solo aparece con su
      `tenantId` (`findScoped`) y que crear B no cambia los usuarios de A.
- [x] CA 5: un test que crea una empresa sin plan, la activa con `PATCH /:id/plan` y comprueba
      `activa` y `activo` (si no lo cubre ya un test existente).
- [x] `plan.precios.test.ts` (o `plan.routes.test.ts`), CA 6:
  - `"9999.99"` → 400 en create y en update, con el mensaje y el `path`.
  - `"10000"` → 201 y 200.
  - `null` en update → 200 y borra el periodo.
  - Un `PATCH` sin `precios` sobre un plan con un precio antiguo bajo → 200.
  - Revisar los fixtures con precios menores de 10.000 en los tests de planes, billing y checkout,
    y subirlos.

### Frontend (regla 7: invocar antes `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`; shadcn; light y dark)
- [x] `features/admin-tenants/types/api.ts`: quitar `plan` de `CreateTenantPayload` y hacer
      `adminUser` obligatorio. Quitar `ICreateTenantResponse`: `createAdminTenant` devuelve
      `ITenant`. Ajustar `src/api/admin-tenants.ts` y el `index.ts` de tipos.
- [x] `TenantForm.tsx`:
  - Quitar `PlanPeriodPicker`, `PERIOD_LABEL`, `adminPlanToCardData`, el import de `IPlan`, la prop
    `plans`, `useMemo`, y los estados `plan`, `showAdmin` y `adminError`.
  - En el alta, un `<fieldset>` «Usuario principal» con `legend`, la ayuda y los tres campos
    obligatorios, con el mismo patrón que «Notas de voz» (`border-t border-border pt-4`,
    `space-y-3`).
  - `adminUser` va siempre en el payload.
- [x] `AdminTenantsPage.tsx`:
  - Dejar de pasar `plans` a `TenantForm`. La query de planes sigue para la tabla y
    `TenantUsagePanel`.
  - Toast «Empresa creada. Su usuario principal ya puede entrar a pagar el plan.».
  - Quitar `formatDate` si queda sin uso.
- [x] `PlanForm.tsx`, en cada campo de precio:
  - La pista «COP, IVA incluido».
  - La vista previa formateada en vivo con `formatCurrency(Number(v), 'COP')`.
  - Con un valor por debajo de `MIN_PLAN_PRICE_COP` (importado de `@sofiapp/shared`): el error
    «Mínimo $10.000 COP» con `aria-invalid` y `aria-describedby`, y el submit bloqueado.
  - Mostrar el mensaje del backend si el guardado falla con 400 (revisar dónde lo pinta hoy
    `AdminPlansPage`).
- [x] Tests:
  - `TenantForm.test.tsx`: no hay picker ni botón de mostrar u ocultar; la sección «Usuario
    principal» está a la vista con sus campos `required`; el payload lleva `adminUser` y no lleva
    `plan`; en edición no se muestra la sección.
  - `PlanForm.test.tsx`: la vista previa formateada; un precio menor que el mínimo muestra el error,
    marca `aria-invalid` y no llama a `onSuccess`; `10000` sí envía.

### Docs y cierre
- [x] `docs/api-contract.md`:
  - Reescribir la fila de `POST /api/admin/tenants`: body estricto con `adminUser` obligatorio, sin
    `plan`, `prueba` y sin suscripción, principal en la misma transacción, `201` con la empresa, y
    `400`/`409` (pendiente que dejó el ADR 0025).
  - Añadir el mínimo `MIN_PLAN_PRICE_COP` en las filas de `/api/admin/plans`.
- [x] Marcar en `docs/specs/HU-SAAS-05-tenant-plan-coherence/spec.md` una nota: «CA 1–5 y 14
      (crear = activar) reemplazados por HU-SAAS-06 / ADR 0025».
- [x] Comandos de calidad del CA 15 en verde. Actualizar **Estado** a `implementado`.
