# HT-PAY-06 — Salida a producción de Wompi: checklist, pruebas en sandbox y smoke test real (spec ligero)

> SDD camino ligero: el QUÉ y las tasks en un solo archivo. Sin plan.md ni tasks.md.
> Spec 4 (última) de la cadena `docs/plans/06-cobro-automatico-ingresos-y-produccion.md` (§2 D11,
> §4 «HT-PAY-06», §5). **Solo documentación y verificación: no hay funcionalidad nueva ni código de
> producto.** Si el checklist encuentra un defecto, se anota y se corrige en su propia spec o fix (D11),
> nunca dentro de esta.

**Estado:** implementado
> Pendiente de ejecución por Johan: criterios 1 (recorrido y marcado del checklist), 4, 5, 6, 7, 8, 9 y 10 (tasks 5 a 8b). Los criterios 2, 3 y 11 y las tasks 0 a 4 y 9 quedan hechos.

## Objetivo

Dejar escrito y verificado todo lo que hace falta para cobrar de verdad con Wompi: un checklist
operativo de producción en `docs/integrations/wompi.md`, las variables de pagos completas en
`docs/00-deploy.md`, la guía de pruebas en sandbox ampliada (incluida la renovación automática) y un
smoke test real con el monto mínimo, que llega a `APROBADO`, activa la suscripción, crea la factura
por emitir y queda reversado desde el panel de Wompi.

## Endpoints

Ninguno nuevo. Se ejercitan los existentes:

| Método | Ruta | Rol | Para qué en esta spec |
|---|---|---|---|
| GET | `/api/admin/billing/integracion` | superadmin | Entorno, llaves con prefijo válido, URL de eventos y de retorno |
| POST | `/api/admin/billing/integracion/prueba` | superadmin | Sonda de conectividad (`GET /merchants/info`) |
| POST | `/api/billing/attempts` | principal | Pago manual (sandbox y smoke test) |
| POST/GET/DELETE | `/api/billing/payment-method` | principal | Tarjeta guardada (sandbox) |
| PATCH | `/api/billing/subscription/auto-renew` | principal | Switch (sandbox) |
| POST | `/api/webhooks/wompi` | público (checksum) | Eventos de Wompi |
| GET | `/api/saas/revenue` | superadmin | El cobro del smoke test aparece en «Cobros del mes» |

## Decisiones de esta spec (dentro del marco del plan 06)

1. **Dónde vive cada cosa.**
   - El **checklist de producción** va en `docs/integrations/wompi.md`, en una sección nueva
     **§13 «Salida a producción»**, con casillas y la fecha y el responsable de cada verificación.
   - La **guía de pruebas en sandbox** sigue siendo **una sola**: `PRUEBA-MANUAL-PASARELA.md` (raíz). No
     se duplica en `wompi.md`: §13 la enlaza. HT-PAY-06 le agrega los casos que faltan (decisión 3).
     No se mueve de sitio, porque HU-BILL-12 también la edita (§2 y §4 pasan de `curl` a la UI) y
     moverla rompería esa task.
   - Las **variables** van en `docs/00-deploy.md` Fase 5 (backend) y Fase 7 (frontend). El smoke test
     de pagos se agrega a la **Fase 11**.
2. **Resultado de cada verificación.** Cada casilla queda marcada con la fecha y lo observado, o
   abierta con el defecto anotado en una tabla **«Defectos encontrados»** de §13 (síntoma, spec o fix
   sugerido). Un defecto **bloqueante** (que impide cobrar bien o pone en riesgo datos) detiene el
   smoke test real hasta que su fix se fusione. HT-PAY-06 no corrige código.
3. **Casos de sandbox que se agregan a la guía** (los demás ya están en `PRUEBA-MANUAL-PASARELA.md`
   §0–§5):
   - **PSE pendiente que se concilia** sin intervención (barrido `payments-reconcile`), tomado de la
     sección 3.6 del informe `docs/plans/reports/04-catalogo-planes-y-checkout-simple/2026-11-30-siguientes-acciones.md`.
   - **Evento duplicado**: reenviar el mismo evento desde el panel de Wompi (con túnel) y comprobar
     que la vigencia no se suma dos veces y que `payment_events` lo registra una sola vez.
   - **Renovación por la UI** (cuando HU-BILL-12 esté fusionada): guardar tarjeta con el Widget en modo
     tokenización, encender el switch, renovación aprobada (4242) y rechazada con su único reintento
     (4111). Si Wompi no deja **guardar** la 4111 (`422`), el rechazo de la renovación se prueba con
     la tarjeta de sandbox que Wompi documente para rechazar cobros posteriores; si no hay ninguna, se
     anota como no verificable en sandbox.
   - **CSP del SPA contra el Widget** (pendiente heredado de HT-PAY-05): con la consola abierta en un
     *preview* de Vercel, el pago con Widget y la tokenización no muestran violaciones de CSP.
   - **Prueba de contrato** (`WOMPI_CONTRACT_TEST=1`, `wompi.contract.test.ts`), que nunca se ha
     ejecutado: cierra los ⚠️ de mayúsculas del checksum (§4), la autenticación de
     `/transactions?reference=` (§9) y estados adicionales (§5).
   - **Preguntas abiertas de §12.3**: si el cobro con fuente exige que `customer_email` coincida con el
     de la fuente, y qué devuelve un cobro no-COF que pide 3DS (`PENDING` u otro). Se anota lo observado
     en `wompi.md` §12.3 y se quita el ⚠️ correspondiente.
4. **Smoke test con un plan de prueba inactivo (decisión de Johan).** El monto es el **mínimo que
   acepte Wompi** en producción (se confirma en la documentación o el panel de Wompi el día de la prueba;
   esta spec no lo fija). El reverso lo hace Johan en el panel de Wompi. Como `POST /api/billing/attempts`
   rechaza un plan inactivo (409 «El plan no está disponible», `billing-plan-price.ts`) pero la
   aprobación activa con el snapshot del pago sin exigir que el plan siga activo
   (`payment.aplicacion.ts`, `buildPlanAssignment(..., { requireActive: false })`), el procedimiento,
   sin tocar código, es:
   1. Superadmin crea el plan **«Smoke test (interno)»**, **inactivo**, con precio mensual = monto
      mínimo (COP con IVA), sin `featured`.
   2. Superadmin crea una empresa interna **sin plan**, con su usuario principal y el perfil fiscal
      completo (datos de SofiApp, no de un cliente). Al estar sin plan, la regla de nivel no aplica.
   3. Superadmin **activa** el plan; el principal abre «Ver planes», elige ese plan en mensual y pulsa
      «Pagar» (se crea el intento firmado). **Inmediatamente** el superadmin **desactiva** el plan. El
      plan queda visible en el catálogo solo esos segundos.
   4. El principal paga en el Widget con una tarjeta real dentro del TTL del intento
      (`BILLING_CHECKOUT_TTL_MIN`, 30 min).
   5. Se verifica: pago `APROBADO` (por webhook, no solo por conciliación), suscripción `activa` con su
      vigencia, factura `pending_issue` en el panel del superadmin, el cobro en «Cobros del mes» de
      HU-SAAS-07.
   6. Johan reversa la transacción en el panel de Wompi. Si Wompi envía `VOIDED`, el pago **sigue
      `APROBADO`** y el evento queda `requiere_revision` (comportamiento documentado en §5 de
      `wompi.md`); se verifica eso y se anota. Si el reverso no genera evento, se anota también.
   7. La empresa interna deja el cobro automático apagado y sin tarjeta; vence y se bloquea sola.
5. **Pasos previos de Johan: solo se verifican.** HT-PAY-06 no fusiona ramas, no corre
   `migrate:plan-catalog`, no carga precios, no avisa a nadie ni configura nada en Wompi. Verifica y
   anota en §13:
   - cadenas de los planes 03, 04, 05 y 06 fusionadas en `develop` y `main` (merge commits presentes);
   - `migrate:plan-catalog` aplicado en producción: superadmin → Planes muestra Starter, Pro y
     Enterprise con su nivel y «Pro» destacado (o el `--dry-run` que Johan corra no reporta cambios
     pendientes);
   - precios por periodo cargados en los planes activos (`GET /api/billing/plans` no deja un plan
     activo sin precio mensual);
   - aviso enviado a las empresas en `prueba` sin plan (confirmación de Johan, con fecha);
   - datos fiscales del emisor (`INVOICE_ISSUER_*`, `INVOICE_VAT_RATE_PCT`) confirmados por el
     contador (confirmación de Johan, con fecha).

6. **Residuo del smoke test: se acepta y se documenta (decisión de Johan, opción A).** Tras el reverso
   quedan datos reales de un cobro que ya no existe: el pago `APROBADO`, la suscripción `activa` de la
   empresa interna (suma al MRR hasta que venza) y una factura `pending_issue`. `invoices` solo tiene
   `pending_issue` e `issued`, así que la factura seguirá en la lista del superadmin y en la antigüedad
   de facturas de HU-SAAS-07. No se toca código ni se editan datos a mano en producción:
   - §13 anota el `tenantId` de la empresa interna, la `reference` del pago y el número o id de la
     factura, marcados como «smoke test, reversado, no emitir».
   - La factura **no se emite** ante la DIAN.
   - El MRR se corrige solo cuando la suscripción de la empresa interna vence (un mes), sin intervención.
   - **Verificación con el contador:** Johan confirma con el contador que una factura nunca emitida de
     un cobro reversado no exige nota crédito, y §13 lo anota con la fecha. Si el contador dice lo
     contrario, se registra en la tabla «Defectos encontrados» para resolverlo fuera de esta spec.

## Hechos de Wompi verificados el 2026-12-05 (`docs.wompi.co`) que entran al checklist

- **COF con RBM.** `recurrent: true` solo aplica COF con Visa/Mastercard y procesador **RBM**; si no,
  la transacción sale **sin COF y sin error** (página «Fuentes de pago»). Checklist: confirmar con Wompi
  que el comercio procesa por RBM; si no, el cobro automático puede pedir 3DS o rechazarse.
- **3DS para fuentes de pago.** Se solicita al **equipo de fraude de Wompi**; en Mastercard aplica
  **3RI** para cobros automáticos (página «Fuentes de pago con 3DS»). Checklist: solicitud enviada y
  respuesta anotada con fecha.
- **`GET /merchants/:llave` dejó de existir el 2026-10-31**; se usa `GET /merchants/info` (página
  «Tokens de aceptación»). **Verificado en el código el 2026-12-05:** `obtenerTokensAceptacion()`
  (`apps/backend/src/integrations/payments/wompi.provider.ts`) ya llama a `/merchants/info` con
  `x-merchant-public-key`, y su test lo comprueba. No hay defecto que abrir.
- **El Widget tokeniza solo con `<script data-widget-operation="tokenize">` dentro de un `<form>`**
  (página «Fuentes de pago»). Checklist: el adaptador `lib/wompi-tokenize.ts` de HU-BILL-12 usa esa
  forma (opción B de su «Pendiente de decisión»); si usara otra, es un defecto de HU-BILL-12 que se
  corrige en su propio fix. `wompi.md` §12.1 deja de marcar ⚠️ el modo de tokenización.

## Criterios de aceptación

1. **Checklist de producción en `wompi.md` §13**, con casillas, fecha y responsable, que cubre como
   mínimo:
   - llaves de producción con prefijos válidos (`pub_prod_`, `prv_prod_`, `prod_events_`,
     `prod_integrity_`), `WOMPI_ENV=production`, `PAYMENTS_PROVIDER=wompi`; el panel de la integración
     (HU-BILL-01) las muestra «presentes y bien formadas» y la sonda responde `ok`;
   - `VITE_WOMPI_PUBLIC_KEY=pub_prod_…` en Vercel (con redeploy) y `check-bundle-secrets` en verde;
   - URL de eventos `API_PUBLIC_URL/api/webhooks/wompi` registrada en el panel de **producción** de
     Wompi, y `WOMPI_REDIRECT_URL` = `https://app.<dominio>/settings/billing/return`;
   - CSP de `apps/frontend/vercel.json` desplegada con el dominio real de la API, sin violaciones con
     el Widget (pago y tokenización);
   - rate limits activos (webhook, intentos, guardar tarjeta) con Redis `noeviction`;
   - `TRUST_PROXY_HOPS` correcto para la topología real (1 con Nginx, 2 con Cloudflare proxied);
   - worker corriendo con las colas `payments`, `payments-reconcile` y `subscription-renewal`;
   - procesador RBM confirmado para COF, y 3DS para fuentes de pago (3RI en Mastercard) solicitado al
     equipo de fraude de Wompi;
   - cuenta bancaria registrada y comercio aprobado por Wompi;
   - `obtenerTokensAceptacion()` usa `GET /merchants/info` (verificado);
   - el Widget tokeniza con `data-widget-operation="tokenize"` dentro de un `<form>`.
2. **Variables en `00-deploy.md`.** La Fase 5 lista todas las variables de pagos que valida `env.ts`
   (`PAYMENTS_PROVIDER`, `WOMPI_ENV`, las 4 llaves, `WOMPI_REDIRECT_URL`, `WOMPI_HTTP_TIMEOUT_MS`,
   `API_PUBLIC_URL`, las de conciliación, de renovación, de rate limit y `LEGAL_RECURRING_*`) con sus
   valores de producción esperados; ninguna variable de pagos de `env.ts` falta en la guía. La Fase 11
   incluye el smoke test de pagos y enlaza a `wompi.md` §13.
3. **Guía de sandbox ampliada** en `PRUEBA-MANUAL-PASARELA.md` con los casos de la decisión 3, sin
   duplicar los que ya tiene; `wompi.md` §13 la enlaza.
4. **Pruebas en sandbox ejecutadas** y anotadas con fecha: aprobado, rechazado, PSE pendiente que se
   concilia, evento duplicado sin doble suma, renovación aprobada (suma desde `vigenciaHasta` y crea
   factura) y renovación rechazada con un único reintento.
5. **Incógnitas cerradas o anotadas:** mayúsculas del checksum, autenticación de
   `/transactions?reference=`, correo del cobro con fuente y cobro no-COF con 3DS. `wompi.md` §4, §9,
   §12.1 y §12.3 reflejan lo observado y pierden el ⚠️ que se haya cerrado.
6. **Pasos previos de Johan verificados** (decisión 5), cada uno con fecha y evidencia, sin que
   HT-PAY-06 los ejecute.
7. **Smoke test real** según la decisión 4: un cobro real con el monto mínimo en un plan inactivo llega
   a `APROBADO` por webhook, activa la suscripción de la empresa interna, crea la factura
   `pending_issue`, aparece en «Cobros del mes» del panel de ingresos y queda reversado en Wompi; el
   efecto del reverso en SofiApp queda anotado.
8. **Residuo del smoke test documentado** (decisión 6): §13 anota el `tenantId`, la `reference` del
   pago y la factura como «smoke test, reversado, no emitir»; la factura queda `pending_issue` y no se
   emite; se deja constancia de que el MRR se corrige solo al vencer la suscripción; y queda anotada,
   con fecha, la confirmación del contador de que esa factura no requiere nota crédito. No hay cambios
   de código ni ediciones manuales de datos.
9. **Defectos.** Todo defecto encontrado queda en la tabla de §13 con su spec o fix sugerido; ninguno se
   corrige dentro de HT-PAY-06. El smoke test real no se hace con un defecto bloqueante abierto.
10. **Aislamiento:** esta spec no añade código. El smoke test usa una empresa interna propia; la
    tarjeta, el pago y la factura solo aparecen en esa empresa (el principal de otra empresa no los ve
    en Facturación), y el panel de ingresos los muestra solo como agregados.
11. `tsc --noEmit` en verde: `pnpm --filter @sofiapp/api typecheck` y
    `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` siguen en verde, sin cambios de
    código.

## Fuera

- Corregir defectos que encuentre el checklist (cada uno en su spec o fix, D11).
- Ejecutar los pasos previos de Johan (fusiones, migración, precios, aviso, contador).
- Reversos, anulaciones o notas crédito desde la UI (plan 06 §1).
- Desafío 3DS al guardar la tarjeta en la UI (spec propia, cuando Wompi active 3DS para fuentes).
- Estado nuevo de factura para anularla, o borrar a mano el residuo del smoke test (decisión 6: se
  acepta y se documenta).
- Otros medios como fuente de pago, correos de aviso, exportes del panel (plan 06 §1).

## Dependencias

- **Requiere (fusionadas y desplegadas):** HU-BILL-04, HU-BILL-12, HU-SAAS-07, HT-PAY-05 y el resto de
  las cadenas 03–05; ADR 0021, 0022, 0024, 0026.
- **Insumos:** `docs/integrations/wompi.md`, `docs/00-deploy.md`, `PRUEBA-MANUAL-PASARELA.md`, el
  informe `docs/plans/reports/04-catalogo-planes-y-checkout-simple/2026-11-30-siguientes-acciones.md`
  (§3, pasos de sandbox).
- **Cierra:** la pasarela Wompi (planes 01 y 06).

## Tasks (ejecutar con /sdd-implement)

- [x] **0. Precondición.** (Hecho: HU-BILL-04/12/SAAS-07 en `implementado`; `features/billing/lib/wompi-tokenize.ts` usa `data-widget-operation="tokenize"` dentro de un `<form>`; sin defecto.) Confirmar que HU-BILL-04, HU-BILL-12 y HU-SAAS-07 están implementadas en la
      rama base. Leer `lib/wompi-tokenize.ts` y anotar si usa `data-widget-operation="tokenize"` dentro
      de un `<form>`; si no, registrar el defecto (fix de HU-BILL-12).
- [x] **1. `wompi.md` §13 «Salida a producción».** Checklist del CA 1 con casillas, fecha y
      responsable; los cuatro hechos verificados el 2026-12-05 con su fuente; tabla «Defectos
      encontrados»; enlace a `PRUEBA-MANUAL-PASARELA.md`; procedimiento del smoke test (decisión 4) y
      subsección «Residuo del smoke test» (decisión 6) con los campos `tenantId`, `reference` y factura,
      la nota «smoke test, reversado, no emitir», la corrección del MRR al vencer y la casilla de la
      confirmación del contador (sin nota crédito).
- [x] **2. `wompi.md` §12.1 y §12.3.** Quitar el ⚠️ del modo tokenización con el hecho verificado;
      anotar la condición RBM y 3RI.
- [x] **3. `00-deploy.md`.** Fase 5: fila de Pagos (Wompi) con todas las variables de `env.ts` y sus
      valores de producción; Fase 7: `VITE_WOMPI_PUBLIC_KEY` con `pub_prod_…`; Fase 11: casillas del
      smoke test de pagos con enlace a §13.
- [x] **4. `PRUEBA-MANUAL-PASARELA.md`.** Agregar los casos de la decisión 3 (PSE, duplicado, CSP,
      prueba de contrato, preguntas de §12.3, renovación por la UI) sin duplicar los existentes.
- [ ] **5. Pruebas en sandbox** (Johan las ejecuta; el agente prepara y registra): marcar resultados y
      cerrar o anotar las incógnitas en `wompi.md` §4, §9, §12.3.
- [ ] **6. Verificar pasos previos de Johan** (decisión 5) y registrarlos en §13.
- [ ] **7. Checklist de producción** recorrido y marcado; defectos a la tabla.
- [ ] **8. Smoke test real** (decisión 4), solo sin defectos bloqueantes; reverso por Johan; resultado
      anotado en §13.
- [ ] **8b. Residuo del smoke test** (decisión 6): anotar en §13 el `tenantId`, la `reference` del pago
      y la factura como «smoke test, reversado, no emitir»; comprobar que la factura sigue
      `pending_issue` y no se emitió; registrar con fecha la confirmación del contador de que no
      requiere nota crédito (si dice lo contrario, va a «Defectos encontrados»).
- [x] **9. Cierre.** `pnpm --filter @sofiapp/api typecheck` y
      `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde; `**Estado:**`
      actualizado.
