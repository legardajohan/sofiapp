# ADR 0025 — Pago primero: alta sin plan, tenant habilitado y bloqueo por falta de pago

**Estado:** aceptada · **Fecha:** 2026-12-01 · **Contexto:** plan
`docs/plans/05-alta-sin-plan-y-bloqueo-por-pago.md` (HU-SAAS-06, HU-BILL-10, HU-BILL-11) ·
**Enmienda:** D6 de `docs/plans/01-pasarela.md`, D6 y «Fuera» (paywall) de
`docs/plans/04-catalogo-planes-y-checkout-simple.md`, decisión 6 de ADR 0021 ·
**Complementa:** [ADR 0021](0021-modelo-de-cobro-wompi.md) y
[ADR 0024](0024-catalogo-por-niveles-cambio-de-plan-y-aceptaciones.md)

## Contexto

Hoy el superadmin crea la empresa, puede elegirle plan y periodo al crearla y la deja activa a mano
(HU-SAAS-05, D6 del plan 04). Una empresa sin plan queda en `prueba` y opera igual que una que pagó:
la app no se bloquea nunca. Existe `requireActiveTenant`, pero ninguna ruta lo monta, y solo compara
`tenant.estado === 'activo'`, sin mirar la suscripción.

Eso fue a propósito: el plan 01 (D6) dijo que vencer la suscripción **no** suspende al tenant, ADR
0021 (decisión 6) lo registró, y el plan 04 dejó el paywall en su «Fuera». Con la pasarela de Wompi
en marcha (HU-BILL-02/03/08), Johan decidió el 2026-12-01 que ninguna empresa opere sin una
suscripción vigente:

1. El superadmin da de alta la empresa y su usuario principal, **sin plan**.
2. El usuario principal entra y aterriza en Facturación; el resto de la app está deshabilitado.
3. Elige su plan y paga en Wompi.
4. El webhook activa la suscripción (HU-BILL-03, ya existe) y se habilita todo.

Hay que fijar, antes de las specs: qué es un tenant «habilitado», dónde se bloquea (API, worker y
UI), qué queda abierto para que se pueda pagar, el contrato del rechazo y qué pasa con lo que llega
mientras tanto.

## Decisión

1. **Alta sin plan.** `POST /api/admin/tenants` deja de aceptar `plan`: la empresa nace **sin
   suscripción** (`sin_plan`) y en `prueba`. «Activar o renovar» y «Cambiar plan» del superadmin se
   conservan en el detalle de la empresa como salida manual (transferencias, cortesías), pero no al
   crearla. Reemplaza la D6 del plan 04 («crear empresa = activar»). El usuario principal pasa a ser
   obligatorio en el alta (D2 del plan 05, HU-SAAS-06): sin él nadie podría pagar. (D1)

2. **Tenant habilitado** = tenant **no** `suspendido` **y** con suscripción vigente
   (`isSubscriptionCurrent` de `billing-plan-rules.ts`: `estado: 'activa'` y `vigenciaHasta > now`).
   Se evalúa en cada petición y en cada job, contra la base, nunca contra un dato del token. No hay
   periodo de gracia ni prueba gratuita: `sin_plan` y `vencida` bloquean, y también una `activa` cuya
   vigencia ya pasó aunque el barrido todavía no la haya marcado `vencida`. Un tenant `suspendido`
   con plan vigente también está bloqueado: suspender sigue siendo decisión del superadmin, y un
   pago nunca lo levanta (HU-BILL-03). Las empresas que hoy están en `prueba` sin plan quedan
   bloqueadas al desplegar, **sin script de migración**: pagan al entrar. (D3)

   Una sola función de dominio, `isTenantEnabled(tenantId, now)` en `features/billing/`, resuelve
   esta regla para el backend y el worker. Lee el tenant y la suscripción con el repositorio scoped.

3. **Bloqueo en la API: `requireCurrentSubscription`.** Middleware nuevo que se monta **justo
   después de `requireTenant`** en la cadena de toda ruta de tenant no exenta. Toma el `tenantId` del
   token (`req.user!.tenantId`), nunca del body, los params ni la query. Si el tenant no está
   habilitado responde **402** con el contrato de la decisión 4. Sustituye a `requireActiveTenant`,
   que se retira o se reescribe sobre esta regla (HU-BILL-10). (D4)

   **Lista cerrada de rutas exentas** (montajes de `apps/backend/src/app.ts` al 2026-12-01):

   | Montaje | Rutas | Por qué |
   |---|---|---|
   | `/api/health` | `GET /api/health` | Público, sin tenant. |
   | `/api/auth` (`auth.routes.ts`) | `POST /login`, `GET /me`, `POST /logout`, `PATCH /me/password` | Entrar, saber quién soy, salir y cambiar la propia contraseña no pueden depender del pago. |
   | `/api/billing` (`billing.routes.ts`) | `GET /plans`, `GET /subscription`, `GET` y `PUT /fiscal-profile`, `GET /terms`, `POST /attempts`, `GET /attempts/:reference`, `GET /payments` | Es el camino para pagar (D7 del plan 01 y decisión 7 de ADR 0021: facturación nunca se bloquea). `/fiscal-profile` es el endpoint de datos fiscales que usa el modal de compra (`apps/frontend/src/features/billing/api.ts`). |
   | `/api/billing` (`invoice.routes.ts`) | `GET /invoices/:invoiceId/files/:kind` | Descargar lo que ya se pagó. |

   Fuera del alcance del middleware, porque no son rutas con sesión de tenant (no llevan
   `requireTenant`): las de superadmin (`/api/admin/*`), los webhooks (`/api/webhooks/whatsapp`, que
   tiene que seguir guardando lo que entra, y `/api/webhooks/wompi`, que es lo que desbloquea) y
   `/api/media/*`, cuya credencial es un token HMAC de vida corta (`MEDIA_URL_TTL_S`) que solo emiten
   rutas que sí quedan bloqueadas, así que un tenant bloqueado no obtiene URLs nuevas.

   **Todo lo demás se bloquea**, incluido `/api/users` (sin plan vigente no se crean usuarios),
   `/api/tenants/me/ajustes`, `/api/notifications` y `/api/channels/whatsapp`. Agregar una exención
   exige enmendar este ADR. Un test de inventario sobre los routers montados (HU-BILL-10) falla si
   una ruta de tenant no exenta no lleva el middleware.

4. **Contrato del 402.** Sigue el formato único de errores (`docs/api-contract.md` §4): un
   `AppError` con `details`, como el `409 USER_HAS_DEPENDENCIES`.

   ```jsonc
   // 402 Payment Required
   { "code": "SUBSCRIPTION_REQUIRED", "message": "Tu empresa no tiene un plan activo." }
   ```

   - `code` es estable y es lo que lee el cliente; el `message` es texto para mostrar y puede
     cambiar.
   - El cuerpo no lleva el estado de la suscripción, el plan ni la vigencia: lo reciben también los
     usuarios no principales, que no tienen acceso a Facturación. Quien necesita el detalle lo lee de
     `GET /api/billing/subscription`.
   - Es el mismo cuerpo para `sin_plan`, `vencida` y `suspendido`.
   - El 402 se evalúa antes que `authorize`: un usuario sin el rol de una ruta bloqueada recibe 402,
     no 403. (D4)

5. **Bloqueo en el worker.** Para un tenant no habilitado, el worker **no llama al LLM ni envía
   nada a Meta en su nombre**, y lo que llega del cliente se sigue guardando:
   - `ai-reply`, `flow-runtime` (nodos `espera` y recordatorios de inactividad) y
     `campaign-broadcast` (lotes, arranque programado y barrido de arranque) comprueban
     `isTenantEnabled` al inicio y descartan el job: sin reintentos y con un log sin PII (`tenantId`,
     cola, motivo).
   - `inbound-message` y `media-ingest` siguen guardando el mensaje y su archivo, para que no se
     pierda nada. La rama de auto-respuesta de `inbound-message` (ejecutar el flujo activo, encolar
     `ai-reply` y cualquier acuse automático) **no** corre para un tenant no habilitado: hoy el flujo
     se ejecuta dentro del propio procesador de entrantes, así que guardar solo `flow-runtime` no
     basta.
   - **Campaña programada de un tenant bloqueado:** al llegar su hora se omite y queda marcada como
     no enviada con el motivo «no enviada: plan inactivo». Es definitivo: **no** se reintenta ni se
     reprograma al renovar. HU-BILL-10 fija el estado y el campo en que se guarda (dentro de los
     estados de `docs/domain.md`), y qué pasa con una campaña `en_curso` cuando el tenant se bloquea a
     mitad del envío. (D5)

6. **Bloqueo en la UI.** Un guard de ruta decide con el estado de habilitación del tenant, que lee
   de **`GET /api/auth/me`** (exento): la sesión lleva un booleano **`subscriptionRequired`**,
   calculado en cada llamada con `isTenantEnabled` (`true` = tenant no habilitado; siempre `false`
   para el superadmin, que no tiene tenant). Sirve igual para el principal y para el resto de
   usuarios, y no expone el plan ni el precio. Facturación sigue leyendo el detalle de
   `GET /api/billing/subscription`, que sigue siendo solo del principal.
   - **Usuario principal:** se le redirige a `/settings/billing?plans=open` (Facturación con el modal
     de compra abierto). La navegación se ve deshabilitada, con un tooltip «Activa tu plan para usar
     esta sección», y solo Facturación queda habilitada.
   - **Usuario no principal:** ve una pantalla «Tu empresa no tiene un plan activo, contacta a tu
     administrador», con cerrar sesión.
   - El `apiClient` trata un 402 `SUBSCRIPTION_REQUIRED` como señal para revalidar **las dos**
     consultas: la sesión (`/api/auth/me`) y, si el usuario es el principal, la suscripción
     (`/api/billing/subscription`). No cierra la sesión.
   - El `BillingNoticeBanner` (HU-BILL-09) se oculta mientras haya bloqueo, porque es redundante.
   - **Al pagar** (pago aprobado en `BillingReturnPage`), se revalidan la sesión y la suscripción y se navega sin
     recargar a mano: si el tenant **no** tiene un canal de WhatsApp conectado, a la configuración de
     WhatsApp (primer paso del onboarding); si lo tiene, al inicio.

   La UI es solo la presentación: el bloqueo real es el 402 de la decisión 3. (D6)

   El plan 05 (D6) nombraba `GET /api/billing/subscription` como fuente del guard, pero esa ruta
   exige `requirePrincipal` y un usuario no principal recibe 403. Johan decidió el 2026-12-01 leerlo
   de `/api/auth/me` como se describe arriba.

7. **Enmiendas.** (D7)
   - La **D6 del plan 01** y la **decisión 6 de ADR 0021** («al vencer sin pago … no se suspende el
     tenant») se precisan: vencer sigue sin cambiar `tenant.estado` a `suspendido`, pero el tenant
     deja de estar habilitado y queda bloqueado hasta pagar. `suspendido` sigue siendo una decisión
     del superadmin.
   - El **«Fuera» del plan 04** («Paywall o bloqueo de la app por falta de pago. `requireActiveTenant`
     sigue sin aplicarse») queda reemplazado por este ADR.
   - La **D6 del plan 04** («crear empresa = activar») queda reemplazada por la decisión 1.
   - La **decisión 7 de ADR 0021** se mantiene y se refuerza: facturación es la lista de exentas de
     la decisión 3.

### Relación con ADR 0021 y ADR 0024

No cambia nada del cobro: el precio lo fija el superadmin, solo un evento de checksum válido activa
(ADR 0021 §4), y el autoservicio de cambio de plan sigue las reglas de ADR 0024 §5 (sin plan o con el
plan vencido, el principal elige cualquier plan pagable). Este ADR solo decide qué puede hacer un
tenant **mientras** no tiene una suscripción vigente.

## Alternativas

- **Periodo de gracia o prueba gratuita.** Descartada (2): decisión de Johan; ninguna empresa opera
  sin haber pagado.
- **Script que active o regale tiempo a las empresas en `prueba` al desplegar.** Descartada (2):
  todas pagan al entrar. Se avisa a los clientes antes de desplegar.
- **Bloquear solo en la UI.** Descartada (3): se salta forzando la petición a la API.
- **Lista de rutas bloqueadas en vez de lista de exentas.** Descartada (3): una ruta nueva quedaría
  abierta por olvido. La lista cerrada más el test de inventario falla hacia el lado seguro.
- **Responder 403.** Descartada (4): 403 ya significa «tu rol no puede», y la UI no podría distinguir
  «falta pagar» de «no tienes permiso». 402 es el código que corresponde y el `code` lo hace estable.
- **Cuerpo del 402 con el estado de la suscripción.** Descartada (4): lo leen también usuarios que
  no tienen acceso a Facturación.
- **Reutilizar `requireActiveTenant` tal como está.** Descartada (3): compara solo `estado ===
  'activo'` y deja pasar a un tenant `activo` con el plan vencido.
- **Pausar también la ingesta de mensajes.** Descartada (5): se perderían mensajes de los clientes
  de la empresa, que no tienen la culpa del impago.
- **Reintentar la campaña programada al renovar.** Descartada (5): decisión de Johan; una campaña
  fuera de su hora puede ya no tener sentido.
- **Suspender el tenant (`estado: 'suspendido'`) al vencer.** Descartada (7): mezcla una decisión
  administrativa con una consecuencia automática del calendario, y un pago no levanta un
  `suspendido`.

## Consecuencias

- (+) Ninguna empresa usa IA, WhatsApp ni campañas sin haber pagado, y el bloqueo no se salta desde
  el cliente.
- (+) Un solo criterio (`isTenantEnabled`) para la API y el worker.
- (+) Facturación, auth y cambio de contraseña nunca se bloquean: siempre se puede pagar.
- (+) Pagar desbloquea en el acto, sin intervención del superadmin.
- (−) Cada petición de tenant hace una lectura más (tenant + suscripción). Si pesa, HU-BILL-10 puede
  añadir una caché corta, que nunca puede dejar pasar a un tenant bloqueado más allá de su TTL.
- (−) Las empresas en `prueba` sin plan quedan bloqueadas al desplegar. Aceptado por Johan.
- (−) Durante el bloqueo, los clientes de la empresa no reciben respuesta automática, aunque sus
  mensajes se guardan. Al pagar no se responde lo atrasado.
- (−) El tiempo real (Socket.IO) no pasa por el middleware: puede seguir emitiendo `message:new`
  del inbound, pero la UI bloqueada no muestra la bandeja.
- La UI bloqueada no debe disparar en bucle consultas que responden 402 (notificaciones, contadores
  del shell): HU-BILL-11 las desactiva mientras dure el bloqueo.
- `GET /api/auth/me` deja de ser solo una lectura del usuario: también consulta tenant y
  suscripción para calcular `subscriptionRequired`.
- Documentos: `docs/domain.md` (tenant habilitado y transiciones), `docs/api-contract.md` §3, §4
  (402) y §6 (`GET /api/auth/me`), `docs/product.md` §2 y §3 (flujo de alta). Las rutas exentas
  viven aquí.
