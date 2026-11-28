# HT-PAY-03 — Conciliación periódica, expiración de checkouts abandonados y marca `vencida` (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Es el segundo paso de la cadena `docs/plans/03-facturacion-activacion-conciliacion-dian.md`
> (orden 2 de 3): un barrido del worker reconcilia con Wompi los pagos `PENDIENTE` que no recibieron
> evento, expira los checkouts abandonados y marca `vencida` la suscripción cuya vigencia pasó.
> Hereda D1–D10 de `docs/plans/01-pasarela.md` y D1–D9 del plan de la cadena (vinculantes D1, D6 y D7).

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que esta spec define va en inglés: funciones, tipos,
> archivos, cola (`payments-reconcile`), job, variables de entorno, comentarios y tests. Los campos y
> valores legados de `payments` y `subscriptions` (`estado`, `expiraEn`, `vigenciaHasta`,
> `PENDIENTE`, `EXPIRADO`, `activa`, `vencida`, `origenTransicion: 'conciliacion'`) se leen y
> escriben tal cual, **solo en el borde**; no se renombran aquí.

## Historia

> Como **usuario principal** de una empresa quiero que, si pagué por PSE y la confirmación llegó
> tarde o se perdió, mi plan se active solo sin que tenga que volver a la pantalla de pago ni escribir
> a soporte. Como **plataforma** quiero que los checkouts abandonados no queden `PENDIENTE` para
> siempre y que una suscripción sin renovar figure `vencida` en cuanto pasa su vigencia.

## Objetivo

Hoy un pago solo se mueve cuando llega el webhook de Wompi (HT-PAY-02), cuando el admin está en la
pantalla de retorno (polling de HU-BILL-02) o cuando crea un intento nuevo y el anterior estorba
(HU-BILL-02 expira ese único pendiente). Si el evento se pierde y nadie vuelve a la pantalla, el pago
queda `PENDIENTE` con el dinero cobrado y sin activación; los checkouts abandonados no se cierran
nunca; y la suscripción `activa` con la vigencia pasada nunca pasa a `vencida`. Esta spec:

1. Añade un **job repetible** en el worker (`upsertJobScheduler`, patrón ADR 0020) en una cola
   propia `payments-reconcile` (D6), con frecuencia y antigüedad configurables por env.
2. **Reconcilia** los `PENDIENTE` de más de X minutos preguntando a Wompi y aplicando la respuesta con
   `aplicarTransaccionProveedor(..., 'conciliacion')`: si viene `APROBADO`, activa **por la misma
   función y la misma transacción de HU-BILL-03** (D1), sin camino nuevo, y deja el mismo enganche de
   la factura de HU-BILL-07.
3. **Expira** (`EXPIRADO`) los `PENDIENTE` cuyo `expiraEn` ya pasó y de los que Wompi no tiene
   ninguna transacción, con la transición condicional de siempre.
4. **Marca `vencida`** las suscripciones `activa` con `vigenciaHasta < now`, con escritura
   condicional (D7), sin tocar el estado del tenant.
5. Justifica el barrido **cross-tenant** con el mismo patrón que los barridos ya documentados (solo
   identificadores en la lectura global; toda escritura por el repositorio scoped) y lo registra como
   nueva entrada de `docs/multi-tenancy.md` §5, como ya anticipaban ADR 0022 y HT-PAY-04.

## Alcance

**Incluye:**

- **Configuración (`config/env.ts`, Zod, con defaults de D6):**
  - `PAYMENTS_RECONCILE_EVERY_MINUTES` — entero, por defecto **5**: cada cuánto corre el barrido.
  - `PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES` — entero, por defecto **15**: antigüedad (desde
    `createdAt`) a partir de la cual un `PENDIENTE` se consulta en Wompi.
  - La expiración del checkout **no** gana variable nueva: es la `expiraEn` que ya guarda cada pago,
    calculada al crearlo con `BILLING_CHECKOUT_TTL_MIN` (30 min por defecto, HU-BILL-02).
- **Cola y scheduler:** cola nueva `payments-reconcile` (D6), job `reconcile`, scheduler
  `payments-reconcile` registrado con `upsertJobScheduler` al arrancar el worker (idempotente:
  reiniciar no duplica la programación), worker con `concurrency: 1`.
- **Barrido, en este orden y por lotes (paginación por `_id`, nunca todo en memoria):**
  1. **Pendientes:** candidatos = `PENDIENTE` con `createdAt` de más de X minutos **o** con `expiraEn`
     ya vencido. Para cada uno, una sola consulta a Wompi por referencia (`buscarPorReferencia`):
     - con transacción → `aplicarTransaccionProveedor(tenantId, paymentId, tx, 'conciliacion')`.
       `APROBADO` activa (HU-BILL-03); `RECHAZADO`/`ERROR`/`ANULADO` cierran el pago; `PENDING` de
       Wompi (PSE en curso) deja el pago `PENDIENTE` aunque `expiraEn` haya pasado y completa
       `providerTransactionId`/`metodo`.
     - sin transacción y con `expiraEn` vencido (respecto al instante en que empezó el barrido) →
       `transicionarPago(..., 'EXPIRADO', { origen: 'conciliacion' })`, condicional sobre
       `PENDIENTE`.
     - sin transacción y sin vencer → no se toca; se volverá a consultar en el siguiente barrido.
  2. **Suscripciones:** las `activa` con `vigenciaHasta < now` pasan a `vencida` con escritura
     condicional sobre `estado: 'activa'` y `vigenciaHasta < now` (D7). No cambia `planId`, `periodo`,
     vigencias, `origen` ni `ultimoPagoId`, y **no** toca el tenant (D6 del documento base).
- **Fallos:** un fallo de Wompi (red, 5xx, respuesta inesperada) o de la aplicación (incluida la
  activación que aborta la transacción de HU-BILL-03) en un pago **no corta el lote**: se registra con
  ids y se sigue; el pago queda `PENDIENTE` y se reintenta en el siguiente barrido.
- **Aislamiento:** la consulta global de cada paso solo proyecta `{ _id, tenantId }`; cada pago y cada
  suscripción se relee y se escribe con `*Scoped` y el `tenantId` de su propia fila.
- **Índice nuevo** en `subscriptions`: `{ estado: 1, vigenciaHasta: 1 }`, cross-tenant (no empieza
  por `tenantId`), documentado junto al índice como los de los demás barridos. En `payments` se
  reutiliza el `{ estado: 1, expiraEn: 1 }` que HT-PAY-04 ya dejó para este barrido.
- **Docs:** `docs/multi-tenancy.md` §5 (entrada nueva del barrido de conciliación),
  `docs/data-model.md` (`subscriptions`: índice nuevo; quitar «las escrituras llegan con…»),
  `docs/integrations/wompi.md` (§5 `EXPIRADO` y §7 «Conciliación y expiración»),
  `docs/00-deploy.md` (variables nuevas), `docs/architecture.md` (cola nueva en el diagrama del
  worker) y el comentario de `config/queues.ts` que reservaba la cola `payments` para esto.

**Fuera (y a dónde va):**

- Cualquier camino de activación propio: la conciliación activa **solo** a través de
  `aplicarTransaccionProveedor` y la función de HU-BILL-03 (D1). No se toca la activación.
- Crear la factura `pending_issue` → **HU-BILL-07**, en el enganche que HU-BILL-03 deja dentro de la
  transacción; la conciliación lo hereda sin código propio.
- Suspender o bloquear al tenant por una suscripción `vencida`, gracia, prorrateo y cobro automático
  (D6 del plan; HU-BILL-04).
- Avisos por correo o notificaciones de vencimiento, panel de ingresos, cambios de frontend (la UI ya
  muestra el estado `vencida` que devuelve `GET /api/billing/subscription`).
- Reabrir un pago terminal: los terminales son inmutables (ADR 0021). Un `APROBADO` de Wompi sobre un
  pago ya `EXPIRADO` sigue el mapeo actual de HT-PAY-02 (ver nota de riesgo en `plan.md` §3).
- Cambios de contrato de la API: esta spec no añade ni cambia endpoints.
- Migrar a inglés los campos legados de `payments`/`subscriptions`.

## Criterios de aceptación

1. **Configuración.** Sin variables definidas, el barrido corre cada 5 min y consulta los pendientes
   de más de 15 min. Valores no enteros, cero o negativos en `PAYMENTS_RECONCILE_EVERY_MINUTES` o
   `PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES` hacen fallar el arranque (Zod).
2. **Scheduler.** Al arrancar, el worker registra el scheduler `payments-reconcile` con
   `upsertJobScheduler` y `every = PAYMENTS_RECONCILE_EVERY_MINUTES × 60 000 ms`, sobre la cola
   `payments-reconcile`; reiniciar el worker no duplica la programación.
3. **Pendiente reconciliado a `APROBADO`.** Un `PENDIENTE` de más de X minutos cuyo `buscarPorReferencia`
   devuelve una transacción `APPROVED` con monto, moneda y referencia correctos queda `APROBADO` con
   `origenTransicion: 'conciliacion'`, y la suscripción del tenant queda `activa` con `ultimoPagoId`
   = ese pago, por `aplicarTransaccionProveedor` (sin otra llamada a la activación).
4. **Otros finales.** Si Wompi devuelve `DECLINED`/`ERROR`/`VOIDED`, el pago queda `RECHAZADO`/
   `ERROR`/`ANULADO` con `origenTransicion: 'conciliacion'` y la suscripción no cambia.
5. **Expiración.** Un `PENDIENTE` con `expiraEn` anterior al inicio del barrido y sin ninguna
   transacción en Wompi queda `EXPIRADO`, `finalizadoEn` fijado y `origenTransicion: 'conciliacion'`;
   la suscripción no cambia.
6. **PSE en curso no se expira.** Un `PENDIENTE` con `expiraEn` vencido cuya transacción en Wompi está
   `PENDING` sigue `PENDIENTE` y gana `providerTransactionId` y `metodo` si no los tenía.
7. **No se consulta antes de tiempo.** Un `PENDIENTE` creado hace menos de X minutos y con `expiraEn`
   futuro no se consulta en Wompi ni se modifica.
8. **Carrera barrido vs webhook.** El barrido y el job del webhook aplicando a la vez la misma
   transacción `APROBADO` dejan el pago `APROBADO` una sola vez y **un solo** periodo sumado. Un
   webhook que aplica primero hace que el barrido termine sin cambios para ese pago; un `EXPIRADO`
   del barrido nunca pisa un pago que el webhook ya cerró (y viceversa).
9. **Fallos aislados.** Si la consulta a Wompi falla para un pago (o la aplicación lanza, incluida
   una activación que aborta), los demás candidatos del lote se procesan igual; el pago que falló
   sigue `PENDIENTE` y en el siguiente barrido se reconcilia con normalidad. El job no falla por ello.
10. **Lotes.** Con más candidatos que el tamaño de lote, el barrido los procesa todos en una pasada,
    paginando por `_id`, sin repetir ninguno ni cargar el conjunto entero en memoria.
11. **`vencida` solo si la vigencia pasó (D7).** Una suscripción `activa` con `vigenciaHasta < now`
    pasa a `vencida` y conserva `planId`, `planVersion`, `periodo`, `vigenciaDesde`, `vigenciaHasta`,
    `origen` y `ultimoPagoId`. Una `activa` con `vigenciaHasta` futura, una `sin_plan` y una ya
    `vencida` no cambian. El `estado` del tenant (`prueba`, `activo` o `suspendido`) no cambia.
12. **Carrera `vencida` vs activación.** Si una activación (pago o manual) extiende la vigencia entre
    la lectura global y la escritura del barrido, la escritura condicional no casa y la suscripción
    queda `activa` con la vigencia nueva. Si el barrido gana, la activación posterior calcula desde
    ahora (regla de HU-BILL-03) y deja la suscripción `activa`.
13. **Logs sin PII.** Cada barrido registra un resumen con conteos y cada fallo solo con `tenantId`,
    `paymentId` y `reference`; nunca datos fiscales, del pagador ni respuestas crudas de Wompi.
14. **Aislamiento multi-tenant.** Con pagos y suscripciones de los tenants A y B, el barrido mueve
    cada uno solo con su propio `tenantId`: aprobar el pendiente de A no crea ni modifica la
    suscripción ni el pago de B; marcar `vencida` la suscripción de A no toca la de B. Las dos
    consultas globales devuelven solo `{ _id, tenantId }`, y toda relectura y escritura va por
    `*Scoped`. La excepción queda documentada en `docs/multi-tenancy.md` §5.
15. **Calidad.** `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) y
    `pnpm --filter @sofiapp/api test` en verde, incluidos los tests de aislamiento.

## Dependencias

- **Requiere:** HU-BILL-03 (en esta misma rama, aún sin implementar: `aplicarTransaccionProveedor`
  con la rama `APROBADO` en transacción, `activateSubscriptionFromPayment`, CAS de la suscripción,
  `transicionarPago(..., options?)`); en `develop`: HT-PAY-04 (modelos, máquina de estados,
  `expiraEn`, índice `{ estado, expiraEn }`), HT-PAY-01 (`buscarPorReferencia`,
  `consultarTransaccion`, stub), HT-PAY-02 (`aplicarTransaccionProveedor`, cola `payments`),
  HU-BILL-02 (`BILLING_CHECKOUT_TTL_MIN`, expiración puntual del pendiente previo). ADR 0020, 0021,
  0022.
- **Habilita:** HU-BILL-07 (las activaciones de la conciliación crean su factura en el mismo
  enganche que las del webhook y el polling) y el cierre del objetivo de la cadena («un `PENDIENTE`
  sin evento se reconcilia solo; una suscripción con `vigenciaHasta` pasada queda `vencida`»).
