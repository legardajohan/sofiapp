# 04 — Catálogo de planes por niveles y checkout simple: hoja de ruta de SPECs

> Fuente: conversación con Johan del 2026-11-30, sobre lo fusionado en `develop` (HU-BILL-01/02/03/07,
> HT-PAY-03). Este documento ordena las SPECs por dependencia. Cada fila se abre con
> `/sdd-spec <ID>-<slug>` (o `-quick`), a mano o con `/orchestrator-run`. No redefine reglas: manda el
> `CLAUDE.md` raíz, `docs/multi-tenancy.md` y los ADR 0005, 0021, 0022 y 0023.

**Estado:** aprobado

## 1. Objetivo y límites

Un solo catálogo coherente de tres planes (**Starter · Pro · Enterprise**) que se muestra igual en todas
partes: cada card lleva el precio junto al nombre, su propio selector de periodo (mensual → anual) que
actualiza el precio y el descuento, e íconos en las capacidades. El plan destacado (Pro) lleva el borde
brillante animado de `E:\dev\design\glowing-gradient-border`. El superadmin elige **plan + periodo** igual
al crear y al activar una empresa, y puede cambiar el plan sin tocar la vigencia. En
`Configuración → Facturación`, el admin ve su plan y su vigencia. Los planes, los datos de facturación y
las aceptaciones aparecen solo en un modal, cuando quiere pagar, renovar o mejorar.

**Se verifica cuando:**
- Las cards de planes se ven iguales en la página de planes del superadmin, al crear y activar una
  empresa, y en el modal de compra del admin.
- Cambiar el periodo de una card cambia su precio y su descuento.
- La card del plan destacado brilla en las tres pantallas y en la tarjeta del plan del inquilino.
- Crear una empresa con plan exige un periodo y deja una suscripción `activa` con vigencia.
- «Cambiar plan» no mueve `vigenciaHasta`.
- El pago pide solo dos aceptaciones.
- Un inquilino con plan vigente solo puede renovar su plan o pasar a uno superior.

**Fuera:**
- Eliminar los planes actuales (Básico, Estándar, Pro). Lo hace Johan a mano después de pasar las
  empresas.
- Pasar las empresas en lote: se hace una por una con «Cambiar plan». No hay script de mapeo.
- Fijar los límites y los precios reales de Starter, Pro y Enterprise: son datos que el superadmin
  carga en la UI.
- Bajar de plan por autoservicio (se pide a SofiApp), prorrateo y crédito por el tiempo no usado.
- Paywall o bloqueo de la app por falta de pago. `requireActiveTenant` sigue sin aplicarse.
- Página pública o landing de precios.
- Renovación automática y tarjeta guardada (HU-BILL-04) y salida a producción (HT-PAY-06).
- Migrar a inglés los campos legados (`precios`, `periodo`, `vigenciaHasta`, `aceptaciones`…): regla 8
  del `CLAUDE.md`, se leen en el borde.

## 2. Decisiones de base

| # | Decisión |
|---|---|
| D1 | Catálogo nuevo: **Starter, Pro, Enterprise**, todos con precio fijo por periodo y pago en Wompi, como los demás. Un script crea los tres (idempotente, `--dry-run`) **inactivos y sin precios**, y renombra el «Pro» actual a «Pro (anterior)» porque `nombre` es único. El superadmin carga límites y precios y los activa. Los planes actuales siguen vivos. |
| D2 | `Plan` gana dos campos nuevos en inglés: **`tier`** (entero ≥ 1; Starter 1, Pro 2, Enterprise 3; el script les da a los actuales Básico 1, Estándar 2 y Pro (anterior) 3) y **`featured`** (booleano). Solo un plan puede ser destacado: marcar uno desmarca el resto en la misma transacción. El brillo depende de `featured`, nunca del nombre. |
| D3 | El precio de cada periodo lo sigue fijando el superadmin (ADR 0023). El **descuento** es solo informativo: el ahorro frente a pagar el mensual los mismos meses. Lo calcula **el backend** en el catálogo (`savingsPct` por periodo), así no hay dos cálculos. Si el plan no tiene precio mensual, no se muestra descuento. |
| D4 | Hay **un solo componente `PlanCard`**. Lleva el nombre con el precio al lado, un `Select` de periodo propio de esa card (solo los periodos que tienen precio), el equivalente mensual, el texto «Ahorras N %» y las capacidades con íconos de `lucide-react`. Lo usan el superadmin (página de planes, crear empresa, activar plan) y el admin (modal de compra y tarjeta de su plan). |
| D5 | El **efecto destacado** copia el CSS de referencia tal cual: `conic-gradient(from var(--angle), #ff4545, #00ff99, #006aff, #ff0095, #ff4545)`, `@property --angle`, giro de 3 s, `inset: -4px`, y la capa `::before` con `blur(1.5rem)` y `opacity: .8`. La cara de la card usa los tokens `bg-card`, para verse bien en light y en dark. Con `prefers-reduced-motion` el degradado queda quieto. Reemplaza el brillo que hoy marca los planes anuales y semestrales en `PlanCards.tsx`. |
| D6 | **Crear empresa = activar:** si el superadmin elige un plan, el periodo es obligatorio y se crea la suscripción `activa`, con `origen: 'manual'`, reutilizando `activateSubscriptionManually` en la misma transacción. Sin plan, la empresa queda en `prueba`, como hoy. |
| D7 | **«Cambiar plan»** del superadmin es una acción separada de «Activar o renovar»: cambia `planId`, `planVersion` y la fotografía contratada (`writePlanAssignment`), y conserva `periodo`, `vigenciaDesde` y `vigenciaHasta`. Queda auditado con quién y cuándo. Si la empresa no tiene suscripción, responde 409 y le pide «Activar». |
| D8 | **Autoservicio del admin con plan vigente:** puede renovar el mismo plan o pasar a uno de `tier` mayor. El backend rechaza un `tier` menor con un `AppError` 409 («Para bajar de plan, contáctanos»). Se mantiene la regla de vigencia de D3 del plan 03: el plan nuevo aplica desde el pago y el tiempo comprado se suma desde `vigenciaHasta`. Sin plan o con el plan vencido, puede elegir cualquier plan. |
| D9 | **Dos aceptaciones, ambas de SofiApp:** 1) Términos y Condiciones; 2) Privacidad y Tratamiento de Datos (Habeas Data). La aceptación de Wompi la recoge su Widget. `createAttempt` deja de exigir los tokens de Wompi, y en `payment.aceptaciones` esos campos pasan a ser opcionales para no romper los pagos anteriores. Antes de quitar los tokens hay que confirmarlo en la documentación de Wompi (ver pregunta abierta). |
| D10 | **`/settings/billing` sin formularios a la vista.** Con plan, muestra la tarjeta del plan contratado (con el brillo si es `featured`), el periodo, la vigencia, los días que faltan, el estado, un resumen de los datos de facturación y el historial de pagos. Sin plan, muestra un estado vacío con un CTA. Elegir el plan, los datos fiscales y las aceptaciones viven en un **modal por pasos** (shadcn `Dialog`). |
| D11 | **Puertas de entrada:** el usuario principal ve un aviso discreto en el app shell (sin bloquear nada) cuando está en `prueba`, `sin_plan` o `vencida`, o cuando le quedan 7 días o menos. El botón «Ver planes» abre el modal de compra. |

## 3. Ruta de SPECs (orden de dependencia)

| Orden | ID | Tipo | Título | Depende de |
|---|---|---|---|---|
| 0 | **ADR-0024** | docs | Catálogo por niveles (`tier`/`featured`), cambio de plan y aceptaciones reducidas | develop |
| 1 | **HU-SAAS-04** | `/sdd-spec` | Catálogo por niveles: `tier`, `featured`, ahorro por periodo y script del catálogo nuevo | ADR-0024 |
| 2 | **DSN-05** | `/sdd-spec` | `PlanCard` compartida con periodo por card y borde destacado; página de planes del superadmin | 1 |
| 3 | **HU-SAAS-05** | `/sdd-spec` | Superadmin: crear y activar empresa con plan + periodo, y «Cambiar plan» sin tocar la vigencia | 2 |
| 4 | **HU-BILL-08** | `/sdd-spec` | Facturación simple: plan contratado a la vista y modal de compra con dos aceptaciones y regla de mejora | 3 |
| 5 | **HU-BILL-09** | `/sdd-spec-quick` | Aviso en el app shell y «Ver planes» para el usuario principal | 4 |

Regla SDD: una spec a la vez y en este orden. Cada rama parte de la anterior y se fusiona a `develop`
en orden. Se cierra cada una con los comandos de calidad del `CLAUDE.md` en verde.

## 4. Alcance por SPEC

### ADR-0024 — Catálogo por niveles, cambio de plan y aceptaciones
- Registra D2, D3 (dónde se calcula el ahorro), D7, D8 y D9. Enmienda ADR 0021 en las aceptaciones
  (tokens de Wompi) y precisa ADR 0023.
- Actualiza `docs/data-model.md` (`Plan.tier`, `Plan.featured`, `payment.aceptaciones` con tokens
  opcionales) y `docs/domain.md` (glosario: nivel del plan, plan destacado, cambiar plan, renovar y
  mejorar).
- Actualiza `docs/integrations/wompi.md`: la aceptación de Wompi se recoge en su Widget.

### HU-SAAS-04 — Catálogo por niveles (backend)
- `plan.model.ts`: agrega `tier` (Number, mínimo 1, obligatorio en los planes nuevos) y `featured`
  (Boolean, por defecto `false`). Validación Zod en `createPlanSchema` y `updatePlanSchema`.
- Un solo destacado: `setFeatured` desmarca los demás en una transacción. Hay índice único parcial
  sobre `featured: true` como red de seguridad.
- `listPayablePlans` (`billing-catalog.service.ts`): ordena por `tier` y devuelve `tier`, `featured` y,
  por periodo, `savingsPct`, calculado con `decimal.js` sobre el precio mensual (ADR 0005). El catálogo
  del superadmin devuelve lo mismo.
- Script `migrate:plan-catalog` (idempotente, con `--dry-run`): renombra «Pro» → «Pro (anterior)»,
  asigna `tier` a los actuales, crea Starter, Pro y Enterprise inactivos y sin precios, y marca
  `featured` el Pro nuevo. Actualiza `seed-plans.ts` para que no vuelva a crear un «Pro» que choque.
- `plan.constants.ts` se mantiene vacío, o se retira si nada lo importa.
- Tests:
  - `savingsPct` con vectores conocidos, sin floats; sin precio mensual no hay ahorro.
  - Marcar un plan como destacado desmarca el anterior.
  - El script es idempotente, y `--dry-run` no escribe.
  - El catálogo sale ordenado por `tier`.
  - Planes es un catálogo global sin `tenantId`; el test confirma que ningún endpoint de tenant puede
    editarlo.

### DSN-05 — `PlanCard` compartida y borde destacado (frontend)
- Regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`
  antes de escribir. Usar shadcn (`Card`, `Select`, `Badge`, `RadioGroup` o un radio accesible). Light
  y dark.
- `src/components/billing/PlanCard.tsx`:
  - Contenido: el nombre y el precio del periodo elegido en la misma línea, un `Select` de periodo
    propio, «equivale a X al mes», «Ahorras N % frente al mensual» y la lista de capacidades con
    íconos: usuarios, administradores, mensajes al mes, leads, campañas y perfiles.
  - Modos: `display` (solo lectura) y `selectable` (con `role="radio"`, teclado y foco visibles).
  - Cambiar el periodo de una card no cambia la selección de las otras.
- `src/components/billing/FeaturedGlow.tsx` + CSS global (`@property` exige una hoja global) con el
  efecto de D5, `motion-reduce` y la etiqueta «Recomendado».
- Página de planes del superadmin: `PlanCards.tsx` pasa a `PlanCard` en modo `display`.
  `PlanForm.tsx` gana los campos `tier` y `featured` (un `Switch`).
- Se retira el brillo por periodo anual o semestral. `PlanOptionCard` y `PeriodToggle` quedan
  reemplazados en las specs 3 y 4.
- Tests: cambiar el periodo actualiza el precio y el ahorro; un periodo sin precio no aparece en el
  `Select`; `featured` pinta el brillo; la card cumple lo de accesibilidad (rol, nombre y estado).

### HU-SAAS-05 — Coherencia del superadmin: crear, activar y cambiar plan
- **Backend:**
  - `createTenantSchema` acepta `plan?: { planId, period }`. Si viene `planId`, `period` es obligatorio.
  - `createTenant` llama a `activateSubscriptionManually` en la misma transacción (D6), sin escribir
    `planId` suelto.
  - `PATCH /api/tenants/:id/plan` (activar o renovar) no cambia.
  - Nuevo `PATCH /api/tenants/:id/plan/change` `{ planId }` (D7): escribe el plan en la suscripción y
    en el tenant, y guarda la auditoría `planChangedBy` y `planChangedAt`. Si no hay suscripción,
    responde 409.
  - El controller queda delgado y la validación es Zod.
- **Frontend:**
  - Nuevo `PlanPeriodPicker`: una grilla de `PlanCard` en modo `selectable`. El periodo de la card
    elegida es el que se envía.
  - Lo usan `TenantForm` al crear (se reemplaza el `<select>` nativo; «Sin plan» queda como opción
    explícita) y `AssignPlanForm` («Activar o renovar», que muestra la vigencia resultante).
  - Nueva acción «Cambiar plan»: un diálogo que muestra la vigencia actual, que no cambia, y pide
    confirmación.
- Tests:
  - Crear con plan y sin periodo responde 400.
  - Crear con plan + periodo deja una suscripción `activa` con su vigencia.
  - Crear sin plan deja la empresa en `prueba` y sin suscripción activa.
  - «Cambiar plan» conserva `vigenciaHasta` y `periodo`, y responde 409 sin suscripción.
  - Aislamiento: cambiar el plan de A no toca a B.

### HU-BILL-08 — Facturación simple con modal de compra
- **Backend:**
  - `createAttemptSchema` pide solo `{ sofiTermsVersion, dataPolicyVersion }` en `acceptances` (D9).
  - `validateAcceptances` valida solo las versiones de SofiApp.
  - `GET /api/billing/terms` deja de consultar `merchants/info`.
  - `payment.aceptaciones`: los tokens de Wompi pasan a ser opcionales.
  - Regla de mejora (D8) en `createAttempt`: si la suscripción está activa y el `tier` pedido es menor
    al actual, responde 409.
  - `GET /api/billing/subscription` agrega `tier`, `featured`, los días restantes y los datos de la
    card del plan contratado.
- **Frontend `/settings/billing`** (D10):
  - **Con plan:** una card del plan contratado con `PlanCard` en modo `display` y brillo si es
    `featured`. Muestra estado, periodo, vigencia y días restantes, los botones «Renovar» y «Mejorar
    plan», el resumen de los datos de facturación con «Editar» (abre el modal en ese paso), el
    historial de pagos y las facturas (HU-BILL-07).
  - **Sin plan o con el plan vencido:** un estado vacío claro con el CTA «Ver planes».
  - Se mantiene la nota de suspensión (D5 del plan 03).
- **Modal de compra** (`Dialog`, en tres pasos con progreso visible):
  1. Elegir el plan: `PlanPeriodPicker`. Los planes de nivel inferior se ven deshabilitados, con
     «Contáctanos para bajar de plan».
  2. Datos de facturación:
     - Si ya están completos, se muestra un resumen con «Editar»; si no, el formulario simplificado.
     - El DV del NIT se calcula solo y se muestra, sin pedirlo (ya existe `nit-check-digit.ts`).
     - Las responsabilidades fiscales quedan en «Opciones avanzadas», con `R-99-PN` por defecto.
  3. Resumen (base, IVA y total) con las **dos** casillas y el botón «Pagar», que abre el Widget de
     Wompi. Volver de Wompi sigue llevando a `BillingReturnPage`.
- Regla 7 con las tres skills de diseño, shadcn, light y dark.
- Tests:
  - Con plan no hay ningún formulario a la vista.
  - Pagar no se habilita sin las dos aceptaciones.
  - Un nivel inferior aparece deshabilitado en la UI y el backend responde 409 aunque se fuerce la
    petición.
  - Un intento sin tokens de Wompi es válido; con versiones viejas, 409 y se reinician las casillas.
  - Un perfil completo salta directo al resumen.
  - Aislamiento: el tenant A no ve la suscripción ni los pagos de B.

### HU-BILL-09 — Aviso y «Ver planes» en el app shell
- Un banner discreto (o un aviso en la barra superior) solo para el usuario principal, en estos casos:
  - el tenant está en `prueba`, en `sin_plan` o en `vencida`;
  - le quedan 7 días o menos de vigencia.
- Reutiliza `GET /api/billing/subscription`, sin endpoint nuevo.
- Se puede descartar por sesión.
- El botón navega a `/settings/billing?plans=open`, que abre el modal de HU-BILL-08.
- Los no principales no ven nada, y la consulta ni siquiera se dispara.
- Tests: aparece en cada caso y no aparece con un plan vigente de más de 7 días ni para un usuario no
  principal; el enlace abre el modal.

## 5. Controles y trazabilidad

| Riesgo | Control | SPEC |
|---|---|---|
| El brillo queda amarrado a un nombre y se rompe al renombrar | Campo `featured` con un solo destacado (transacción + índice parcial) | HU-SAAS-04 |
| Un descuento calculado distinto en cada pantalla | `savingsPct` calculado una sola vez en el backend con `decimal.js` | HU-SAAS-04 |
| Pasar una empresa al plan nuevo le regala un periodo | «Cambiar plan» separado de «Activar», con un test que verifica `vigenciaHasta` | HU-SAAS-05 |
| Una empresa creada con plan pero sin vigencia (la incoherencia de hoy) | Crear exige el periodo y reutiliza `activateSubscriptionManually` | HU-SAAS-05 |
| Bajar de plan por autoservicio forzando la petición | Regla de `tier` en el backend (409), no solo en la UI | HU-BILL-08 |
| Quitar los tokens de Wompi deja el cobro sin la aceptación exigida | Confirmar en la documentación de Wompi que el Widget la recoge, antes de cambiar el contrato | ADR-0024, HU-BILL-08 |
| Pagos anteriores inválidos por el cambio de esquema | Tokens opcionales en `payment.aceptaciones`, sin migración destructiva | HU-BILL-08 |
| Fuga entre tenants en el cambio de plan o en la suscripción | Repositorio scoped + tests de aislamiento | HU-SAAS-05, HU-BILL-08 |

## 6. Preguntas abiertas (resolver en la spec que corresponde)

1. **ADR-0024:** confirmar en la documentación oficial de Wompi que el Widget y el Web Checkout
   recogen por sí solos la aceptación de sus términos y de su política de datos, sin enviar
   `acceptance_token`. Si no fuera así, se conservan los tokens **sin casillas**: una línea legal
   («Al pagar aceptas los términos de Wompi») y el envío de los tokens vigentes. Las casillas seguirían
   siendo dos.
2. **HU-SAAS-04:** los límites y los precios reales de Starter, Pro y Enterprise. No bloquea: el script
   los crea inactivos y el superadmin los carga en la UI.

Resueltas con Johan (2026-11-30):
- ~~Nombres de los planes.~~ Starter, Pro y Enterprise; el «Pro» actual pasa a «Pro (anterior)» (D1).
- ~~Cómo se marca el plan destacado.~~ Con el campo `featured`, no por el nombre (D2).
- ~~Enterprise.~~ Precio fijo, pagable como los demás (D1).
- ~~Aceptaciones.~~ Dos, ambas de SofiApp; la de Wompi va en su Widget (D9).
- ~~Cambio de plan del admin.~~ Renovar o subir; bajar se hace por contacto (D8).
- ~~Paso de las empresas.~~ Con «Cambiar plan», que no toca la vigencia (D7).
- ~~Entradas a los planes.~~ Aviso + «Ver planes» para el usuario principal (D11).
- ~~Selector de periodo.~~ Uno por card, que actualiza el precio y el descuento (D4).
