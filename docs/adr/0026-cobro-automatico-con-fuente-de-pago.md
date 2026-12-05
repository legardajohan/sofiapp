# ADR 0026 — Cobro automático con fuente de pago de Wompi

**Estado:** aceptada · **Fecha:** 2026-12-04 · **Contexto:** plan
`docs/plans/06-cobro-automatico-ingresos-y-produccion.md` (D1–D9; HU-BILL-04, HU-BILL-12) ·
**Precisa:** [ADR 0024](0024-catalogo-por-niveles-cambio-de-plan-y-aceptaciones.md) (aceptaciones) y
la D10 de `docs/plans/01-pasarela.md` · **Amplía:** la lista de rutas exentas de
[ADR 0025](0025-pago-primero-y-bloqueo-por-falta-de-pago.md) (decisión 3) · **Complementa:**
[ADR 0005](0005-decimal-money.md), [ADR 0020](0020-recordatorios-por-barrido.md),
[ADR 0021](0021-modelo-de-cobro-wompi.md), [ADR 0022](0022-tenant-por-referencia-wompi.md) y
[ADR 0023](0023-periodo-mensual.md)

## Contexto

La D10 del plan 01 y la decisión 10 de ADR 0021 dejaron reservada la renovación automática: opcional,
controlada por un switch del tenant y posible solo con una tarjeta suscrita como fuente de pago de
Wompi. El campo `subscriptions.renovacionAutomatica` existe desde HT-PAY-04, pero nada lo usa.

Hoy SofiApp cobra solo con el **Widget / Web Checkout** de Wompi: el pagador escribe la tarjeta en
Wompi, y SofiApp nunca crea transacciones por API ni guarda nada de la tarjeta (PCI SAQ-A,
D-HT-PAY-05). El cobro automático cambia eso en tres puntos:

1. SofiApp tiene que conservar algo que le permita cobrar sin que el principal esté presente: una
   **fuente de pago** de Wompi (`payment_source`).
2. SofiApp crea la transacción **por API**, con la llave privada. Wompi exige entonces sus tokens de
   aceptación (`acceptance_token`, `accept_personal_auth`), que ADR 0024 había dejado de pedir porque
   en el Widget los recoge Wompi.
3. Un proceso del worker decide **cuándo** cobrar, y tiene que hacerlo una sola vez por ciclo aunque
   haya varios workers, sin cobrar un monto equivocado y sin activar nada por un camino distinto del
   de siempre (D4 del plan 01).

Además, el CA 19 de HU-BILL-08 (que el Widget pida y exija la aceptación de Wompi sin tokens del
comercio) seguía pendiente de sandbox, con un respaldo descrito en ADR 0024.

## Decisión

1. **CA 19 confirmado; no hay respaldo.** Johan lo confirmó en sandbox el 2026-12-01: el Widget
   muestra y exige la aceptación de Wompi sin tokens del comercio. La decisión 6 de ADR 0024 queda
   firme para el pago con Widget, la alternativa de respaldo de ADR 0024 no se aplica y HT-PAY-07 se
   descarta. Queda anotado en `docs/integrations/wompi.md` §6 y en `tasks.md` de HU-BILL-08. (D1)

2. **La tarjeta se tokeniza en Wompi, nunca en SofiApp.** El principal escribe la tarjeta en el
   **Widget de Wompi en modo tokenización**. El frontend solo recibe un token de un uso (`tok_…`) y se
   lo pasa al backend, que crea la fuente con `POST /v1/payment_sources` y la llave privada. El
   número, la fecha y el CVC nunca pasan por el frontend propio ni por el backend: se mantiene SAQ-A.
   - Queda **prohibido** un formulario propio de tarjeta, y también llamar desde el frontend a
     `POST /v1/tokens/cards`: ambos ponen el número en una página de SofiApp.
   - **Respaldo** si el Widget no ofrece el modo tokenización en la versión vigente: el **Web
     Checkout** de Wompi, también alojado por Wompi. Nunca un formulario propio. (D2)

3. **Aceptaciones de la fuente de pago.** Crear la fuente exige los tokens de aceptación de Wompi
   (`acceptance_token` y `accept_personal_auth`, Habeas Data). Se suman a una aceptación propia de
   SofiApp. (D3)
   - **Wompi:** el backend los obtiene con `obtenerTokensAceptacion()` (`GET /merchants/info`), los
     envía al crear la fuente y los guarda en `payment_methods.acceptance`. El usuario los ve antes de
     guardar la tarjeta: el diálogo muestra la línea legal «Al guardar tu tarjeta aceptas los
     términos y la autorización de datos de Wompi», con los dos `permalink`. Es el mismo patrón que
     ya describía el respaldo de ADR 0024, aplicado solo aquí. Si el Widget en modo tokenización
     también muestra su propia aceptación, la línea se conserva igual.
   - **SofiApp:** una casilla explícita de **autorización de cobro recurrente** («Autorizo a SofiApp a
     cobrar en esta tarjeta la renovación de mi plan…»), obligatoria para guardar la tarjeta. Se
     guarda con su versión, la fecha y la IP (`req.ip`, confiable por `TRUST_PROXY_HOPS`).
   - El documento y su versión vienen de variables de entorno nuevas, **`LEGAL_RECURRING_URL`** y
     **`LEGAL_RECURRING_VERSION`**, validadas en `env.ts` y con defaults como las `LEGAL_TERMS_*`
     (URL: la de la landing, `…/#terminos`; versión: `2026-12`). Decisión de Johan del 2026-12-04:
     **no** se sube `LEGAL_TERMS_VERSION`, así que nadie tiene que volver a aceptar los términos para
     seguir pagando a mano.
   - Si el cliente envía una versión distinta de la vigente, el backend responde 409, como con los
     términos (ADR 0024 §6). Cambiar `LEGAL_RECURRING_VERSION` **no** invalida las tarjetas ya
     guardadas: cada una conserva la versión que se aceptó. Pedir una nueva aceptación a las
     tarjetas existentes sería otra decisión, fuera de este ADR.
   - Esto **precisa ADR 0024**: los tokens de Wompi siguen siendo opcionales en `payments` (Widget),
     pero son **obligatorios** en `payment_methods` (fuente de pago por API).

4. **Solo se guarda lo mínimo.** Colección nueva **`payment_methods`**, *scoped* y con campos en
   inglés (regla 8), con una sola activa por tenant (índice único parcial). (D4)
   - Guarda: `providerPaymentSourceId`, `brand`, `last4`, `expMonth`/`expYear` si Wompi los devuelve,
     `status` (`active` | `removed`), las aceptaciones de la decisión 3 y `createdBy`.
   - **Nunca** guarda el token de la tarjeta (`tok_…`), el número, el CVC, el titular ni el cuerpo de
     la respuesta de Wompi.
   - Guardar una tarjeta nueva marca la anterior como `removed` en la misma transacción. Borrar la
     tarjeta es un borrado lógico (`status: 'removed'`), no físico: conserva la evidencia de la
     autorización que respaldó los cobros ya hechos.
   - Solo tarjetas (`type: CARD`). Nequi, PSE y Bancolombia como fuente quedan fuera.
   - **Tarjeta que vence antes del próximo cobro** (decisión de Johan del 2026-12-04): si Wompi
     devuelve `exp_month`/`exp_year`, se guardan y Facturación avisa con anticipación cuando la
     tarjeta vence antes del próximo cobro. Si Wompi no los devuelve, se guardan `null` y no hay
     aviso. El aviso se **deriva** al leer; no es un campo guardado.

5. **Switch = `subscriptions.renovacionAutomatica`** (campo legado ya reservado; no se renombra,
   regla 8). Solo lo usa el usuario principal (decisión 7 de ADR 0021). (D5)
   - Encenderlo sin una `payment_method` activa responde `AppError` **409**.
   - Borrar la tarjeta apaga el switch **en la misma transacción** de Mongo.
   - Guardar una tarjeta no lo enciende solo: es una acción aparte y explícita.

6. **Renovación por barrido del worker.** Un job repetible (`upsertJobScheduler`, patrón de ADR 0020)
   en una cola nueva, **`subscription-renewal`**. (D6)
   - Busca las suscripciones `activa` con `renovacionAutomatica: true` y `vigenciaHasta` a
     `RENEWAL_DAYS_BEFORE` días o menos (default 3). Es una lectura cross-tenant que solo proyecta
     `{ _id, tenantId }`, como el barrido de HT-PAY-03 (`docs/multi-tenancy.md` §5). Todo lo demás
     se hace por el repositorio *scoped* con ese `tenantId`.
   - Por cada una crea un `payment` `PENDIENTE` con `origin: 'renewal'` y referencia nueva
     (ADR 0021 §8, la que resuelve el tenant en el webhook según ADR 0022). Cobra el **mismo plan y
     periodo** de la suscripción, al **precio actual** del plan, con su snapshot (ADR 0021 §3 y §11,
     dinero según ADR 0005). El monto nunca viene de un cliente.
   - Después crea la transacción en Wompi con `payment_source_id` (el de la tarjeta activa del
     **mismo** tenant) y `recurrent: true`.
   - **La confirmación no cambia:** webhook con checksum, re-consulta y conciliación, todo por
     `aplicarTransaccionProveedor`. No hay código propio de activación. Al aprobarse, la vigencia se
     suma desde `vigenciaHasta` (ADR 0023 §6) y nace la factura `pending_issue`, como en cualquier
     pago.
   - El barrido no cobra a un tenant `suspendido`. Un pago aprobado tampoco levanta un `suspendido`
     (ADR 0025 §2).

7. **Un solo cobro por ciclo.** El ciclo se identifica por la `vigenciaHasta` que se quiere renovar.
   (D7)
   - El pago de renovación guarda **`renewalFor`** (esa `vigenciaHasta`) y **`renewalAttempt`**
     (`1` o `2`, por el reintento de la decisión 8).
   - Un índice único parcial `{ tenantId, renewalFor, renewalAttempt }` (solo `origin: 'renewal'`)
     impide dos cobros del mismo intento del mismo ciclo. La suscripción es única por tenant, así que
     `tenantId` identifica la suscripción.
   - El `jobId` de BullMQ se deriva de la suscripción, del ciclo y del intento, sin `:`.
   - Con eso, dos workers o dos barridos solapados nunca cobran dos veces el mismo ciclo. El índice
     es la garantía; el `jobId` solo evita trabajo repetido.
   - El índice existente de un solo `PENDIENTE` por tenant (ADR 0021 §15) se mantiene. Si el
     principal tiene un intento manual `PENDIENTE`, el barrido no cobra en esa pasada y lo vuelve a
     evaluar en la siguiente. HU-BILL-04 fija el detalle.

8. **Fallo: un solo reintento.** Si la transacción de renovación termina `RECHAZADO` o `ERROR`, se
   reintenta **una vez**, `RENEWAL_RETRY_AFTER_HOURS` horas después (default 24), con una referencia
   nueva (`renewalAttempt: 2`). Si el segundo intento también falla, no hay más intentos en ese ciclo.
   (D8)
   - Facturación muestra «No pudimos cobrar tu renovación» con el botón de pagar a mano (modal de
     compra).
   - El switch sigue encendido. El ciclo siguiente solo existe si alguien paga.
   - Sin pago, la suscripción vence y el tenant se bloquea como en ADR 0025. No hay gracia,
     suspensión automática ni correos.
   - El fallo se **deriva** de los pagos de renovación del ciclo; no se guarda aparte.

9. **Sin precio o con el plan inactivo, no se cobra.** Si el plan vigente ya no tiene precio para el
   periodo, o está inactivo, el barrido **no crea ningún pago**. Guarda el motivo en la suscripción en
   un campo nuevo en inglés, **`renewalIssue`**, y Facturación avisa para que el principal elija plan o
   periodo y pague a mano. El switch sigue encendido. (D9)
   - El campo se limpia cuando se crea un cobro de renovación o cuando se aprueba un pago para la
     suscripción.
   - El barrido nunca cambia el plan ni el periodo por su cuenta.

10. **Rutas nuevas exentas del bloqueo.** Los endpoints del cobro automático van en
    `billing.routes.ts`, solo para el principal y **sin `requireCurrentSubscription`**, como el resto
    de facturación (decisión 7 de ADR 0021):
    - `GET`, `POST` y `DELETE /api/billing/payment-method`;
    - `PATCH /api/billing/subscription/auto-renew`.

    Esto **amplía la lista cerrada de exentas de ADR 0025 §3**, como ese ADR exige. El test de
    inventario de HU-BILL-10 debe incluirlas.

### Precisión sobre ADR 0024

ADR 0024 (decisión 6) sigue igual para el pago con Widget: dos casillas de SofiApp, y la aceptación de
Wompi la recoge su checkout (confirmado en sandbox, decisión 1). Este ADR solo agrega el caso de la
**fuente de pago por API**. Ahí los tokens de Wompi son obligatorios, se muestran con sus `permalink`
y se guardan en `payment_methods`, junto con la autorización de cobro recurrente de SofiApp. Los
pagos de renovación no vuelven a pedir aceptaciones: se apoyan en las de la tarjeta con la que se
cobran.

### Precisión sobre la D10 del plan 01

La D10 decía «se guarda solo el `paymentSourceId`», con los últimos 4 dígitos y la marca para
mostrarlos. Se precisa así: también se guardan el vencimiento (si Wompi lo da), el estado y las
aceptaciones (decisión 4). Nada de eso permite cobrar sin la llave privada de SofiApp.

### Qué dice la documentación de Wompi y qué falta confirmar

No se pudo consultar `docs.wompi.co` durante la redacción de este ADR (2026-12-04). Lo que sigue
resume lo que ya figura en el plan 06 y en `docs/integrations/wompi.md`. Lo marcado con ⚠️ lo cierra
HU-BILL-04 contra la documentación vigente y en sandbox, antes de escribir el cliente.

| Punto | Lo que se espera | Estado |
|---|---|---|
| Widget en modo tokenización | El Widget acepta una operación de tokenización y devuelve un token de tarjeta de un uso, sin crear transacción | ⚠️ por confirmar (nombre del parámetro y forma del resultado). Si no existe: Web Checkout (decisión 2) |
| Crear la fuente | `POST /v1/payment_sources` con la llave privada y `type: CARD`, `token`, `customer_email`, `acceptance_token` y `accept_personal_auth` | Exigencia de los dos tokens: tomada del plan 06 (D3). ⚠️ por contrastar campo por campo |
| Datos de la fuente | La respuesta trae `id`, `status` y `public_data` con marca, últimos 4 y quizá vencimiento | ⚠️ por confirmar qué campos trae `public_data`; sin vencimiento no hay aviso (decisión 4) |
| Cobro con la fuente | `POST /v1/transactions` con `payment_source_id`, `amount_in_cents`, `currency`, `reference`, `customer_email`, `payment_method.installments` y la firma de integridad | ⚠️ por confirmar si la firma de integridad es obligatoria en este flujo |
| `recurrent: true` (COF) | Marca el cobro como recurrente con tarjeta guardada | ⚠️ por confirmar si exige procesador RBM; si no aplica, la transacción sale sin COF y puede pedir 3DS |
| 3DS en fuentes de pago | Se activa con el equipo de fraude de Wompi | Pendiente de solicitarlo (checklist de HT-PAY-06). ⚠️ por confirmar qué devuelve un cobro desatendido que pide 3DS |
| Eventos de fuentes de pago | La renovación se confirma con `transaction.updated`; las fuentes de tarjeta se crean de forma síncrona | ⚠️ por confirmar si hay eventos propios de fuentes de tarjeta que el webhook deba aceptar |

Si algún punto contradice este ADR (por ejemplo, que no exista modo tokenización ni Web Checkout de
tokenización), HU-BILL-04 se detiene y se decide antes de escribir código.

## Alternativas

- **Formulario de tarjeta propio, o `POST /v1/tokens/cards` desde el SPA.** Descartada (2): el número
  pasaría por una página de SofiApp. Eso saca a SofiApp de SAQ-A y la obliga a cumplir más controles
  PCI.
- **Volver a pedir el pago con el Widget cada periodo («renovación asistida»).** Descartada: no es
  cobro automático, que es lo que pide la D10 del plan 01.
- **Mandar los tokens de Wompi sin mostrarlos.** Descartada (3): la aceptación de Habeas Data tiene
  que ser del usuario, no del comercio.
- **Subir `LEGAL_TERMS_VERSION` con la cláusula recurrente dentro de los términos.** Descartada (3),
  decisión de Johan: obligaría a todas las empresas a volver a aceptar los términos aunque no usen
  el cobro automático.
- **Encender el switch al guardar la tarjeta.** Descartada (5): cobrar sin una acción explícita del
  switch se parece demasiado a un cobro no consentido.
- **Borrado físico de la tarjeta.** Descartada (4): se perdería la evidencia de la autorización de
  los cobros hechos.
- **Activación propia para la renovación.** Descartada (6): un segundo camino de activación duplica
  las comprobaciones de D4 del plan 01 y puede divergir.
- **Idempotencia solo con el `jobId` de BullMQ.** Descartada (7): un job ya completado y limpiado, o
  un barrido solapado, podría volver a cobrar. La garantía tiene que estar en Mongo.
- **Varios reintentos con backoff, o apagar el switch tras el fallo.** Descartadas (8): más intentos
  sobre una tarjeta rechazada suben el riesgo antifraude, y apagar el switch obligaría a encenderlo
  otra vez después de cada pago manual.
- **Renovar al plan o periodo más cercano cuando falta precio.** Descartada (9): cobrar algo que el
  principal no eligió.

## Consecuencias

- (+) El número de la tarjeta nunca toca SofiApp: el alcance PCI no cambia.
- (+) La renovación entra por el mismo camino de confirmación y facturación que cualquier pago. No hay
  una segunda forma de activar.
- (+) Cada cobro automático tiene detrás una autorización versionada, con fecha e IP, y las
  aceptaciones de Wompi.
- (+) Dos workers o dos barridos no cobran dos veces el mismo ciclo.
- (−) SofiApp pasa a crear transacciones por API con la llave privada: los `POST` nacen sin reintento
  automático (política de HT-PAY-01), para no duplicar cobros.
- (−) Un cobro desatendido que Wompi derive a 3DS no se puede completar sin el titular. Hasta que
  Wompi active el 3DS para fuentes de pago (HT-PAY-06), es un riesgo de rechazo, no de doble cobro.
- (−) Un cliente con el cobro rechazado dos veces depende de entrar a Facturación: no hay correos.
- Datos: `docs/data-model.md` (`payment_methods`, `payments.origin`, `payments.renewalFor`,
  `payments.renewalAttempt`, `payments.paymentMethodId`, `subscriptions.renewalIssue`). Glosario: `docs/domain.md`. Wompi:
  `docs/integrations/wompi.md` §6 y §12. Variables nuevas (las valida HU-BILL-04 en `env.ts`):
  `LEGAL_RECURRING_URL`, `LEGAL_RECURRING_VERSION`, `RENEWAL_DAYS_BEFORE`,
  `RENEWAL_RETRY_AFTER_HOURS`.
- Lo que queda para HU-BILL-04, dentro de este marco:
  - el detalle de `expiraEn`, `intentadoPor` (sugerido: el `createdBy` de la tarjeta) y
    `aceptaciones` en el pago de renovación;
  - la copia del perfil fiscal vigente en `fiscalData`;
  - qué hace el barrido con una renovación que queda `PENDIENTE` por 3DS;
  - las filas de `docs/api-contract.md`.
