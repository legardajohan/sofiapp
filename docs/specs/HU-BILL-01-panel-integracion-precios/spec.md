# HU-BILL-01 — Panel superadmin de la integración y precios por periodo (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Es el quinto paso de la pasarela (`docs/plans/01-pasarela.md`, orden 5): el superadmin ve
> si la integración con Wompi está bien configurada y fija, por plan, el precio que se cobra en cada
> periodo, incluido el **mensual** (que se reincorpora como cuarto periodo).

**Estado:** implementado

## Historia

> Como **superadministrador** quiero ver el estado de la integración con Wompi y definir el precio de
> cada plan por periodo (mensual, trimestral, semestral y anual), para que las empresas puedan pagar
> el plan que elijan al precio que yo decida.

## Objetivo

Hoy el plan tiene un `precio` en **USD** y una `periodicidad` única, mientras que el cobro (D3) exige
un monto en **COP con IVA incluido** por periodo, y no hay forma de saber desde la UI si las llaves
de Wompi están puestas o si la API responde. Esta spec:

1. **Reincorpora el periodo `mensual`** en el dominio de cobro (cambia D5 de ADR 0021 vía ADR 0023). La
   oferta comercial publicada en la landing ya incluye un plan mensual, y el usuario lo pidió así.
2. Le da a cada plan **`precios` por periodo en COP**, que son el monto que se cobra en Wompi.
3. Retira `Plan.periodicidad`: el periodo lo elige el admin al pagar (HU-BILL-02).
4. Entrega un **panel de la integración** con el entorno, las llaves enmascaradas, la URL de eventos y
   una prueba de conectividad.

## Alcance

Incluye:
- **Dominio de periodos**:
  - `PERIODOS_COBRO = ['mensual','trimestral','semestral','anual']`;
  - `MESES_POR_PERIODO_COBRO.mensual = 1`.
  - `payment.periodo` y `subscription.periodo` aceptan `mensual`, porque usan la constante compartida.
- **ADR 0023** "Periodo de cobro mensual": enmienda D5 de ADR 0021. Se actualizan también
  `docs/plans/01-pasarela.md` (D3, D5, §4 BILL-01 y la pregunta abierta 5), `docs/integrations/wompi.md`,
  `docs/domain.md` y `docs/data-model.md`.
- **`Plan.precios`** `{ mensual?, trimestral?, semestral?, anual? }`: Decimal128 en COP con IVA
  incluido (ADR 0005), viajan como string en HTTP. Un plan es **`pagable`** si es `activo` y tiene al
  menos un precio, y solo se cobran los periodos que tienen precio.
- **Se retira `Plan.periodicidad`** del modelo, la validación, el mapper y la UI.
- **Migración** `migrate-precios-plan`: idempotente, con `--dry-run`, siembra `precios` desde la
  fotografía financiera y elimina `periodicidad`.
- **Panel de la integración** (solo superadmin):
  - `GET /api/admin/billing/integracion`: proveedor, entorno, llaves (presente, formato válido,
    máscara), URL de eventos y URL de retorno;
  - `POST /api/admin/billing/integracion/prueba`: sonda de conectividad con `GET /merchants/info`.
- **Frontend**:
  - página `/admin/billing` ("Integración de pagos") con su ítem en el grupo Superadmin;
  - `PlanForm` con los 4 precios COP en lugar de `periodicidad`;
  - `PlanCards` y `PlanTable` muestran los periodos con precio y el ahorro implícito frente al
    mensual (solo informativo, no se guarda).

Fuera de alcance (otros features):
- La pantalla de pago del admin, el catálogo que ve el tenant y los endpoints `/api/billing/*` → **HU-BILL-02**.
- La suscripción de los tenants con plan asignado a mano (incluidos los mensuales), la vigencia y la
  activación → **HU-BILL-03**.
- Editar las llaves desde la UI: **nunca** (D1, las llaves viven en variables de entorno).
- Configurar el webhook en el panel de Wompi automáticamente: se hace a mano, con la URL que muestra
  el panel.
- Historial de cambios de precio (el snapshot del pago ya protege los cobros, CA-24).

## Decisiones de esta spec

1. **Stack.** HU-BILL-01 sale de `feat/HT-PAY-02` y se libera en el PR único desde `feat/HU-BILL-02`.
2. **Mensual como cuarto periodo.** Lo decidió el usuario (2026-11-26) y coincide con la landing
   (Plan Básico mensual). D5 pasa a ser: "cuatro periodos, mensual (1), trimestral (3), semestral (6)
   y anual (12)". La regla de sumar desde `vigenciaHasta` no cambia.
3. **Los precios son opcionales por periodo.** La landing vende cada plan en un periodo distinto
   (Básico mensual, Estándar trimestral, Pro anual), así que exigir los cuatro obligaría a inventar
   precios. Un plan sin ningún precio no es pagable, pero se puede seguir asignando a mano.
4. **`Plan.precio` (USD) se conserva** como precio de referencia del costeo de HU-SAAS-02. Lo usan
   `construirFotografiaFinanciera` (asignación manual, `tenant.service.ts`) y el margen de la UI.
   Retirarlo rompería la asignación manual y el costeo. Esto se desvía de lo que decía
   `01-pasarela.md` §4 y se corrige allí. En la UI se rotula "Precio de referencia (USD, costeo)".
5. **Cambiar un precio no versiona el plan.** La no-retroactividad la da el snapshot del precio que
   guarda cada `payment` (HT-PAY-04) y la fotografía contratada del tenant (CA-24).
6. **Los tenants con plan mensual asignado a mano no se tocan.** Conservan su
   `fotografiaFinancieraContratada`. Como `mensual` vuelve a ser un periodo válido, su próximo pago
   puede ser mensual. Cómo se refleja eso en `subscriptions` lo resuelve HU-BILL-03.
7. **Máscara de las llaves.** De la llave pública y la privada se muestran el prefijo esperado y los
   últimos 4 caracteres (`pub_test_…a1B2`). De los secretos de eventos y de integridad, **solo** el
   prefijo y si está presente. La respuesta nunca contiene una llave completa.
8. **URL de eventos.** Sale de una variable nueva y opcional, `API_PUBLIC_URL`, más
   `/api/webhooks/wompi`. Si falta, el panel lo marca como "no configurada" en lugar de inventarla.
9. **La sonda no filtra errores.** Devuelve `{ ok, latenciaMs, mensaje }` con un mensaje fijo por
   código (`timeout`, `llaves rechazadas`, `Wompi no disponible`), nunca el cuerpo de Wompi.
10. **Regla 7.** Las pantallas nuevas y retocadas se construyen invocando antes
    `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`, con shadcn/ui, y
    deben verse bien en light y en dark.

## Criterios de aceptación

1. **Periodos.** `PERIODOS_COBRO` incluye `mensual` y `MESES_POR_PERIODO_COBRO.mensual === 1`. Se
   puede guardar un `payment` y una `subscription` con `periodo: 'mensual'`, y los tests de HT-PAY-04
   siguen en verde.
2. **ADR y docs.** Existe `docs/adr/0023-periodo-mensual.md` (enmienda D5) y está enlazado en el
   README de ADRs. `01-pasarela.md`, `wompi.md`, `domain.md` y `data-model.md` ya no dicen "no hay
   periodo mensual".
3. **Modelo.** `Plan` tiene `precios` con 4 Decimal128 opcionales y **no** tiene `periodicidad`.
   `PERIODICIDADES_PLAN` desaparece de `plan.constants.ts` o queda sin uso en el backend.
4. **Validación.** `createPlanSchema`/`updatePlanSchema` aceptan
   `precios: { mensual?: string, … }` con el formato decimal de ADR 0005 y valores mayores que 0. Un
   precio negativo, `"abc"`, un número JSON o una clave de periodo desconocida → `400`.
5. **Respuesta.** `GET /api/admin/plans` devuelve en cada plan `precios` (string o `null` por periodo)
   y `pagable: boolean`. Un plan activo sin ningún precio → `pagable: false`; un plan inactivo →
   `pagable: false` aunque tenga precios.
6. **Migración.** `migrarPreciosPlan(dryRun)`:
   - copia `fotografiaFinanciera.precioFinalCop` a `precios[periodicidad ?? 'mensual']` cuando
     `precios` está vacío, y elimina `periodicidad`;
   - una segunda corrida no cambia nada (devuelve 0);
   - con `dryRun` no escribe;
   - un plan sin fotografía queda sin precios, se reporta en la salida y no falla.
7. **Asignación manual intacta.** `PATCH /api/admin/tenants/:id/plan` sigue congelando
   `fotografiaFinancieraContratada` con `Plan.precio` (USD), y los tests de HU-SAAS-02 siguen en verde.
8. **Panel: estado.** `GET /api/admin/billing/integracion` devuelve `proveedor` (`wompi|stub`),
   `entorno` (`sandbox|production`), las 4 llaves con `presente`, `formatoValido` (según
   `PREFIJOS_WOMPI` del entorno) y `mascara`, además de `urlEventos` (o `null`) y `redirectUrl`.
9. **Panel: sin fugas.** Un test que siembra llaves conocidas en el entorno verifica que **ninguna**
   aparezca completa en el JSON de la respuesta, ni la privada ni los secretos.
10. **Panel: sonda.**
    - Con el stub, `POST /integracion/prueba` → `{ ok: true, latenciaMs }`.
    - Con el cliente Wompi simulado respondiendo 401, timeout o 5xx → `{ ok: false, mensaje }`, con
      el mensaje fijo de cada caso y sin el cuerpo de la respuesta.
11. **Autorización.** Un `admin` (o un usuario sin token) en `/api/admin/billing/*` recibe 403 (o 401).
12. **Frontend: planes.**
    - `PlanForm` ya no tiene `periodicidad` y tiene 4 inputs de precio COP, opcionales.
    - El input de `precio` se rotula como referencia de costeo.
    - `PlanCards` y `PlanTable` muestran los periodos con precio, el ahorro frente a mensual × meses
      (cuando hay precio mensual) y una marca "No pagable" si no tiene precios.
13. **Frontend: integración.**
    - `/admin/billing` muestra el entorno, el estado de cada llave (`Badge`), la URL de eventos con un
      botón **Copiar** y un botón **Probar conexión** con estados de carga, ok y error.
    - Está protegida por el guard de superadmin y se ve bien en light y en dark.
14. **Calidad.** `pnpm --filter @sofiapp/api typecheck` y `test` en verde. `pnpm --filter @sofiapp/web
    build`, `lint` y `test` en verde.
15. **Aislamiento multi-tenant.** Las rutas nuevas son globales de superadmin (sin `requireTenant`) y
    no leen ni escriben ninguna colección scoped. `plans` es un catálogo global. Un test confirma que
    un token de `admin` con `tenantId` no puede invocarlas, y `tsc --noEmit` está en verde.

## Dependencias

- **Requiere:** HT-PAY-01 (`getPaymentProvider`, `obtenerTokensAceptacion`, `PREFIJOS_WOMPI`),
  HT-PAY-04 (`PERIODOS_COBRO`, modelos), HU-SAAS-02 (planes, costeo, asignación) y HT-PAY-02 (rama
  base).
- **Habilita:** HU-BILL-02 (catálogo pagable por periodo, en COP).
- **Preguntas abiertas:**
  1. La landing dice que los precios "no incluyen impuestos aplicables", mientras que D3 fija que el
     precio en COP **incluye** el IVA del 19%. Hay que alinear el texto de la landing antes de cobrar
     en producción (HT-PAY-06).
  2. Los planes existentes sin fotografía financiera quedan sin precio tras migrar. El superadmin
     debe fijarlos a mano antes de habilitar el pago.
