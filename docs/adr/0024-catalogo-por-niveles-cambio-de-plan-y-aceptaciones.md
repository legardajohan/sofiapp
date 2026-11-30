# ADR 0024 — Catálogo por niveles, cambio de plan y aceptaciones reducidas

**Estado:** aceptada · **Fecha:** 2026-11-30 · **Contexto:** plan `docs/plans/04-catalogo-planes-y-checkout-simple.md`
(HU-SAAS-04, HU-SAAS-05, HU-BILL-08) · **Enmienda:** aceptaciones de ADR 0021 (HT-PAY-04 / HU-BILL-02) ·
**Precisa:** ADR 0023

## Contexto

El catálogo de planes (Básico, Estándar, Pro) no tiene orden: nada dice qué plan es "superior" a
otro, y el brillo que hoy destaca algunas cards depende del periodo (anual, semestral), no del plan.
Se pasa a un catálogo de tres niveles, **Starter · Pro · Enterprise**, con un plan recomendado y un
descuento visible por periodo. Eso exige fijar cuatro cosas antes de las specs:

1. Cómo se ordenan los planes y cómo se marca el recomendado, sin depender del nombre (el «Pro»
   actual pasa a llamarse «Pro (anterior)» porque `nombre` es único).
2. Dónde se calcula el descuento, que ADR 0023 no contempla: allí el superadmin fija un precio libre
   por periodo.
3. Cómo pasa el superadmin una empresa a otro plan sin regalarle ni quitarle tiempo, y qué puede
   hacer el admin con un plan vigente.
4. Qué aceptaciones pide el pago. Hoy son cuatro casillas: dos de SofiApp y dos de Wompi, con los
   `acceptance_token` de `GET /merchants/info` validados en `POST /api/billing/attempts`
   (HU-BILL-02). SofiApp cobra con el **Widget / Web Checkout** de Wompi, no crea transacciones por
   API, y según la documentación de Wompi el comercio no envía `acceptance_token` en esos flujos:
   el pagador acepta las condiciones de Wompi dentro del propio checkout.

## Decisión

1. **Nivel del plan: `Plan.tier`** (entero ≥ 1). Starter 1, Pro 2, Enterprise 3. El script del
   catálogo (HU-SAAS-04) da a los planes actuales Básico 1, Estándar 2 y Pro (anterior) 3. Es
   obligatorio en los planes que se creen desde ahora. El catálogo se ordena por `tier`. Dos planes
   pueden compartir nivel (p. ej. Pro (anterior) y Enterprise). (D2)
2. **Plan destacado: `Plan.featured`** (booleano, por defecto `false`). **Solo uno** puede estar
   destacado: marcar uno desmarca los demás en la misma transacción, y un índice único parcial sobre
   `{ featured: true }` es la red de seguridad. El borde brillante depende de `featured`, **nunca**
   del nombre ni del periodo. (D2)
3. **El ahorro por periodo lo calcula el backend**, una sola vez, en el catálogo: `savingsPct` por
   periodo, derivado y no persistido. (D3)
   - Fórmula: `savingsPct = (1 − precioPeriodo / (precioMensual × meses)) × 100`, con `decimal.js`
     (ADR 0005), sin floats.
   - Se redondea **hacia abajo** al entero, para no prometer más ahorro del real.
   - Es `null` en el periodo mensual, cuando el plan no tiene precio mensual y cuando el resultado es
     ≤ 0. Con `null` la UI no muestra descuento.
   - Lo devuelven igual el catálogo del admin (`listPayablePlans`) y el del superadmin. Ninguna
     pantalla lo recalcula.
4. **«Cambiar plan» del superadmin es una acción distinta de «Activar o renovar».** Cambia `planId`
   y `planVersion` de la suscripción y la fotografía contratada del tenant (`writePlanAssignment`), y
   **conserva** `periodo`, `vigenciaDesde`, `vigenciaHasta`, `estado` y `origen`. No crea pago ni
   factura. Deja auditoría en la suscripción: `planChangedBy` (el superadmin) y `planChangedAt`. Si
   la empresa no tiene suscripción (está `sin_plan`, sin documento), responde **409** y pide
   «Activar». Es el único camino para pasar las empresas al catálogo nuevo, una por una. (D7)
5. **Autoservicio del admin con plan vigente** (suscripción `activa` y `vigenciaHasta > now`): puede
   renovar el mismo plan o pasar a uno de nivel mayor. El backend (`createAttempt`) rechaza un plan
   de `tier` **menor** que el del plan vigente con `AppError` 409 «Para bajar de plan, contáctanos»;
   la UI lo deshabilita, pero la regla vive en el backend. La vigencia sigue la regla de D3 del
   plan 03: el plan nuevo aplica desde el pago y el tiempo comprado se suma desde `vigenciaHasta`.
   Sin plan, o con el plan vencido, el admin elige cualquier plan pagable. No hay prorrateo ni
   crédito. (D8)
6. **Dos aceptaciones, ambas de SofiApp:** Términos y Condiciones, y Privacidad y Tratamiento de
   Datos (Habeas Data), con sus versiones vigentes (`LEGAL_TERMS_VERSION`, `LEGAL_POLICY_VERSION`).
   La aceptación de los términos y de la autorización de datos de **Wompi la recoge su Widget / Web
   Checkout**. En consecuencia (D9):
   - `POST /api/billing/attempts` deja de pedir y validar los tokens de Wompi; versiones viejas de
     SofiApp siguen respondiendo 409.
   - `GET /api/billing/terms` deja de consultar `GET /merchants/info`.
   - En `payment.aceptaciones`, `tokenAceptacionWompi` y `tokenDatosPersonalesWompi` pasan a ser
     **opcionales**: los pagos nuevos no los llevan y los anteriores siguen siendo válidos. No hay
     migración.
   - `IPaymentProvider.obtenerTokensAceptacion()` se conserva en el contrato (respaldo de la
     alternativa de abajo y sonda de conectividad del panel de HU-BILL-01).

### Precisión sobre ADR 0023

El precio de cada periodo lo sigue fijando el superadmin, libre y opcional (ADR 0023 §2). El
descuento **no** es una regla de precios ni se persiste: es una lectura informativa de esos precios
frente al mensual (decisión 3). Un plan sin precio mensual se sigue pudiendo pagar; solo no muestra
descuento. La regla de vigencia de ADR 0023 §6 no cambia.

### Enmienda a ADR 0021

ADR 0021 no fija las aceptaciones, pero el modelo de HT-PAY-04 y el contrato de HU-BILL-02 las
derivaron de él con cuatro elementos (dos versiones de SofiApp y dos tokens de Wompi). Desde este ADR
son dos versiones de SofiApp, y los tokens de Wompi son opcionales y de solo lectura histórica.

## Alternativas

- **Destacar por nombre o por periodo.** Descartada (2): se rompe al renombrar «Pro» y hoy pinta
  planes por ser anuales, no por ser recomendados.
- **Varios destacados.** Descartada (2): la card «Recomendado» pierde sentido si hay dos.
- **Descuento guardado por el superadmin, o calculado en el frontend.** Descartadas (3): un número
  guardado puede contradecir los precios, y calcularlo en cada pantalla da dos resultados distintos.
- **Redondeo al entero más cercano.** Descartada (3): un 9,6 % mostrado como 10 % promete más de lo
  que se ahorra.
- **Cambiar de plan con «Activar o renovar».** Descartada (4): suma un periodo y le regala tiempo a
  la empresa que se pasa al catálogo nuevo.
- **Bajar de plan por autoservicio, con prorrateo o crédito.** Descartada (5): fuera del alcance del
  plan 04; se pide a SofiApp.
- **Respaldo de la decisión 6: línea legal + tokens vigentes, sin casilla.** Si las pruebas en
  sandbox (HU-BILL-08 / HT-PAY-06) mostraran que el Widget **no** recoge la aceptación de Wompi, se
  aplica esta variante: el resumen del pago muestra una línea legal («Al pagar aceptas los términos
  de Wompi», con los `permalink`), el backend vuelve a obtener los tokens vigentes de
  `/merchants/info` y los guarda en `payment.aceptaciones`, y las casillas siguen siendo **dos**. Es
  compatible con el modelo de este ADR (los tokens ya son opcionales) y no reabre la UI de cuatro
  casillas.
- **Mantener las cuatro casillas.** Descartada (6): pide al pagador aceptar dos veces lo de Wompi y
  envía tokens que el checkout no usa.

## Consecuencias

- (+) Un solo criterio de orden (`tier`) y de destacado (`featured`), independiente de los nombres:
  renombrar o retirar planes no rompe la UI.
- (+) Un solo cálculo del descuento, con precisión decimal y probado con vectores.
- (+) Pasar una empresa al catálogo nuevo no altera lo que ya pagó.
- (+) El pago pide dos casillas en lugar de cuatro y deja de depender de `/merchants/info` en cada
  intento.
- (−) Bajar de plan exige intervención humana (contacto + «Cambiar plan» del superadmin).
- (−) Un plan que comparte `tier` con el vigente no es "inferior": el admin puede pasar a él. Solo el
  `tier` menor se rechaza.
- (−) La aceptación de Wompi queda fuera del registro propio de SofiApp (vive en Wompi) mientras no se
  aplique la variante de respaldo. ⚠️ Por confirmar en sandbox.
- Datos: `docs/data-model.md` (`plans.tier`, `plans.featured`, `subscriptions.planChangedBy/At`,
  `payments.aceptaciones`). Glosario: `docs/domain.md`. Wompi: `docs/integrations/wompi.md` §6.
