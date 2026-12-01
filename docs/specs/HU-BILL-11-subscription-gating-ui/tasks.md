# HU-BILL-11 — Tasks (checklist ejecutable)

> Ejecutar en orden con `/sdd-implement HU-BILL-11-subscription-gating-ui`, en la rama
> `feat/HU-BILL-11` (apilada sobre `feat/HU-BILL-10`). Marca cada casilla al terminar. No cierres el
> feature hasta que TODO esté en verde. Código, comentarios y nombres de tests en inglés; textos de la
> UI en español. Solo frontend: el patrón de 6 archivos del backend no aplica.

## 0. Regla 7 (antes de escribir cualquier componente)

- [ ] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`, y anotar
      sus criterios para:
  - [ ] `SubscriptionRequiredScreen`;
  - [ ] el ítem bloqueado del sidebar (tooltip, foco, estado deshabilitado);
  - [ ] el shell bloqueado.
- [ ] Confirmar que `tooltip`, `card` y `button` están en `src/components/ui/`. Si falta alguno,
      instalarlo con `pnpm dlx shadcn@3.8.5 add <componente>`.
- [ ] Confirmar que `packages/shared` está compilado y exporta `SUBSCRIPTION_REQUIRED_CODE`
      (HU-BILL-10). Si no, `pnpm --filter @sofiapp/shared build`.

## 1. Infraestructura (sin UI)

- [ ] `src/api/subscription-required.ts` (NUEVO):
  - [ ] `isSubscriptionRequiredError(error)`, con 402 y `code === SUBSCRIPTION_REQUIRED_CODE`
        importado de `@sofiapp/shared`;
  - [ ] `setSubscriptionRequiredHandler(handler | null)`;
  - [ ] `notifySubscriptionRequired()`.
- [ ] `src/api/apiClient.ts` (TOCAR):
  - [ ] el interceptor de respuesta pasa a `export function onResponseError(e)`;
  - [ ] el 401 sigue igual;
  - [ ] el 402 `SUBSCRIPTION_REQUIRED` llama a `notifySubscriptionRequired()` y **no** a `logout()`;
  - [ ] siempre `Promise.reject(e)`.
- [ ] `src/lib/query-client.ts` (NUEVO): `queryClient`, con `staleTime` de 60 s y un `retry` que no
      repite el 402 `SUBSCRIPTION_REQUIRED` y mantiene un reintento para el resto.
- [ ] `src/main.tsx` (TOCAR): importa `queryClient` de `lib/query-client` en vez de crearlo.

## 2. Sesión

- [ ] `features/auth/api.ts` (TOCAR): `ISessionProfile extends ISessionUser { subscriptionRequired }`.
      `fetchMe(): Promise<ISessionProfile>`.
- [ ] `features/auth/hooks/useSession.ts` (NUEVO):
  - [ ] `AUTH_KEYS.me = ['auth', 'me']`;
  - [ ] `useSession()`, `enabled` solo para `status === 'authenticated' && rol === 'admin'`, con
        `staleTime: 30_000`.
- [ ] `features/auth/hooks/useLogout.ts` (NUEVO): `POST /auth/logout` best-effort y luego
      `useAuthStore.logout()`.
- [ ] `components/layout/NavUser.tsx` (TOCAR): usa `useLogout()`. Sin cambios visibles.
- [ ] `components/AuthBootstrap.tsx` (TOCAR): `queryClient.setQueryData(AUTH_KEYS.me, session)` junto
      a `setUser`.

## 3. Gate

- [ ] `features/billing/lib/subscription-gate.ts` (NUEVO):
  - [ ] `SubscriptionGate`;
  - [ ] `PLANS_URL`, `HOME_PATH = '/inbox'` y `WHATSAPP_SETUP_PATH`;
  - [ ] `resolveSubscriptionGate(input)`, pura y con su tipo de retorno.
- [ ] `features/billing/hooks/useSubscriptionGate.ts` (NUEVO).
- [ ] `features/billing/hooks/useSubscriptionRequiredSignal.ts` (NUEVO):
  - [ ] registra el manejador en un `useEffect`;
  - [ ] el manejador invalida `AUTH_KEYS.me` y, si el usuario es el principal,
        `BILLING_KEYS.subscription`;
  - [ ] lo desregistra al desmontar.
- [ ] `components/RequireCurrentSubscription.tsx` (NUEVO): con `isBillingRoute(pathname)` deja pasar;
      si no, `<Navigate to={PLANS_URL} replace />`.

## 4. UI (con los criterios de la sección 0)

- [ ] `components/layout/nav-config.ts` (TOCAR):
  - [ ] `allowedWithoutSubscription?: boolean` en `NavItem`, puesto en Facturación;
  - [ ] `LOCKED_NAV_TOOLTIP = 'Activa tu plan para usar esta sección'`.
- [ ] `components/layout/AppSidebar.tsx` (TOCAR): prop `locked`. Un ítem bloqueado lleva:
  - [ ] el `Tooltip` de shadcn sobre un envoltorio enfocable;
  - [ ] `SidebarMenuButton` con `aria-disabled="true"` y `tabIndex={-1}`;
  - [ ] sin enlace ni subítems;
  - [ ] el tooltip visible con el sidebar expandido y colapsado.

  Facturación se queda como enlace.
- [ ] `components/layout/SidebarUserBar.tsx` (TOCAR): prop `showNotifications` (por defecto `true`).
      Con `false`, solo `NavUser`.
- [ ] `features/billing/components/SubscriptionRequiredScreen.tsx` (NUEVO): `Card` centrada con:
  - [ ] el título «Tu empresa no tiene un plan activo»;
  - [ ] el texto «Contacta a tu administrador para que active el plan.»;
  - [ ] la línea «Sesión iniciada como {nombre}»;
  - [ ] el `Button` «Cerrar sesión», con `useLogout`;
  - [ ] el `Button` outline «Comprobar de nuevo», con el `refetch` de `useSession` y su estado
        pendiente;
  - [ ] light y dark, foco visible y `motion-reduce`.
- [ ] `components/layout/AppLayout.tsx` (TOCAR):
  - [ ] `useSubscriptionRequiredSignal()` siempre;
  - [ ] `useSubscriptionGate()`, que decide entre `Loading`, `SubscriptionRequiredScreen` y
        `AppShell({ locked })`;
  - [ ] `SessionEffects`, con los tres hooks de sesión, solo con `!locked`;
  - [ ] `BillingNoticeBanner`, `RecordatoriosStack` y `GestionPendienteDialogs` solo con `!locked`;
  - [ ] el `<Outlet/>` dentro de `RequireCurrentSubscription` con `locked`;
  - [ ] el `Toaster` en el mismo nodo para los dos casos.
- [ ] `features/billing/components/BillingNoticeBanner.tsx` (TOCAR): `null` con
      `session?.subscriptionRequired`. Importa `PLANS_URL` del gate.
- [ ] `features/channels/hooks/useChannelStatus.ts` (TOCAR): extrae y exporta
      `fetchChannelStatusOrNull` (404 → `null`). El hook la usa y su comportamiento no cambia.
- [ ] `features/billing/hooks/useUnlockAfterPayment.ts` (NUEVO): los pasos 1–5 del plan, una sola vez
      por montaje. Con `pendingReactivation` o un estado distinto de `APROBADO`, no hace nada.
- [ ] `features/billing/pages/BillingReturnPage.tsx` (TOCAR): `useUnlockAfterPayment(data)`.

## 5. Tests (Vitest + Testing Library)

- [ ] `features/billing/lib/subscription-gate.test.ts` (CA 1): los seis vectores.
- [ ] `lib/query-client.test.ts` (CA 10):
  - [ ] una query cuyo `queryFn` lanza un 402 `SUBSCRIPTION_REQUIRED` se llama 1 vez;
  - [ ] con un 500, se llama 2 veces.
- [ ] `api/apiClient.test.ts` (CA 8), sobre `onResponseError`:
  - [ ] un 402 con `code` llama al manejador registrado y no a `logout`;
  - [ ] un 402 sin `code` no llama al manejador;
  - [ ] un 401 autenticado llama a `logout`;
  - [ ] siempre rechaza con el error original.
- [ ] `features/billing/hooks/useSubscriptionRequiredSignal.test.tsx` (CA 8):
  - [ ] principal → invalida `['auth','me']` y `['billing','subscription']`;
  - [ ] no principal → solo `['auth','me']`;
  - [ ] al desmontar, `notifySubscriptionRequired()` no invalida nada.
- [ ] `components/layout/AppLayout.gating.test.tsx`, con `MemoryRouter` y rutas stub, `fetchMe` mockeado
      y `apiClient` espiado:
  - [ ] CA 2: el principal bloqueado en `/inbox` termina en `/settings/billing?plans=open`. Con la ruta
        de `BillingPage` y sus mocks de HU-BILL-08, se ve el `dialog` del paso 1. En
        `/settings/billing/return` no hay redirección.
  - [ ] CA 4 y CA 5: el no principal bloqueado ve la pantalla, sin `navigation` ni el contenido de la
        ruta, y sin llamadas a `/notifications*`, `/organizador*` ni `/activity/heartbeat`.
  - [ ] CA 5: el principal bloqueado no llama a esas rutas, y `getSocket` (mock) no se invoca.
  - [ ] CA 6: con `subscriptionRequired: false` se ve la ruta pedida y `getSocket` sí se invoca.
        El superadmin no dispara `fetchMe` desde el layout.
  - [ ] CA 7: con `fetchMe` pendiente se ve `Loading`, sin redirección. Con la caché sembrada,
        `fetchMe` no se llama.
  - [ ] CA 9: con la app abierta en `/inbox`, se cambia el mock a `subscriptionRequired: true` y se
        llama a `notifySubscriptionRequired()`. La ubicación pasa a `/settings/billing?plans=open`.
  - [ ] CA 13: con el bloqueo no existe la región «Aviso de facturación».
- [ ] `components/layout/AppSidebar.locked.test.tsx` (CA 3):
  - [ ] con `locked`, los ítems salvo Facturación tienen `aria-disabled="true"`, no hay `link` con su
        nombre y no hay subítems;
  - [ ] al hacer `hover` o `tab` aparece `role="tooltip"` con «Activa tu plan para usar esta sección»,
        con el sidebar expandido y colapsado;
  - [ ] Facturación es un `link` a `/settings/billing`;
  - [ ] sin `locked`, igual que hoy.
- [ ] `features/billing/components/SubscriptionRequiredScreen.test.tsx` (CA 4):
  - [ ] se ven el título y el texto;
  - [ ] «Cerrar sesión» llama a `POST /auth/logout` y a `logout()`;
  - [ ] «Comprobar de nuevo» vuelve a pedir `/auth/me`.
- [ ] `features/billing/pages/BillingReturnPage.test.tsx`:
  - [ ] CA 11, `APROBADO`: invalida las dos claves y navega con `replace`:
    - [ ] canal 404 → `/settings/channels/whatsapp`;
    - [ ] `activo: false` → `/settings/channels/whatsapp`;
    - [ ] `activo: true` → `/inbox`;
    - [ ] error 500 del canal → `/inbox`.

    En los cuatro casos aparece el toast «Tu plan ya está activo».
  - [ ] CA 12, sin navegación:
    - [ ] `RECHAZADO` y `PENDIENTE`;
    - [ ] `APROBADO` con `pendingReactivation: true`;
    - [ ] `APROBADO` con `/auth/me` todavía `subscriptionRequired: true`;
    - [ ] un re-render con los mismos datos no vuelve a navegar ni a pedir `/auth/me`.
- [ ] `features/billing/components/BillingNoticeBanner.test.tsx` (TOCAR, CA 13): con
      `subscriptionRequired: true` y `sin_plan`, no hay región. Los casos existentes siembran
      `subscriptionRequired: false`.
- [ ] Suite existente: adaptar los tests que montan `AppLayout`, `AppSidebar`, `NavUser`, `AuthBootstrap`
      o `BillingReturnPage` (mock de `fetchMe` o caché sembrada). Sin mocks globales que oculten el gate.

## 6. Docs

- [ ] `apps/frontend/CLAUDE.md` (TOCAR):
  - [ ] **App Shell:** el gate de suscripción (ADR 0025 §6): shell bloqueado para el principal,
        pantalla para el no principal, qué no se monta con el bloqueo y `allowedWithoutSubscription`
        en `nav-config.ts`.
  - [ ] **Aviso de facturación:** se oculta con el bloqueo.
  - [ ] **Una sola puerta de salida HTTP:** el interceptor también trata el `402 SUBSCRIPTION_REQUIRED`
        (revalida, no cierra la sesión). El fragmento de ejemplo se actualiza.
  - [ ] El `QueryClient` vive en `src/lib/query-client.ts`.

## Verificación final

- [ ] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` sin errores.
- [ ] `pnpm --filter @sofiapp/web test` en verde.
- [ ] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` siguen en verde.
- [ ] `rg "'SUBSCRIPTION_REQUIRED'" apps/frontend/src` → solo en tests.
- [ ] Checklist de `docs/multi-tenancy.md` §9 que aplica a frontend: ninguna petición nueva envía
      `tenantId`, y las tres lecturas (`/auth/me`, `/billing/subscription` y
      `/channels/whatsapp/status`) toman el tenant del token (CA 15).
- [ ] Sin Playwright: dejar a Johan la lista de casos a revisar en el navegador (plan → Verificación).
- [ ] Actualizar **Estado** de `spec.md` a `implementado`.

## Definición de "hecho"

El principal de una empresa sin plan o con el plan vencido entra directo a Facturación con el modal de
compra abierto. Ve el resto de la navegación deshabilitada con «Activa tu plan para usar esta sección»
y no puede salir de Facturación. Un usuario no principal ve «Tu empresa no tiene un plan activo» y
puede cerrar sesión. La UI bloqueada no hace consultas que responden 402, y un 402 en cualquier
momento revalida la sesión sin cerrarla. Al pagar, la app se desbloquea sola y lleva a configurar
WhatsApp, o a la bandeja si ya está conectado. El aviso de facturación no aparece mientras haya
bloqueo, y con un plan vigente nada cambia.
