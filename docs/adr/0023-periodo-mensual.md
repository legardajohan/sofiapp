# ADR 0023 — Periodo de cobro mensual

**Estado:** aceptada · **Fecha:** 2026-11-26 · **Contexto:** HU-BILL-01 · **Enmienda:** D5 de ADR 0021

## Contexto

ADR 0021 (D5) fijó tres periodos de cobro: trimestral, semestral y anual, y descartó el mensual. La
oferta comercial publicada en la landing, en cambio, vende el plan Básico **mensual**, el Estándar
trimestral y el Pro anual. Además hay empresas con un plan mensual asignado a mano. El 2026-11-26 el
usuario decidió reincorporar el periodo mensual.

## Decisión

1. **Cuatro periodos de cobro:** `mensual` (1 mes), `trimestral` (3), `semestral` (6) y `anual` (12).
   La constante compartida `PERIODOS_COBRO` de `@sofiapp/shared` es la única fuente; `payment.periodo`
   y `subscription.periodo` la usan, así que aceptan `mensual` sin tocar los modelos.
2. **`Plan.precios`** `{ mensual?, trimestral?, semestral?, anual? }`: Decimal128 en COP con IVA
   incluido (ADR 0005); viajan como string en HTTP. Todos son **opcionales**: la landing vende cada
   plan en un periodo distinto, y exigir los cuatro obligaría a inventar precios.
3. **Un plan es pagable** si está activo y tiene al menos un precio. Solo se cobran los periodos que
   tienen precio. Un plan sin precios no se puede pagar, pero se puede seguir asignando a mano.
4. **Se retira `Plan.periodicidad`.** El periodo lo elige el admin al pagar (HU-BILL-02).
5. **`Plan.precio` (USD) se conserva** como precio de referencia del costeo (HU-SAAS-02): lo usan la
   fotografía financiera de la asignación manual y el margen de la UI. Retirarlo los rompería.
6. La regla de la vigencia no cambia: si paga antes de vencer, la nueva vigencia se suma desde
   `vigenciaHasta`, no desde hoy.

## Consecuencias

- **Migración:** `migrate:precios-plan` copia `fotografiaFinanciera.precioFinalCop` a
  `precios[periodicidad ?? 'mensual']` y elimina `periodicidad`. Es idempotente y tiene `--dry-run`.
  Los planes sin fotografía quedan sin precios y el superadmin debe fijarlos a mano antes de habilitar
  el pago.
- Los tenants con plan mensual asignado a mano **no se tocan**: conservan su
  `fotografiaFinancieraContratada`. Su próximo pago ya puede ser mensual; cómo se refleja en
  `subscriptions` lo resuelve HU-BILL-03.
- Cambiar un precio **no versiona** el plan: la no-retroactividad la dan el snapshot del precio de
  cada `payment` (HT-PAY-04) y la fotografía contratada del tenant (CA-24).
- [ADR 0024](0024-catalogo-por-niveles-cambio-de-plan-y-aceptaciones.md) precisa este ADR: el
  descuento por periodo (`savingsPct`) es informativo, lo deriva el backend frente al precio mensual
  y no cambia la libertad del superadmin para fijar cada precio.
- Pendiente de negocio: la landing dice que los precios "no incluyen impuestos aplicables", mientras
  que D3 fija que el precio en COP **incluye** el IVA. Hay que alinear el texto antes de cobrar en
  producción (HT-PAY-06).
