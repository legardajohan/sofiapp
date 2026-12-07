# 06 — Cobro automático, panel de ingresos y salida a producción de Wompi: hoja de ruta de SPECs

> Fuente: `docs/plans/01-pasarela.md` (filas 10 y 11, aún pendientes), los informes del orquestador de
> los planes 03, 04 y 05, y la conversación con Johan del 2026-12-04. Cierra la pasarela Wompi. Este
> documento ordena las SPECs por dependencia. Cada fila se abre con `/sdd-spec <ID>-<slug>` (o
> `-quick`), a mano o con `/orchestrator-run`. No redefine reglas: manda el `CLAUDE.md` raíz,
> `docs/multi-tenancy.md` y los ADR 0005, 0020, 0021, 0022, 0023, 0024 y 0025.

**Estado:** aprobado

## 1. Objetivo y límites

Terminar la pasarela Wompi. El usuario principal puede guardar una tarjeta y activar el cobro
automático, que renueva su plan antes de vencer por el mismo camino de confirmación de siempre (D4 del
plan 01). El superadmin tiene un panel de ingresos (MRR, cobros del mes, empresas vencidas o por
vencer). Y SofiApp sale a producción con un checklist verificado y un cobro real.

**Punto de partida:** la cadena parte de `feat/HU-BILL-11` (plan 05), que aún no está fusionada en
`develop`. Si la cadena 05 se fusiona antes, la primera rama de este plan se rebasa sobre `develop`.

**Se verifica cuando:**
- En sandbox, el principal guarda una tarjeta con el Widget (sin que el número pase por SofiApp). Ve la
  marca y los últimos 4 dígitos, y puede encender «Cobro automático». Sin tarjeta, el switch está
  deshabilitado y el backend responde 409.
- Con el switch encendido, 3 días antes de `vigenciaHasta` se crea un pago por el mismo plan y periodo,
  al precio actual. Al aprobarse, la vigencia se suma desde `vigenciaHasta` y se crea la factura por
  emitir, como cualquier pago.
- Si el cobro se rechaza, se reintenta una vez 24 h después y Facturación muestra el aviso. Sin cobro,
  la suscripción vence y se bloquea como hoy (plan 05).
- Si el plan ya no tiene precio para ese periodo, o está inactivo, no se cobra y Facturación lo avisa.
- Borrar la tarjeta apaga el switch.
- El superadmin ve el MRR (solo de pagos aprobados), los cobros del mes, las activaciones manuales
  aparte, y las empresas vencidas, sin plan y por vencer.
- Está hecho el checklist de producción, y un cobro real mínimo llega a `APROBADO`, activa la
  suscripción y queda reversado.

**Fuera:**
- Otros medios de pago como fuente (Nequi, PSE, Bancolombia): solo tarjetas Visa y Mastercard.
- Periodo de gracia, prueba gratuita y suspensión automática por impago (plan 05).
- Avisos por correo de renovación, fallo o vencimiento. Solo se avisa en la UI de Facturación.
- Bajar de plan por autoservicio, prorrateo y crédito por el tiempo no usado.
- Cambiar el plan o el periodo que se renueva desde el switch. Se renueva lo vigente; para cambiar, el
  principal paga a mano con el modal de compra.
- Notas crédito, anulaciones y reversos desde la UI. El reverso del smoke test se hace en el panel de
  Wompi.
- Fase de crecimiento de la factura (MATIAS/Factus) y automatizar el portal de la DIAN.
- Exportar el panel de ingresos (CSV/PDF), gráficas históricas y cohortes. Solo indicadores del
  momento y del mes.
- Migrar a inglés los campos legados (`estado`, `periodo`, `vigenciaHasta`, `renovacionAutomatica`,
  `aceptaciones`…), según la regla 8 del `CLAUDE.md`. Lo nuevo nace en inglés.
- Fusionar las cadenas anteriores, migrar el catálogo y cargar precios: son pasos manuales de Johan,
  que el checklist de HT-PAY-06 solo verifica.

## 2. Decisiones de base

Se heredan D1–D10 del plan 01, con las enmiendas de los ADR 0023, 0024 y 0025. Esta cadena añade:

| # | Decisión |
|---|---|
| D1 | **CA 19 de HU-BILL-08 confirmado en sandbox el 2026-12-01:** el Widget muestra y exige la aceptación de Wompi sin tokens del comercio. No hace falta el respaldo (HT-PAY-07 se descarta). El ADR-0026 lo anota en `docs/integrations/wompi.md` §6 y cierra la casilla en `tasks.md` de HU-BILL-08. |
| D2 | **Tarjeta tokenizada con el Widget de Wompi** (modo tokenización), así el número nunca toca SofiApp y se mantiene PCI SAQ-A (D-HT-PAY-05). El frontend solo recibe el token de un uso y se lo manda al backend. El backend crea la fuente de pago con `POST /v1/payment_sources` y la llave privada. |
| D3 | **Crear la fuente de pago exige los tokens de aceptación de Wompi** (`acceptance_token` y `accept_personal_auth`, de `GET /merchants/info`), según la ley de Habeas Data. El backend los obtiene con `obtenerTokensAceptacion()` y los guarda junto a la fuente. El principal acepta además, de forma explícita, la **autorización de cobro recurrente** de SofiApp, con su versión, fecha e IP. Esto precisa el ADR 0024, que solo cubría el pago por Widget. |
| D4 | **Se guarda solo lo mínimo:** colección nueva `payment_methods` (scoped, campos en inglés, una activa por tenant) con `providerPaymentSourceId`, `brand`, `last4`, `expMonth`/`expYear` si Wompi los da, `status` (`active`/`removed`), las aceptaciones y `createdBy`. Nunca se guarda el token de la tarjeta. Guardar una tarjeta nueva reemplaza la anterior. |
| D5 | **Switch** = `subscriptions.renovacionAutomatica` (campo legado ya reservado). Encenderlo sin una `payment_method` activa responde `AppError` 409. Borrar la tarjeta lo apaga en la misma transacción. Solo el usuario principal lo usa (D7 del plan 01). |
| D6 | **Renovación:** un barrido del worker (`upsertJobScheduler`, ADR 0020, cola `subscription-renewal`) busca las suscripciones `activa` con el switch encendido y `vigenciaHasta` a 3 días o menos (`RENEWAL_DAYS_BEFORE`, default 3). Por cada una crea un `payment` `PENDIENTE` con `origin: 'renewal'` y referencia nueva, por el **mismo plan y periodo**, al **precio actual** con snapshot (D3 del plan 01). Después crea la transacción en Wompi con `payment_source_id` y `recurrent: true`. La confirmación sigue el camino de siempre (webhook, conciliación → `aplicarTransaccionProveedor`), sin código propio de activación. |
| D7 | **Idempotencia de la renovación:** un solo pago de renovación por suscripción y por `vigenciaHasta` objetivo (índice único parcial o clave `renewalFor`). El `jobId` se deriva de la suscripción y del ciclo. Dos workers nunca cobran dos veces el mismo ciclo. |
| D8 | **Fallo:** si la transacción termina `RECHAZADO` o `ERROR`, se reintenta **una vez**, 24 h después, con una referencia nueva. Después del segundo fallo no hay más intentos en ese ciclo. Facturación muestra «No pudimos cobrar tu renovación» con el CTA de pagar a mano. El switch sigue encendido. Sin pago, aplica el vencimiento y el bloqueo del plan 05. |
| D9 | **Sin precio o plan inactivo:** no se crea ningún pago. Se guarda el motivo en la suscripción (`renewalIssue`, en inglés) y Facturación avisa para que el principal elija plan o periodo a mano. El switch sigue encendido. |
| D10 | **Panel de ingresos (superadmin):** solo lectura y cross-tenant, con el mismo patrón que las métricas globales de HU-SAAS-03 (lectura global solo de agregados, sin PII de los tenants). Muestra: **MRR** = suma, sobre las suscripciones `activa` con `origen: 'pago'`, del monto de su último pago aprobado dividido entre los meses de su periodo, con `decimal.js`; **cobros del mes** (aprobados, rechazados, monto aprobado); **activaciones manuales** como conteo aparte, sin sumar al MRR; empresas `vencida`, `sin_plan` y **por vencer** en 7 días (con y sin cobro automático); y facturas `pending_issue` con su antigüedad. |
| D11 | **Salida a producción:** `/sdd-spec-quick` de documentación y verificación, sin funcionalidad nueva. Si el checklist encuentra un defecto, se corrige en su propia spec o fix, no dentro de HT-PAY-06. |

## 3. Ruta de SPECs (orden de dependencia)

| Orden | ID | Tipo | Título | Depende de |
|---|---|---|---|---|
| 0 | **ADR-0026** | docs | Cobro automático con fuente de pago: tokenización por Widget, aceptaciones de Wompi y recurrente, renovación y fallo; cierre del CA 19 | feat/HU-BILL-11 |
| 1 | **HU-BILL-04** | `/sdd-spec` | Backend: tarjeta guardada (`payment_methods`), switch de cobro automático y barrido de renovación | ADR-0026 |
| 2 | **HU-BILL-12** | `/sdd-spec` | UI de Facturación: guardar tarjeta con el Widget, switch, avisos de renovación y de fallo | 1 |
| 3 | **HU-SAAS-07** | `/sdd-spec` | Panel de ingresos del superadmin: MRR, cobros del mes, manuales, vencidas y por vencer | 2 |
| 4 | **HT-PAY-06** | `/sdd-spec-quick` | Salida a producción: checklist, guía, pruebas en sandbox (incluida la renovación) y smoke test real | 3 |

Regla SDD: una spec a la vez y en este orden. Cada rama parte de la anterior y se fusiona a `develop`
en orden, con merge commit. Cada una se cierra con los comandos de calidad del `CLAUDE.md` en verde.

## 4. Alcance por SPEC

### ADR-0026 — Cobro automático con fuente de pago
- Registra D1–D9: tokenización por Widget (SAQ-A), tokens de aceptación de Wompi obligatorios para la
  fuente, autorización de cobro recurrente versionada, datos mínimos guardados, renovación 3 días
  antes, un reintento, sin cobro si no hay precio.
- Precisa el ADR 0024 (aceptaciones) y el D10 del plan 01.
- Actualiza `docs/integrations/wompi.md`: tokenización, `POST /v1/payment_sources`, transacción con
  `payment_source_id` y `recurrent: true`, eventos de fuentes de pago, 3DS para fuentes (activación
  con el equipo de fraude de Wompi) y el §6 con «Confirmado en sandbox el 2026-12-01».
- Marca el CA 19 en `docs/specs/HU-BILL-08-simple-billing-checkout/tasks.md`.
- Actualiza `docs/data-model.md` (`payment_methods`, `payments.origin`, `subscriptions.renewalIssue`)
  y `docs/domain.md` (glosario: medio de pago, cobro automático, renovación).

### HU-BILL-04 — Backend del cobro automático
- `IPaymentProvider` gana `createPaymentSource(token, customerEmail, acceptance)` y
  `chargePaymentSource({ paymentSourceId, reference, amountInCents, currency, recurrent })`, en
  `wompi` y `stub`. Los `POST` nacen **sin reintento** (D de HT-PAY-01).
- Modelo `payment_methods` (D4) por el repositorio scoped. `payments` gana `origin`
  (`checkout|renewal`) y la clave de ciclo de D7.
- Endpoints (solo principal, sin `requireCurrentSubscription`, como el resto de billing):
  - `POST /api/billing/payment-method`: token + aceptación recurrente.
  - `GET /api/billing/payment-method`: marca, últimos 4 y estado.
  - `DELETE /api/billing/payment-method`: apaga el switch.
  - `PATCH /api/billing/subscription/auto-renew`: `{ enabled }`, 409 sin tarjeta.
- Barrido `subscription-renewal` en el worker (D6–D9), con variables `RENEWAL_DAYS_BEFORE` y
  `RENEWAL_RETRY_AFTER_HOURS` validadas en `env.ts`.
- `GET /api/billing/subscription` expone el estado de la renovación (próximo cobro, último fallo,
  `renewalIssue`).
- El webhook deja de marcar como «no soportado» los eventos de fuentes de pago que use la renovación.
- Rate limit del `POST` de la tarjeta con el store Redis de HT-PAY-05.
- Tests: aislamiento (la tarjeta de A nunca se cobra para B), 409 sin tarjeta, borrar apaga el
  switch, un solo cobro por ciclo con dos workers, reintento único, sin precio no cobra, el monto
  sale del plan y no del cliente, y aprobado suma desde `vigenciaHasta` y crea la factura.

### HU-BILL-12 — UI de Facturación para el cobro automático
- Skills de diseño + shadcn/ui, light y dark (regla 7).
- En `/settings/billing`: tarjeta guardada (marca y últimos 4) con «Cambiar» y «Eliminar» (con
  confirmación); «Agregar tarjeta» abre el Widget en modo tokenización tras aceptar la autorización
  de cobro recurrente; switch «Cobro automático» deshabilitado sin tarjeta, con tooltip.
- Muestra el próximo cobro (fecha y monto al precio actual) y los avisos de D8 y D9 con el CTA de
  pagar a mano.
- El historial de pagos distingue las renovaciones (`origin`).
- Tests: switch deshabilitado sin tarjeta, flujo de eliminar, avisos de fallo y de falta de precio.

### HU-SAAS-07 — Panel de ingresos del superadmin
- Endpoint `GET /api/saas/revenue` (solo superadmin) con los indicadores de D10, todos los montos
  como string (ADR 0005) y calculados con `decimal.js`.
- Agregaciones globales de solo lectura, documentadas en `docs/multi-tenancy.md` como las de
  HU-SAAS-03: nada de PII y ninguna escritura.
- Pantalla en el área del superadmin: tiles de MRR, cobros del mes y manuales, y listas de vencidas,
  sin plan y por vencer (con un indicador de cobro automático), con enlace al detalle de la empresa.
- Tests: el MRR excluye manuales y pagos no aprobados, el prorrateo por periodo (trimestral ÷ 3,
  anual ÷ 12), un rol distinto de superadmin recibe 403, y el endpoint no expone datos fiscales.

### HT-PAY-06 — Salida a producción
- Checklist operativo en `docs/integrations/wompi.md`:
  - llaves de producción con prefijos válidos;
  - URL de eventos registrada en Wompi;
  - CSP desplegada y rate limits activos;
  - `TRUST_PROXY_HOPS` correcto;
  - 3DS para fuentes de pago solicitado a Wompi;
  - cuenta bancaria y comercio aprobados.
- Variables nuevas en `docs/00-deploy.md`, incluidas las de renovación.
- Pruebas en sandbox con los datos de prueba de Wompi: aprobado, rechazado, PSE pendiente que se
  concilia, evento duplicado, y renovación aprobada y rechazada con reintento.
- Verifica los pasos previos de Johan, sin ejecutarlos:
  - cadenas fusionadas en `develop`/`main`;
  - `migrate:plan-catalog` ejecutado y precios cargados;
  - aviso a las empresas en `prueba` sin plan;
  - datos fiscales del emisor confirmados por el contador.
- Smoke test en producción: un cobro real mínimo, aprobado, que activa y crea la factura, y su reverso
  desde el panel de Wompi.

## 5. Controles y trazabilidad

| Riesgo | Control | SPEC |
|---|---|---|
| Datos de tarjeta en SofiApp | Widget en modo tokenización; solo se guarda `payment_source_id`, marca y últimos 4 | ADR-0026, HU-BILL-04, HU-BILL-12 |
| Cobro sin consentimiento | Aceptación recurrente versionada con fecha e IP + tokens de Wompi guardados | HU-BILL-04 |
| Doble cobro de un ciclo | Clave única por ciclo + `jobId` + transición condicional | HU-BILL-04 |
| Cobrar la tarjeta de otro tenant | Repositorio scoped; tests de aislamiento | HU-BILL-04 |
| Monto equivocado en la renovación | Precio del plan actual con snapshot; sin precio no cobra | HU-BILL-04 |
| Activación por un cobro falso | Mismo camino de D4 del plan 01 (checksum, monto, re-consulta) | HU-BILL-04 |
| Fuga de datos de tenants en el panel | Solo agregados, sin PII, solo superadmin | HU-SAAS-07 |
| Salir con llaves o configuración equivocadas | Checklist verificado + smoke test real con reverso | HT-PAY-06 |

## 6. Preguntas abiertas (resolver en la spec que corresponde)

1. **ADR-0026:** el texto y la versión de la autorización de cobro recurrente de SofiApp (los entrega
   negocio o legal). Sugerido: una versión nueva de los términos que la incluya, con su variable
   `LEGAL_RECURRING_VERSION`.
2. **HU-BILL-04:** confirmar en la documentación vigente de Wompi el modo de tokenización del Widget y
   si `recurrent: true` exige procesador RBM (si no, la transacción sale sin COF y puede pedir 3DS).
   Si el Widget no tokeniza, el respaldo es el Web Checkout de Wompi: nunca un formulario propio.
3. **HU-BILL-04:** si la tarjeta vence antes del próximo cobro, ¿se avisa en Facturación con
   anticipación? Sugerido: sí, si Wompi devuelve la fecha de vencimiento.
4. **HT-PAY-06:** el monto del smoke test real y quién hace el reverso en el panel de Wompi.
