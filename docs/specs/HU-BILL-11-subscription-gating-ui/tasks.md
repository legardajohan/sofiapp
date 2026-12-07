# HU-BILL-11 — Tasks (checklist ejecutable)

> Ejecutar en orden con `/sdd-implement HU-BILL-11-subscription-gating-ui`, en la rama
> `feat/HU-BILL-11` (apilada sobre `feat/HU-BILL-10`). Marca cada casilla al terminar. No cierres el
> feature hasta que TODO esté en verde. Código, comentarios y nombres de tests en inglés; textos de la
> UI en español. Solo frontend: el patrón de 6 archivos del backend no aplica.

## 0. Regla 7 (antes de escribir cualquier componente)

- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`, y anotar
      sus criterios para:
  - [x] `SubscriptionRequiredScreen`;
  - [x] el ítem bloqueado del sidebar (tooltip, foco, estado deshabilitado);
  - [x] el shell bloqueado.
- [x] Confirmar que `tooltip`, `card` y `button` están en `src/components/ui/`. Si falta alguno,
      instalarlo con `pnpm dlx shadcn@3.8.5 add <componente>`.
- [x] Confirmar que `packages/shared` está compilado y exporta `SUBSCRIPTION_REQUIRED_CODE`
      (HU-BILL-10). Si no, `pnpm --filter @sofiapp/shared build`.

## 1. Infraestructura (sin UI)

- [x] `src/api/subscription-required.ts` (NUEVO):
  - [x] `isSubscriptionRequiredError(error)`, con 402 y `code === SUBSCRIPTION_REQUIRED_CODE`
        importado de `@sofiapp/shared`;
  - [x] `setSubscriptionRequiredHandler(handler | null)`;
  - [x] `notifySubscriptionRequired()`.
- [x] `src/api/apiClient.ts` (TOCAR):
  - [x] el interceptor de respuesta pasa a `export function onResponseError(e)`;
  - [x] el 401 sigue igual;
  - [x] el 402 `SUBSCRIPTION_REQUIRED` llama a `notifySubscriptionRequired()` y **no** a `logout()`;
  - [x] siempre `Promise.reject(e)`.
- [x] `src/lib/query-client.ts` (NUEVO): `queryClient`, con `staleTime` de 60 s y un `retry` que no
      repite el 402 `SUBSCRIPTION_REQUIRED` y mantiene un reintento para el resto.
- [x] `src/main.tsx` (TOCAR): importa `queryClient` de `lib/query-client` en vez de crearlo.

## 2. Sesión

- [x] `features/auth/api.ts` (TOCAR): `ISessionProfile extends ISessionUser { subscriptionRequired }`.
      `fetchMe(): Promise<ISessionProfile>`.
- [x] `features/auth/hooks/useSession.ts` (NUEVO):
  - [x] `AUTH_KEYS.me = ['auth', 'me']`;
  - [x] `useSession()`, `enabled` solo para `status === 'authenticated' && rol === 'admin'`, con
        `staleTime: 30_000`.
- [x] `features/auth/hooks/useLogout.ts` (NUEVO): `POST /auth/logout` best-effort y luego
      `useAuthStore.logout()`.
- [x] `components/layout/NavUser.tsx` (TOCAR): usa `useLogout()`. Sin cambios visibles.
- [x] `components/AuthBootstrap.tsx` (TOCAR): `queryClient.setQueryData(AUTH_KEYS.me, session)` junto
      a `setUser`.

## 3. Gate

- [x] `features/billing/lib/subscription-gate.ts` (NUEVO):
  - [x] `SubscriptionGate`;
  - [x] `PLANS_URL`, `HOME_PATH = '/inbox'` y `WHATSAPP_SETUP_PATH`;
  - [x] `resolveSubscriptionGate(input)`, pura y con su tipo de retorno.
- [x] `features/billing/hooks/useSubscriptionGate.ts` (NUEVO).
- [x] `features/billing/hooks/useSubscriptionRequiredSignal.ts` (NUEVO):
  - [x] registra el manejador en un `useEffect`;
  - [x] el manejador invalida `AUTH_KEYS.me` y, si el usuario es el principal,
        `BILLING_KEYS.subscription`;
  - [x] lo desregistra al desmontar.
- [x] `components/RequireCurrentSubscription.tsx` (NUEVO): con `isBillingRoute(pathname)` deja pasar;
      si no, `<Navigate to={PLANS_URL} replace />`.

## 4. UI (con los criterios de la sección 0)

- [x] `components/layout/nav-config.ts` (TOCAR):
  - [x] `allowedWithoutSubscription?: boolean` en `NavItem`, puesto en Facturación;
  - [x] `LOCKED_NAV_TOOLTIP = 'Activa tu plan para usar esta sección'`.
- [x] `components/layout/AppSidebar.tsx` (TOCAR): prop `locked`. Un ítem bloqueado lleva:
  - [x] el `Tooltip` de shadcn sobre un envoltorio enfocable;
  - [x] `SidebarMenuButton` con `aria-disabled="true"` y `tabIndex={-1}`;
  - [x] sin enlace ni subítems;
  - [x] el tooltip visible con el sidebar expandido y colapsado.

  Facturación se queda como enlace.
- [x] `components/layout/SidebarUserBar.tsx` (TOCAR): prop `showNotifications` (por defecto `true`).
      Con `false`, solo `NavUser`.
- [x] `features/billing/components/SubscriptionRequiredScreen.tsx` (NUEVO): `Card` centrada con:
  - [x] el título «Tu empresa no tiene un plan activo»;
  - [x] el texto «Contacta a tu administrador para que active el plan.»;
  - [x] la línea «Sesión iniciada como {nombre}»;
  - [x] el `Button` «Cerrar sesión», con `useLogout`;
  - [x] el `Button` outline «Comprobar de nuevo», con el `refetch` de `useSession` y su estado
        pendiente;
  - [x] light y dark, foco visible y `motion-reduce`.
- [x] `components/layout/AppLayout.tsx` (TOCAR):
  - [x] `useSubscriptionRequiredSignal()` siempre;
  - [x] `useSubscriptionGate()`, que decide entre `Loading`, `SubscriptionRequiredScreen` y
        `AppShell({ locked })`;
  - [x] `SessionEffects`, con los tres hooks de sesión, solo con `!locked`;
  - [x] `BillingNoticeBanner`, `RecordatoriosStack` y `GestionPendienteDialogs` solo con `!locked`;
  - [x] el `<Outlet/>` dentro de `RequireCurrentSubscription` con `locked`;
  - [x] el `Toaster` en el mismo nodo para los dos casos.
- [x] `features/billing/components/BillingNoticeBanner.tsx` (TOCAR): `null` con
      `session?.subscriptionRequired`. Importa `PLANS_URL` del gate.
- [x] `features/channels/hooks/useChannelStatus.ts` (TOCAR): extrae y exporta
      `fetchChannelStatusOrNull` (404 → `null`). El hook la usa y su comportamiento no cambia.
- [x] `features/billing/hooks/useUnlockAfterPayment.ts` (NUEVO): los pasos 1–5 del plan, una sola vez
      por montaje. Con `pendingReactivation` o un estado distinto de `APROBADO`, no hace nada.
- [x] `features/billing/pages/BillingReturnPage.tsx` (TOCAR): `useUnlockAfterPayment(data)`.

## 5. Tests (Vitest + Testing Library)

- [x] `features/billing/lib/subscription-gate.test.ts` (CA 1): los seis vectores.
- [x] `lib/query-client.test.ts` (CA 10):
  - [x] una query cuyo `queryFn` lanza un 402 `SUBSCRIPTION_REQUIRED` se llama 1 vez;
  - [x] con un 500, se llama 2 veces.
- [x] `api/apiClient.test.ts` (CA 8), sobre `onResponseError`:
  - [x] un 402 con `code` llama al manejador registrado y no a `logout`;
  - [x] un 402 sin `code` no llama al manejador;
  - [x] un 401 autenticado llama a `logout`;
  - [x] siempre rechaza con el error original.
- [x] `features/billing/hooks/useSubscriptionRequiredSignal.test.tsx` (CA 8):
  - [x] principal → invalida `['auth','me']` y `['billing','subscription']`;
  - [x] no principal → solo `['auth','me']`;
  - [x] al desmontar, `notifySubscriptionRequired()` no invalida nada.
- [x] `components/layout/AppLayout.gating.test.tsx`, con `MemoryRouter` y rutas stub, `fetchMe` mockeado
      y `apiClient` espiado:
  - [x] CA 2: el principal bloqueado en `/inbox` termina en `/settings/billing?plans=open`. Con la ruta
        de `BillingPage` y sus mocks de HU-BILL-08, se ve el `dialog` del paso 1. En
        `/settings/billing/return` no hay redirección.
  - [x] CA 4 y CA 5: el no principal bloqueado ve la pantalla, sin `navigation` ni el contenido de la
        ruta, y sin llamadas a `/notifications*`, `/organizador*` ni `/activity/heartbeat`.
  - [x] CA 5: el principal bloqueado no llama a esas rutas, y `getSocket` (mock) no se invoca.
  - [x] CA 6: con `subscriptionRequired: false` se ve la ruta pedida y `getSocket` sí se invoca.
        El superadmin no dispara `fetchMe` desde el layout.
  - [x] CA 7: con `fetchMe` pendiente se ve `Loading`, sin redirección. Con la caché sembrada,
        `fetchMe` no se llama.
  - [x] CA 9: con la app abierta en `/inbox`, se cambia el mock a `subscriptionRequired: true` y se
        llama a `notifySubscriptionRequired()`. La ubicación pasa a `/settings/billing?plans=open`.
  - [x] CA 13: con el bloqueo no existe la región «Aviso de facturación».
- [x] `components/layout/AppSidebar.locked.test.tsx` (CA 3):
  - [x] con `locked`, los ítems salvo Facturación tienen `aria-disabled="true"`, no hay `link` con su
        nombre y no hay subítems;
  - [x] al hacer `hover` o `tab` aparece `role="tooltip"` con «Activa tu plan para usar esta sección»,
        con el sidebar expandido y colapsado;
  - [x] Facturación es un `link` a `/settings/billing`;
  - [x] sin `locked`, igual que hoy.
- [x] `features/billing/components/SubscriptionRequiredScreen.test.tsx` (CA 4):
  - [x] se ven el título y el texto;
  - [x] «Cerrar sesión» llama a `POST /auth/logout` y a `logout()`;
  - [x] «Comprobar de nuevo» vuelve a pedir `/auth/me`.
- [x] `features/billing/pages/BillingReturnPage.test.tsx`:
  - [x] CA 11, `APROBADO`: invalida las dos claves y navega con `replace`:
    - [x] canal 404 → `/settings/channels/whatsapp`;
    - [x] `activo: false` → `/settings/channels/whatsapp`;
    - [x] `activo: true` → `/inbox`;
    - [x] error 500 del canal → `/inbox`.

    En los cuatro casos aparece el toast «Tu plan ya está activo».
  - [x] CA 12, sin navegación:
    - [x] `RECHAZADO` y `PENDIENTE`;
    - [x] `APROBADO` con `pendingReactivation: true`;
    - [x] `APROBADO` con `/auth/me` todavía `subscriptionRequired: true`;
    - [x] un re-render con los mismos datos no vuelve a navegar ni a pedir `/auth/me`.
- [x] `features/billing/components/BillingNoticeBanner.test.tsx` (TOCAR, CA 13): con
      `subscriptionRequired: true` y `sin_plan`, no hay región. Los casos existentes siembran
      `subscriptionRequired: false`.
- [x] Suite existente: adaptar los tests que montan `AppLayout`, `AppSidebar`, `NavUser`, `AuthBootstrap`
      o `BillingReturnPage` (mock de `fetchMe` o caché sembrada). Sin mocks globales que oculten el gate.

## 6. Docs

- [x] `apps/frontend/CLAUDE.md` (TOCAR):
  - [x] **App Shell:** el gate de suscripción (ADR 0025 §6): shell bloqueado para el principal,
        pantalla para el no principal, qué no se monta con el bloqueo y `allowedWithoutSubscription`
        en `nav-config.ts`.
  - [x] **Aviso de facturación:** se oculta con el bloqueo.
  - [x] **Una sola puerta de salida HTTP:** el interceptor también trata el `402 SUBSCRIPTION_REQUIRED`
        (revalida, no cierra la sesión). El fragmento de ejemplo se actualiza.
  - [x] El `QueryClient` vive en `src/lib/query-client.ts`.

## Verificación final

- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` sin errores.
- [x] `pnpm --filter @sofiapp/web test` en verde.
- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` siguen en verde.
- [x] `rg "'SUBSCRIPTION_REQUIRED'" apps/frontend/src` → solo en tests.
- [x] Checklist de `docs/multi-tenancy.md` §9 que aplica a frontend: ninguna petición nueva envía
      `tenantId`, y las tres lecturas (`/auth/me`, `/billing/subscription` y
      `/channels/whatsapp/status`) toman el tenant del token (CA 15).
- [x] Sin Playwright: dejar a Johan la lista de casos a revisar en el navegador (plan → Verificación).
- [x] Actualizar **Estado** de `spec.md` a `implementado`.

## Definición de "hecho"

El principal de una empresa sin plan o con el plan vencido entra directo a Facturación con el modal de
compra abierto. Ve el resto de la navegación deshabilitada con «Activa tu plan para usar esta sección»
y no puede salir de Facturación. Un usuario no principal ve «Tu empresa no tiene un plan activo» y
puede cerrar sesión. La UI bloqueada no hace consultas que responden 402, y un 402 en cualquier
momento revalida la sesión sin cerrarla. Al pagar, la app se desbloquea sola y lleva a configurar
WhatsApp, o a la bandeja si ya está conectado. El aviso de facturación no aparece mientras haya
bloqueo, y con un plan vigente nada cambia.
