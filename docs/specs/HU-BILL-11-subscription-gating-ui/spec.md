# HU-BILL-11 — Bloqueo por falta de pago en la UI: guard, redirección a Facturación y pantalla para no principales (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Fila 4 del plan `docs/plans/05-alta-sin-plan-y-bloqueo-por-pago.md` (D6 y §4
> «HU-BILL-11»). Aplica la decisión 6 del [ADR 0025](../../adr/0025-pago-primero-y-bloqueo-por-falta-de-pago.md),
> que **manda** sobre el plan donde lo precisa: el guard lee `subscriptionRequired` de
> `GET /api/auth/me`, **no** de `GET /api/billing/subscription` (que es solo del principal y da 403 al
> resto). La rama `feat/HU-BILL-11` parte de `feat/HU-BILL-10` (ramas apiladas).

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Componentes, hooks, tipos, claves de query, props, archivos,
> comentarios y nombres de tests en inglés (`RequireCurrentSubscription`, `SubscriptionRequiredScreen`,
> `useSession`, `subscriptionRequired`…). Los textos de la UI, en español. Los campos legados de la
> sesión (`esPrincipal`, `rolEmpresa`) y de la suscripción (`estado`) se leen tal cual, solo en el borde.

## Objetivo

HU-BILL-10 cierra el bloqueo en el servidor: toda ruta de tenant no exenta responde **402
`SUBSCRIPTION_REQUIRED`** y `GET /api/auth/me` dice `subscriptionRequired`. Hoy la SPA no sabe nada
de eso: un tenant bloqueado ve la app entera y cada pantalla falla con errores sueltos.

Esta spec hace que la UI **presente** el bloqueo (el bloqueo real sigue siendo el 402):

1. El **usuario principal** de una empresa sin plan, o con el plan vencido, entra directo a
   `/settings/billing?plans=open` (Facturación con el modal de compra abierto). La navegación se ve
   deshabilitada, con un tooltip «Activa tu plan para usar esta sección», y solo Facturación funciona.
2. Un **usuario no principal** ve una pantalla «Tu empresa no tiene un plan activo» que le pide
   contactar a su administrador, con un botón para cerrar sesión.
3. Un **402** en cualquier petición revalida la sesión (y, si es el principal, la suscripción). No
   cierra la sesión.
4. **Al pagar** (pago aprobado en `BillingReturnPage`) se revalidan la sesión y la suscripción y se
   navega sin recargar: a la configuración de WhatsApp si el tenant no tiene canal conectado, o al
   inicio si ya lo tiene.
5. El `BillingNoticeBanner` (HU-BILL-09) se oculta mientras haya bloqueo.

## Decisiones de esta spec (dentro del marco del plan y del ADR 0025)

1. **La sesión pasa a TanStack Query.** `GET /api/auth/me` se expone con `useSession()` (clave
   `AUTH_KEYS.me = ['auth', 'me']`), habilitada solo para `rol: 'admin'`. Es estado de servidor, así
   que va en TanStack Query y no en Zustand (`apps/frontend/CLAUDE.md`, «Principios»). `AuthBootstrap`
   siembra la caché con la respuesta que ya pide al arrancar, así que recargar no hace una petición de
   más. `POST /api/auth/login` no trae `subscriptionRequired` (HU-BILL-10, decisión 7): tras el login la
   query pide `/auth/me` una vez. El `useAuthStore` no cambia y sigue siendo la fuente de identidad
   (`rol`, `esPrincipal`, `rolEmpresa`).
2. **Un solo punto de decisión en `AppLayout`.** Una función pura, `resolveSubscriptionGate`, decide
   entre cuatro estados: `loading`, `open`, `locked-principal` y `locked-member`. `AppLayout` monta:
   - con `loading`: el `Loading` de siempre, para que no se vea un parpadeo de la app desbloqueada;
   - con `locked-member`: `SubscriptionRequiredScreen`, a pantalla completa y sin sidebar;
   - con `open` o `locked-principal`: el app shell, con `locked` según el caso.
   El superadmin siempre es `open` y no consulta `/auth/me` de más.
3. **Shell bloqueado = shell reducido.** Con `locked`, el app shell **no monta** lo que consulta
   rutas que responden 402: el socket de sesión (`useNotificationsRealtime`, `useOrganizadorRealtime`),
   el latido de actividad (`useActivityHeartbeat`), la campana de notificaciones, `RecordatoriosStack`,
   `GestionPendienteDialogs` y `BillingNoticeBanner`. Así la UI bloqueada no dispara en bucle consultas
   que responden 402 (ADR 0025, consecuencias). El footer conserva `NavUser` (cambiar contraseña y
   cerrar sesión, que están exentas). El `Toaster` sigue montado en el mismo nodo para que el aviso
   de pago aprobado sobreviva al desbloqueo.
4. **`RequireCurrentSubscription` = guard del `<Outlet/>` en el shell bloqueado.** Si la ruta no es
   de Facturación (`isBillingRoute`: `/settings/billing` y sus subrutas, incluida `/return`), redirige
   con `replace` a `/settings/billing?plans=open`. En Facturación deja pasar, así que cerrar el modal
   no provoca otra redirección (el parámetro ya se consumió, HU-BILL-08). Escribir otra URL a mano
   vuelve a llevar a Facturación con el modal abierto.
5. **Ítem bloqueado en la navegación.** `NavItem` gana `allowedWithoutSubscription?: boolean`; solo
   Facturación lo lleva. Con el shell bloqueado, el resto de ítems se pintan con `aria-disabled`, sin
   enlace ni subítems, con el `Tooltip` de shadcn «Activa tu plan para usar esta sección». El tooltip
   se ve con el sidebar expandido y colapsado, con el ratón y con el teclado. No se usa el atributo
   `disabled` ni el `tooltip` de `SidebarMenuButton`, porque el primero quita los eventos de puntero
   (no habría tooltip al pasar el ratón) y el segundo solo se muestra con el sidebar colapsado. El
   ítem se envuelve en un disparador enfocable.
6. **El 402 se detecta en un solo lugar.** El `apiClient` reconoce el 402 por `status === 402` **y**
   `code === SUBSCRIPTION_REQUIRED_CODE` (importado de `@sofiapp/shared`, sin repetir el literal) y
   avisa a un manejador registrado. El `apiClient` no conoce las claves de query de las features: el
   manejador lo registra `AppLayout` con `useSubscriptionRequiredSignal()`. Ese manejador invalida
   `AUTH_KEYS.me` y, si el usuario es el principal, `BILLING_KEYS.subscription`. No llama a `logout()`.
   Varias 402 a la vez no multiplican peticiones, porque TanStack deduplica la misma clave.
7. **El 402 no se reintenta.** El `QueryClient` sale de `main.tsx` a `src/lib/query-client.ts`, con un
   `retry` que no repite un 402 `SUBSCRIPTION_REQUIRED` y conserva el reintento único para el resto.
8. **Fallo de `/auth/me` sin datos = shell abierto.** Si la query de la sesión falla (no un 401, que ya
   cierra la sesión) y no hay datos previos, el gate queda `open`. La UI es solo la presentación (ADR
   0025 §6): la primera petición bloqueada responde 402 y revalida. Con datos previos se usan esos datos.
9. **Tras pagar.** Con el pago `APROBADO` y **sin** `pendingReactivation`, `BillingReturnPage`:
   1. invalida `BILLING_KEYS.subscription`;
   2. vuelve a pedir `/auth/me` (`fetchQuery`, sin caché);
   3. si sigue `subscriptionRequired` (no debería: la consulta del intento ya aplica el pago), se queda
      en la página con sus botones de hoy;
   4. si no, consulta el canal (`GET /api/channels/whatsapp/status`) y navega con `replace`:
      - sin canal (404) o con el canal sin activar (`activo: false`) → `/settings/channels/whatsapp`;
      - con el canal activo → al inicio;
      - si la consulta del canal falla por otra causa → al inicio;
   5. muestra el toast «Tu plan ya está activo».
   Con `pendingReactivation` (empresa suspendida que pagó), **no** navega: el aviso de contacto con
   SofiApp sigue siendo lo que la persona tiene que ver, y el tenant sigue bloqueado.
10. **«Inicio» = `/inbox`.** Hoy `/` no tiene página: cae en la ruta `*` («Página no encontrada»).
    La bandeja omnicanal es el primer ítem de la navegación y la ven todos los roles de empresa. Se
    define una constante `HOME_PATH = '/inbox'` para el destino tras pagar. Cambiar el destino del login
    queda fuera.
11. **Pantalla del no principal.** `SubscriptionRequiredScreen` es una `Card` de shadcn centrada, con:
    - el título «Tu empresa no tiene un plan activo»;
    - el texto «Contacta a tu administrador para que active el plan.»;
    - la línea «Sesión iniciada como {nombre}»;
    - un `Button` principal «Cerrar sesión»;
    - un `Button` secundario «Comprobar de nuevo», que vuelve a pedir `/auth/me`. Si el principal ya
      pagó, la pantalla desaparece sin volver a entrar.
    No muestra plan, precio ni vigencia: el no principal no tiene acceso a esos datos (ADR 0025 §4).
    Al volver a la pestaña también se revalida (`refetchOnWindowFocus` de la query).
12. **Cerrar sesión en un solo lugar.** La lógica de `handleLogout` de `NavUser` (`POST /auth/logout`
    best-effort y luego `useAuthStore.logout()`) pasa a un hook `useLogout()`, que usan `NavUser` y la
    pantalla. No cambia lo que hace.
13. **El banner se oculta con bloqueo.** El shell bloqueado no monta `BillingNoticeBanner`. Además, el
    propio banner devuelve `null` si la sesión dice `subscriptionRequired`, para que no aparezca en el
    instante del cambio de estado.

## Alcance

**Incluye (solo frontend):**

- `features/auth`:
  - `ISessionProfile` (`ISessionUser` + `subscriptionRequired`);
  - `fetchMe` tipado con `ISessionProfile`;
  - `useSession()` y `AUTH_KEYS`;
  - `useLogout()`;
  - la siembra de la caché en `AuthBootstrap`.
- `features/billing`:
  - `resolveSubscriptionGate` (pura) y `useSubscriptionGate()`;
  - `SubscriptionRequiredScreen`;
  - `useSubscriptionRequiredSignal()`;
  - el desbloqueo tras pagar en `BillingReturnPage`;
  - ocultar `BillingNoticeBanner` con bloqueo.
- `components/RequireCurrentSubscription.tsx`: el guard del `<Outlet/>` en el shell bloqueado.
- `components/layout`:
  - `AppLayout` con el gate y el shell reducido;
  - `AppSidebar` con `locked`;
  - `SidebarUserBar` sin campana con `locked`;
  - `nav-config.ts` con `allowedWithoutSubscription`.
- `api/apiClient.ts`: detección del 402 y registro del manejador. `api/subscription-required.ts` con
  `isSubscriptionRequiredError`.
- `lib/query-client.ts`: el `QueryClient` sale de `main.tsx`, con el `retry` sin 402.
- `features/channels/hooks/useChannelStatus.ts`: exporta su `queryFn` para reutilizarla tras pagar.
- Docs: `apps/frontend/CLAUDE.md` (App Shell, puerta HTTP y el aviso de facturación).

**Fuera (y a dónde va):**

- Cualquier cambio de backend: el 402, `subscriptionRequired` y las rutas exentas son de
  **HU-BILL-10** y no se tocan.
- Cambiar el destino del login (`/`, que hoy cae en «Página no encontrada») o crear un dashboard.
- Avisar del bloqueo por correo o por notificación persistente (fuera del plan 05).
- Un tratamiento propio para el tenant `suspendido` con el plan vigente. Recibe el mismo bloqueo que
  `sin_plan` y `vencida` (ADR 0025 §4: mismo cuerpo), y Facturación ya muestra `PendingReactivationNotice`
  cuando aplica.
- Periodo de gracia, prueba gratuita y renovación automática (HU-BILL-04).
- Desconectar o filtrar el tiempo real del backend (ADR 0025, consecuencias): la UI bloqueada
  simplemente no monta el socket.
- La app móvil (Fase 4).

## Criterios de aceptación

1. **Gate puro.** `resolveSubscriptionGate` devuelve:
   - superadmin → `open`, sin importar la sesión;
   - admin sin datos de sesión y sin error → `loading`;
   - admin sin datos y con error → `open`;
   - `subscriptionRequired: false` → `open`;
   - `subscriptionRequired: true` con `esPrincipal: true` → `locked-principal`;
   - `subscriptionRequired: true` sin `esPrincipal` → `locked-member`.
2. **Principal bloqueado.** Con `subscriptionRequired: true` y `esPrincipal: true`:
   - entrar a `/inbox` (o a cualquier ruta no de Facturación) termina en `/settings/billing?plans=open`
     con `replace`, y el modal de compra se abre en el paso 1 (HU-BILL-08);
   - en `/settings/billing` y `/settings/billing/return` no hay redirección;
   - cerrar el modal no vuelve a redirigir.
3. **Navegación bloqueada.** En el shell bloqueado:
   - todo ítem visible salvo Facturación tiene `aria-disabled="true"`, no es un enlace y no muestra
     subítems;
   - al pasar el ratón o al enfocarlo con el teclado aparece «Activa tu plan para usar esta sección»,
     con el sidebar expandido y colapsado;
   - Facturación es un enlace normal a `/settings/billing`;
   - con `subscriptionRequired: false`, la navegación es la de hoy.
4. **No principal bloqueado.** Con `subscriptionRequired: true` y `esPrincipal: false`, en cualquier
   ruta:
   - se ve «Tu empresa no tiene un plan activo» y «Contacta a tu administrador…», sin sidebar ni
     contenido de la ruta;
   - «Cerrar sesión» llama a `POST /auth/logout` y a `useAuthStore.logout()`;
   - «Comprobar de nuevo» vuelve a pedir `/auth/me` y, si llega `subscriptionRequired: false`, se ve la
     app sin volver a entrar.
5. **Sin consultas en bucle.** Con el shell bloqueado (principal) o la pantalla del no principal no
   hay peticiones a `/notifications*`, `/organizador*` ni `/activity/heartbeat`, y no se abre el socket.
   En el shell abierto se comportan como hoy.
6. **Plan vigente no cambia nada.** Con `subscriptionRequired: false`, el principal y el no principal
   ven la ruta pedida sin redirección. La navegación, la campana, los recordatorios y el banner se
   comportan como hoy. El superadmin no hace ninguna petición a `/auth/me` aparte de la de
   `AuthBootstrap`.
7. **Carga sin parpadeo.** Mientras la sesión carga (por ejemplo, justo después del login), `AppLayout`
   muestra `Loading` y no pinta la app ni la redirige. Tras recargar la página, la sesión sembrada por
   `AuthBootstrap` evita una segunda petición a `/auth/me`.
8. **Un 402 revalida y no cierra la sesión.** Una respuesta 402 con
   `{ code: 'SUBSCRIPTION_REQUIRED' }`:
   - invalida `['auth', 'me']`;
   - además invalida `['billing', 'subscription']` si el usuario es el principal, y no la toca si no lo
     es;
   - no llama a `logout()`, y la promesa se sigue rechazando para que la pantalla que la pidió maneje
     su error.

   Un 402 sin ese `code` no revalida. El 401 sigue cerrando la sesión como hoy.
9. **Bloqueo a mitad de sesión.** Un principal que está en `/inbox` con la app abierta recibe un 402 en
   una petición. Tras la revalidación, `/auth/me` dice `subscriptionRequired: true`, y la UI pasa sola
   al shell bloqueado, en `/settings/billing?plans=open`. Para un no principal, pasa a la pantalla.
10. **El 402 no se reintenta.** Una query que recibe un 402 `SUBSCRIPTION_REQUIRED` se llama una sola
    vez. Otro error (500) se sigue reintentando una vez.
11. **Pagar desbloquea y lleva al onboarding.** En `/settings/billing/return?ref=…`, con el intento
    `APROBADO` y `pendingReactivation: false`:
    - se invalidan `['billing', 'subscription']` y `['auth', 'me']`;
    - si `/auth/me` ya dice `subscriptionRequired: false` y `GET /channels/whatsapp/status` da 404 (o
      `activo: false`), se navega a `/settings/channels/whatsapp`;
    - si el canal está `activo: true`, se navega a `/inbox`;
    - si la consulta del canal falla por otra causa, se navega a `/inbox`;
    - en todos los casos hay un toast «Tu plan ya está activo», la navegación es con `replace` y no se
      recarga la página.
12. **Pago sin desbloqueo.** Si el intento es `RECHAZADO`, `ERROR`, `ANULADO`, `EXPIRADO` o
    `PENDIENTE`, o si es `APROBADO` con `pendingReactivation: true`, o si `/auth/me` sigue diciendo
    `subscriptionRequired: true`, la página no navega sola y conserva su contenido y sus botones de hoy.
    El desbloqueo corre una sola vez por visita.
13. **Banner oculto con bloqueo.** Con `subscriptionRequired: true`, `BillingNoticeBanner` no se pinta
    en ninguna ruta. Con `false`, sigue las reglas de HU-BILL-09.
14. **Regla 7 y tema.** Antes de escribir o tocar un componente se invocan `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`, y se aplican sus criterios. Se usan
    `Tooltip`, `Card` y `Button` de `src/components/ui/`. Cero colores arbitrarios. La pantalla del no
    principal y los ítems bloqueados quedan prolijos en light y dark, con el foco visible. Si hay
    animación, dura ≤ 200 ms y respeta `motion-reduce`.
15. **Aislamiento multi-tenant.** No hay código de backend nuevo. La UI solo lee `GET /api/auth/me`,
    `GET /api/billing/subscription` y `GET /api/channels/whatsapp/status`, que toman el `tenantId` del
    token y ya tienen sus tests de aislamiento (HU-BILL-10 CA 18, HU-BILL-08 CA 20). El frontend no envía
    `tenantId` en ninguna parte, y la caché de la sesión no sobrevive a un cambio de usuario, porque
    `logout()` recarga la página.
16. **Calidad.**
    - `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y
      `pnpm --filter @sofiapp/web test` en verde, con la suite existente adaptada al `QueryClient` y a la
      sesión nuevos.
    - `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` siguen en verde, sin
      cambios.
    - `packages/shared` compilado, con `SUBSCRIPTION_REQUIRED_CODE` disponible.

## Dependencias

- **Requiere (en la pila, ya en la rama):**
  - [HU-BILL-10](../HU-BILL-10-subscription-gating-backend/spec.md): el 402 `SUBSCRIPTION_REQUIRED`,
    `SUBSCRIPTION_REQUIRED_CODE` en `@sofiapp/shared` y `subscriptionRequired` en `GET /api/auth/me`.
  - [HU-BILL-08](../HU-BILL-08-simple-billing-checkout/spec.md): `BillingPage`, el modal de compra,
    `?plans=open` (`usePurchaseUrl`), `BillingReturnPage` y `pendingReactivation`.
  - [HU-BILL-09](../HU-BILL-09-plans-banner/spec.md): `BillingNoticeBanner` e `isBillingRoute`.
  - AUTH-05: `esPrincipal` en la sesión. HT-WA-03: `GET /api/channels/whatsapp/status` (404 = sin canal).
  - ADR 0025 (decisión 6).
- **Cierra:** el plan 05 (última spec de la ruta).
- **Antes de desplegar (no es una tarea de código):** las empresas en `prueba` sin plan quedan
  bloqueadas. Hay que avisar a los clientes (plan 05 §5, aceptado por Johan).
