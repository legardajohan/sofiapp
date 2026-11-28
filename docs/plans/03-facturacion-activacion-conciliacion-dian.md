# 03 — Facturación: activación, conciliación y factura DIAN: hoja de ruta de SPECs

> Fuente: `docs/plans/01-pasarela.md` (2026-11-19, enmendado por ADR 0023) y conversación con Johan del
> 2026-11-28. Continúa la cadena de pagos desde `develop` (HT-PAY-04/01/05/02 y HU-BILL-01/02 ya
> fusionados). Este documento ordena las SPECs por dependencia. Cada fila se abre con
> `/sdd-spec <ID>-<slug>` (o `-quick`), a mano o con `/orchestrator-run`. No redefine reglas: manda el
> `CLAUDE.md` raíz, `docs/multi-tenancy.md` y los ADR 0005, 0020, 0021, 0022 y 0023.

**Estado:** aprobado

## 1. Objetivo y límites

Cerrar el ciclo del cobro: un pago `APROBADO` (por webhook, polling del retorno o conciliación) activa
la suscripción del tenant con su vigencia; el superadmin puede activar a mano con el mismo modelo; un
barrido reconcilia los pagos pendientes, expira los abandonados y marca `vencida` la suscripción sin
pago; y cada pago aprobado deja una factura por emitir que el superadmin emite en el portal gratuito de
la DIAN y el admin del tenant descarga.

**Se verifica cuando:** en sandbox, un pago aprobado deja la suscripción `activa` con `vigenciaHasta`
correcta (y no suma dos veces si el evento se repite); un `PENDIENTE` sin evento se reconcilia solo; una
suscripción con `vigenciaHasta` pasada queda `vencida`; y el admin descarga el PDF de la factura que
subió el superadmin.

**Fuera:**
- HU-BILL-04 (tarjeta suscrita y cobro automático) y HT-PAY-06 (salida a producción): van en una
  cadena posterior.
- La fase de crecimiento de la factura (MATIAS/Factus, job `invoice-issue`): aquí solo se deja la
  interfaz `IInvoiceProvider` con la implementación `manual`.
- Automatizar el portal de la DIAN (scraping o RPA) y guardar credenciales de la DIAN.
- Notas crédito, anulaciones y reversos desde la UI.
- Prorrateo, cambio de plan a mitad de vigencia, gracia o suspensión automática por impago (D6).
- Avisos por correo o notificaciones de vencimiento, y panel de ingresos (MRR, mora).
- Migrar a inglés los campos legados de `subscriptions`/`payments` (`estado`, `vigenciaHasta`,
  `periodo`…): regla 8 del `CLAUDE.md`, se usan en el borde.

## 2. Decisiones de base

Se heredan D1–D10 de `docs/plans/01-pasarela.md`. Esta cadena añade:

| # | Decisión |
|---|---|
| D1 | La activación vive en **una sola función de dominio** llamada desde `aplicarTransaccionProveedor` cuando la transición a `APROBADO` se aplica (el hueco de `payment.aplicacion.ts`). Webhook, polling y conciliación la heredan sin código propio. |
| D2 | Idempotencia por pago: la suscripción guarda `ultimoPagoId` y la escritura es condicional (`ultimoPagoId ≠ paymentId`). Aplicar dos veces el mismo pago no suma dos periodos. |
| D3 | Vigencia (D5 del documento base): si la suscripción está `activa` y `vigenciaHasta > now`, el nuevo periodo se suma desde `vigenciaHasta`; si no, desde ahora. Meses de calendario, en UTC. |
| D4 | **Activación manual = plan + periodo, ambos obligatorios.** El superadmin elige los dos en `PATCH /api/tenants/:id/plan` (sin periodo, 400); puede elegir cualquiera de los cuatro periodos aunque el plan no tenga precio para él, porque no es un cobro. Se calcula la vigencia con la misma regla D3 y se escribe la misma `subscription` con `origen: 'manual'`, quién la activó y cuándo. `Tenant.planId` y `fotografiaFinancieraContratada` se siguen escribiendo por el flujo de HU-SAAS-02. |
| D5 | **Un pago aprobado no levanta una suspensión.** `tenant.estado` pasa de `prueba` a `activo`, pero un tenant `suspendido` (siempre lo suspende el superadmin a mano) **sigue suspendido**: la suscripción sí queda `activa` con su vigencia (el dinero entró), y la pantalla de billing y la de retorno le muestran al admin la nota «Tu pago fue recibido. Ponte en contacto con SofiApp para la activación de tu cuenta». Reactivar es decisión del superadmin, y la vigencia pagada **sigue corriendo** mientras el tenant está suspendido (aprobado por Johan el 2026-11-28). Así un pago no salta una suspensión por fraude u otra razón. |
| D6 | Conciliación con `upsertJobScheduler` (patrón ADR 0020) en el worker, cola `payments-reconcile`. Valores por env con defaults: barrido cada **5 min**, consulta a Wompi de los `PENDIENTE` con más de **15 min**, expiración del checkout **30 min** (la que ya usa HU-BILL-02). |
| D7 | Marcar `vencida` lo hace solo el barrido, con escritura condicional (`estado: 'activa'`, `vigenciaHasta < now`). No suspende al tenant (D6 del documento base). |
| D8 | Factura: colección nueva `invoices` (scoped, campos en inglés por la regla 8), un documento por pago aprobado (índice único `paymentId`), estados `pending_issue → issued`. Emisor: **SofiApp** por ahora. Datos del emisor y régimen de IVA **por configuración** (env), asumiendo IVA 19% incluido mientras el contador no diga otra cosa. |
| D9 | PDF y XML de la factura en DO Spaces **privados** (ADR 0008); el admin del tenant los baja con una URL firmada de vida corta. Solo el usuario principal ve la factura (D7 del documento base). |

## 3. Ruta de SPECs (orden de dependencia)

| Orden | ID | Tipo | Título | Depende de |
|---|---|---|---|---|
| 1 | **HU-BILL-03** | `/sdd-spec` | Activación automática y vigencia; activación manual con plan + periodo | develop (HT-PAY-02, HU-BILL-02) |
| 2 | **HT-PAY-03** | `/sdd-spec` | Conciliación periódica, expiración de checkouts abandonados y marca `vencida` | 1 |
| 3 | **HU-BILL-07** | `/sdd-spec` | Factura DIAN manual: por emitir → emitida, subida de PDF/XML y descarga del admin | 1 |

Regla SDD: una spec a la vez y en este orden. Cada rama parte de la anterior y se fusiona a `develop`
en orden. Se cierra cada una con los comandos de calidad del `CLAUDE.md` en verde.

## 4. Alcance por SPEC

### HU-BILL-03 — Activación automática y vigencia
- Dominio: `activateSubscriptionFromPayment(tenantId, paymentId)` y
  `activateSubscriptionManually(tenantId, planId, period, actorId)`, ambas sobre una función pura
  `computeValidity(current, period, now)` (D3). Escrituras por `*Scoped`, condicionales (D2).
- Enganche en `aplicarTransaccionProveedor` solo cuando la transición a `APROBADO` se **aplica**.
- Efectos: `subscriptions` → `activa`, `planId`, `planVersion`, `periodo`, `vigenciaDesde`,
  `vigenciaHasta`, `origen`, `ultimoPagoId`; `tenant.estado` de `prueba` a `activo`, nunca desde
  `suspendido` (D5);
  `Tenant.planId` + `fotografiaFinancieraContratada` reutilizando `assignPlanToTenant` de HU-SAAS-02.
- Concurrencia: webhook y polling pueden llegar a la vez; solo uno activa (patrón ADR 0020 §6).
- `PATCH /api/tenants/:id/plan` (superadmin) gana `period` en el cuerpo (Zod); la respuesta trae la
  suscripción resultante. Campo de auditoría en la suscripción: `activatedBy` + `activatedAt`.
- Frontend: el modal de asignación de plan del superadmin pide el periodo como campo obligatorio (los cuatro periodos, D4) y muestra la vigencia resultante;
  la pantalla `/settings/billing` del admin pasa a mostrar plan, periodo y vigencia reales, y la nota
  de contacto de D5 si el tenant está suspendido (también en la pantalla de retorno).
  Regla 7 (skills de diseño, shadcn/ui, light y dark).
- Tests: misma referencia aplicada dos veces → un solo periodo; pago antes de vencer → se suma desde
  `vigenciaHasta`; pago sobre `vencida` → desde hoy; tenant `prueba` → `activo`; tenant `suspendido`
  → sigue `suspendido` con la suscripción `activa` y la respuesta marca la nota de contacto; manual
  sin periodo → 400; manual con un periodo sin precio → válido, con `origen: 'manual'`; aislamiento (aprobar el pago de A nunca toca la suscripción de B); fin de mes
  (31 ene + 1 mes).

### HT-PAY-03 — Conciliación
- Job repetible `payments-reconcile` en `worker.ts` con `upsertJobScheduler`, valores de D6 por
  `config/env.ts` (Zod): `PAYMENTS_RECONCILE_EVERY_MINUTES`,
  `PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES`.
- Tres pasos en cada barrido, por lotes y sin cargar todo en memoria:
  1. `PENDIENTE` con más de X min → `buscarPorReferencia` / `consultarTransaccion` en Wompi →
     `aplicarTransaccionProveedor(..., 'conciliacion')` (activa vía HU-BILL-03, sin camino nuevo).
  2. `PENDIENTE` con `expiraEn` vencido y sin transacción en Wompi → `EXPIRADO` (transición
     condicional).
  3. `subscriptions` `activa` con `vigenciaHasta < now` → `vencida` (D7).
- Barrido cross-tenant **justificado**: la consulta global solo lista `{ tenantId, _id }`; cada
  escritura vuelve por el repositorio scoped con ese `tenantId` (como ADR 0020). Documentarlo en la
  spec y en `docs/multi-tenancy.md` si es una excepción nueva.
- Fallos de Wompi: un pago que falla no corta el lote; se reintenta en el siguiente barrido.
- Tests: pendiente reconciliado a `APROBADO` activa la suscripción; pendiente sin transacción y
  vencido → `EXPIRADO`; pendiente con transacción `PENDIENTE` en Wompi (PSE) no se expira; carrera
  barrido vs webhook (uno gana); `vencida` solo si la vigencia pasó; aislamiento.

### HU-BILL-07 — Factura DIAN (fase manual)
- `IInvoiceProvider` (`integrations/invoicing/`) con implementación `manual`; la interfaz deja el
  hueco para MATIAS/Factus (fuera).
- Modelo `invoices` (scoped): `paymentId` (único), `status` (`pending_issue|issued`), snapshot del
  adquiriente (de `payment.datosFiscales`), concepto, `baseAmount`, `vatAmount`, `totalAmount`
  (strings, ADR 0005, con `decimal.js`), `number`, `cufe`, `pdfKey`, `xmlKey`, `issuedAt`,
  `issuedBy`.
- Creación: al activar por pago (HU-BILL-03) se crea la factura `pending_issue`, idempotente por el
  índice único. La activación manual **no** genera factura.
- Superadmin: listado de facturas `pending_issue` con antigüedad (SLA), detalle con los datos listos
  para copiar al portal DIAN, y formulario para registrar número + CUFE y subir PDF y XML
  (multer + Spaces privado, excepción de la cadena ya documentada en `apps/backend/CLAUDE.md`).
  Pasa a `issued`; una factura emitida no se edita.
- Admin del tenant (usuario principal): en `/settings/billing`, historial de pagos con su factura y
  botón de descarga por URL firmada (D9).
- Frontend de ambas pantallas con la regla 7.
- Tests: desglose base/IVA sin floats (vectores conocidos); un pago aprobado dos veces → una sola
  factura; aislamiento (A no descarga la factura de B, ni por id adivinado); validación de tipos de
  archivo (PDF/XML) y tamaño; un usuario no principal recibe 403.

## 5. Controles y trazabilidad

| Riesgo | Control | SPEC |
|---|---|---|
| Doble periodo por evento repetido o carrera webhook/polling/barrido | `ultimoPagoId` + escritura condicional + una sola función de activación | HU-BILL-03, HT-PAY-03 |
| Pago aprobado sin evento (PSE lento, webhook perdido) | Barrido de pendientes con re-consulta a Wompi | HT-PAY-03 |
| Checkout viejo reutilizado | `expiraEn` + transición a `EXPIRADO` | HT-PAY-03 |
| Fuga entre tenants en el barrido | Consulta global solo de ids; escrituras por repositorio scoped; test de aislamiento | HT-PAY-03 |
| Un pago salta una suspensión por fraude u otra razón (D5) | El pago nunca cambia `suspendido`; nota de contacto al admin; reactivar es manual del superadmin | HU-BILL-03 |
| Descarga de factura ajena | Lectura scoped + URL firmada de vida corta + solo usuario principal | HU-BILL-07 |
| Factura duplicada | Índice único `paymentId` | HU-BILL-07 |
| Error de redondeo en IVA | `decimal.js` y strings (ADR 0005) | HU-BILL-07 |

## 6. Preguntas abiertas (resolver en la spec que corresponde)

1. **HU-BILL-07:** que el contador confirme el régimen de IVA y los datos fiscales exactos del emisor.
   Mientras tanto el emisor es SofiApp con IVA 19% incluido, por configuración (D8); no bloquea la
   spec.

Resueltas con Johan (2026-11-28):
- ~~**HU-BILL-03:** periodo en la activación manual.~~ Obligatorio, cualquiera de los cuatro (D4).
- ~~**HU-BILL-03:** pago de un tenant suspendido.~~ No lo reactiva; nota de contacto (D5).
- ~~**HU-BILL-07:** a nombre de quién se factura.~~ SofiApp, por ahora (D8).
- ~~**HU-BILL-07:** límites de archivos.~~ PDF/XML de 5 MB como máximo; URL firmada de 5 minutos.
