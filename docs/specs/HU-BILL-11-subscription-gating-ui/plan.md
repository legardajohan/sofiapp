# HU-BILL-11 — Plan técnico (CÓMO)

> Implementa `spec.md`. Manda la decisión 6 del ADR 0025: el guard lee `subscriptionRequired` de
> `GET /api/auth/me`, y el 402 revalida `/auth/me` y, si el usuario es el principal,
> `/billing/subscription`. Rama `feat/HU-BILL-11`, apilada sobre `feat/HU-BILL-10`. **Solo frontend**:
> sin endpoints, modelos, índices ni colas nuevos. Regla 7 antes de tocar cualquier componente.

## Archivos a crear / tocar

```
apps/frontend/src/
├── main.tsx                                         # TOCAR: usa queryClient de lib/query-client
├── lib/
│   ├── query-client.ts                              # NUEVO: QueryClient + retry sin 402
│   └── query-client.test.ts                         # NUEVO (CA 10)
├── api/
│   ├── apiClient.ts                                 # TOCAR: 402 → manejador registrado; exporta onResponseError
│   ├── subscription-required.ts                     # NUEVO: isSubscriptionRequiredError + set/notify del manejador
│   └── apiClient.test.ts                            # NUEVO (CA 8)
├── components/
│   ├── AuthBootstrap.tsx                            # TOCAR: siembra AUTH_KEYS.me
│   ├── RequireCurrentSubscription.tsx               # NUEVO: guard del <Outlet/> en el shell bloqueado
│   └── layout/
│       ├── AppLayout.tsx                            # TOCAR: gate + AppShell({ locked }) + SessionEffects
│       ├── AppLayout.gating.test.tsx                # NUEVO (CA 2, 4–7, 9, 13)
│       ├── AppSidebar.tsx                           # TOCAR: prop locked, ítem bloqueado con Tooltip
│       ├── AppSidebar.locked.test.tsx               # NUEVO (CA 3)
│       ├── SidebarUserBar.tsx                       # TOCAR: prop showNotifications
│       ├── NavUser.tsx                              # TOCAR: usa useLogout()
│       └── nav-config.ts                            # TOCAR: allowedWithoutSubscription (Facturación)
├── features/auth/
│   ├── api.ts                                       # TOCAR: ISessionProfile; fetchMe → ISessionProfile
│   └── hooks/
│       ├── useSession.ts                            # NUEVO: AUTH_KEYS + useSession()
│       └── useLogout.ts                             # NUEVO: lógica de handleLogout de NavUser
├── features/billing/
│   ├── lib/
│   │   ├── subscription-gate.ts                     # NUEVO: resolveSubscriptionGate (pura) + HOME_PATH + PLANS_URL
│   │   └── subscription-gate.test.ts                # NUEVO (CA 1)
│   ├── hooks/
│   │   ├── useSubscriptionGate.ts                   # NUEVO
│   │   ├── useSubscriptionRequiredSignal.ts         # NUEVO: registra el manejador del 402
│   │   ├── useSubscriptionRequiredSignal.test.tsx   # NUEVO (CA 8)
│   │   └── useUnlockAfterPayment.ts                 # NUEVO: revalidar + navegar tras pagar
│   ├── components/
│   │   ├── SubscriptionRequiredScreen.tsx           # NUEVO
│   │   ├── SubscriptionRequiredScreen.test.tsx      # NUEVO (CA 4)
│   │   ├── BillingNoticeBanner.tsx                  # TOCAR: null con subscriptionRequired; usa PLANS_URL
│   │   └── BillingNoticeBanner.test.tsx             # TOCAR: + caso bloqueado (CA 13)
│   ├── pages/
│   │   ├── BillingReturnPage.tsx                    # TOCAR: useUnlockAfterPayment(data)
│   │   └── BillingReturnPage.test.tsx               # NUEVO (CA 11, 12)
│   └── index.ts                                     # TOCAR: exportar lo que use el layout, si hace falta
└── features/channels/hooks/useChannelStatus.ts      # TOCAR: exporta fetchChannelStatusOrNull

apps/frontend/CLAUDE.md                               # TOCAR: App Shell (bloqueo), puerta HTTP (402), aviso de facturación
```

`packages/shared` no cambia: `SUBSCRIPTION_REQUIRED_CODE` llega con HU-BILL-10. `@sofiapp/web` ya
depende de `@sofiapp/shared` (`workspace:*`) y ya importa valores de runtime (`PERIODOS_COBRO`): solo
hace falta que `shared` esté compilado (`dist/`).

## Contratos

### Sesión (`features/auth/api.ts`, `hooks/useSession.ts`)

```ts
// api.ts
export interface ISessionProfile extends ISessionUser {
  /** ADR 0025 §6: true when the tenant is NOT enabled; always false for the superadmin. */
  subscriptionRequired: boolean;
}
export async function fetchMe(): Promise<ISessionProfile>;   // GET /auth/me (sin /api)

// hooks/useSession.ts
export const AUTH_KEYS = { me: ['auth', 'me'] } as const;

/** Session as server state. Only company users: the superadmin has no tenant gating. */
export function useSession(): UseQueryResult<ISessionProfile>;
//   useQuery({ queryKey: AUTH_KEYS.me, queryFn: fetchMe, staleTime: 30_000,
//              enabled: status === 'authenticated' && user?.rol === 'admin' })
```

- `refetchOnWindowFocus` queda en el valor por defecto (`true`): volver a la pestaña revalida cuando
  la sesión tiene más de 30 s.
- `AuthBootstrap`: en el `.then` de `fetchMe()`, además de `setUser(...)`, hace
  `queryClient.setQueryData(AUTH_KEYS.me, session)` (con `useQueryClient()`; `AuthBootstrap` vive
  dentro de `QueryClientProvider`). El login no siembra, porque su respuesta no trae el campo.

### Gate (`features/billing/lib/subscription-gate.ts`)

```ts
export type SubscriptionGate = 'loading' | 'open' | 'locked-principal' | 'locked-member';

export const PLANS_URL = '/settings/billing?plans=open';   // lo reutiliza BillingNoticeBanner
export const HOME_PATH = '/inbox';                          // decisión 10 del spec
export const WHATSAPP_SETUP_PATH = '/settings/channels/whatsapp';

export interface GateInput {
  rol: UserRol;
  esPrincipal: boolean;
  session: Pick<ISessionProfile, 'subscriptionRequired'> | undefined;
  sessionFailed: boolean;
}

export function resolveSubscriptionGate(input: GateInput): SubscriptionGate;
// superadmin → 'open'
// !session && !sessionFailed → 'loading'
// !session &&  sessionFailed → 'open'          (decisión 8: la barrera real es el 402)
// session.subscriptionRequired → esPrincipal ? 'locked-principal' : 'locked-member'
// else → 'open'
```

```ts
// hooks/useSubscriptionGate.ts
export function useSubscriptionGate(): SubscriptionGate;
// lee useAuthStore (rol, esPrincipal) + useSession() (data, isError) → resolveSubscriptionGate
```

### 402 (`api/subscription-required.ts` + `apiClient.ts`)

```ts
// api/subscription-required.ts
import { SUBSCRIPTION_REQUIRED_CODE } from '@sofiapp/shared';

export function isSubscriptionRequiredError(error: unknown): boolean;
// axios.isAxiosError(error) && error.response?.status === 402
//   && (error.response.data as { code?: unknown } | undefined)?.code === SUBSCRIPTION_REQUIRED_CODE

type Handler = () => void;
export function setSubscriptionRequiredHandler(handler: Handler | null): void;
export function notifySubscriptionRequired(): void;   // llama al manejador si hay uno
```

```ts
// apiClient.ts — el interceptor de respuesta pasa a una función exportada (testeable)
export function onResponseError(e: unknown): Promise<never> {
  if (axios.isAxiosError(e) && e.response?.status === 401 && useAuthStore.getState().status === 'authenticated') {
    useAuthStore.getState().logout();
  } else if (isSubscriptionRequiredError(e)) {
    notifySubscriptionRequired();   // ADR 0025 §6: revalidate, never log out
  }
  return Promise.reject(e);
}
apiClient.interceptors.response.use((r) => r, onResponseError);
```

```ts
// features/billing/hooks/useSubscriptionRequiredSignal.ts
/** Mounted once in AppLayout: a 402 SUBSCRIPTION_REQUIRED revalidates the session (and, for the
 *  principal, the subscription). Unregisters on unmount. */
export function useSubscriptionRequiredSignal(): void;
// useEffect: setSubscriptionRequiredHandler(() => {
//   void qc.invalidateQueries({ queryKey: AUTH_KEYS.me });
//   if (useAuthStore.getState().user?.esPrincipal === true)
//     void qc.invalidateQueries({ queryKey: BILLING_KEYS.subscription });
// }); return () => setSubscriptionRequiredHandler(null);
```

### `QueryClient` (`lib/query-client.ts`)

```ts
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      // Same single retry as before, except a 402 SUBSCRIPTION_REQUIRED (it will not change by retrying).
      retry: (failureCount, error) => !isSubscriptionRequiredError(error) && failureCount < 1,
    },
  },
});
```

Las queries que ya definen su propio `retry` (organizador, canal, intento de pago) no cambian. Ninguna
de ellas corre en el shell bloqueado, salvo las de Facturación, que están exentas.

### Layout (`components/layout/AppLayout.tsx`)

```tsx
export function AppLayout(): React.ReactElement {
  useSubscriptionRequiredSignal();          // siempre, también bloqueado
  const gate = useSubscriptionGate();
  if (gate === 'loading') return <Loading />;
  if (gate === 'locked-member') return <SubscriptionRequiredScreen />;
  return <AppShell locked={gate === 'locked-principal'} />;
}

function SessionEffects(): null {           // los tres hooks de sesión de hoy, sin cambios
  useNotificationsRealtime(); useActivityHeartbeat(); useOrganizadorRealtime(); return null;
}

function AppShell({ locked }: { locked: boolean }): React.ReactElement {
  // El MISMO árbol para locked y open (SidebarProvider → … → Toaster): al desbloquear no se
  // remonta el Toaster y el toast de «Tu plan ya está activo» sobrevive a la navegación.
  return (
    <SidebarProvider>
      {!locked && <SessionEffects />}
      <AppSidebar locked={locked} />
      <SidebarInset className="min-w-0">
        <header …><SidebarTrigger /></header>           {/* igual que hoy */}
        {!locked && <BillingNoticeBanner />}
        <main className="min-w-0 flex-1 overflow-auto p-6">
          {locked ? <RequireCurrentSubscription><Outlet /></RequireCurrentSubscription> : <Outlet />}
        </main>
      </SidebarInset>
      {!locked && <RecordatoriosStack />}
      {!locked && <GestionPendienteDialogs />}
      <Toaster />
    </SidebarProvider>
  );
}
```

### Guard (`components/RequireCurrentSubscription.tsx`)

```tsx
/** ADR 0025 §6: inside the locked shell only billing routes render; anything else goes to the
 *  purchase modal. The UI only presents: the backend answers 402 anyway. */
export function RequireCurrentSubscription({ children }: { children: React.ReactNode }): React.ReactElement {
  const { pathname } = useLocation();
  return isBillingRoute(pathname) ? <>{children}</> : <Navigate to={PLANS_URL} replace />;
}
```

### Navegación

```ts
// nav-config.ts
export interface NavItem {
  …
  /** Stays usable while the tenant has no current subscription (ADR 0025 §6). Billing only. */
  allowedWithoutSubscription?: boolean;
}
// { label: 'Facturación', …, soloPrincipal: true, allowedWithoutSubscription: true }

export const LOCKED_NAV_TOOLTIP = 'Activa tu plan para usar esta sección';
```

`AppSidebar({ locked = false })`. Con `locked && !item.allowedWithoutSubscription`:

```tsx
<SidebarMenuItem key={item.to}>
  <Tooltip>
    <TooltipTrigger asChild>
      {/* Focusable wrapper: the inner button is aria-disabled (pointer-events-none in the kit),
          so the wrapper is what receives hover and keyboard focus for the tooltip. */}
      <span tabIndex={0} className="block cursor-not-allowed rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        <SidebarMenuButton aria-disabled="true" tabIndex={-1}>
          <item.icon /><span>{item.label}</span>
        </SidebarMenuButton>
      </span>
    </TooltipTrigger>
    <TooltipContent side="right" align="center">{LOCKED_NAV_TOOLTIP}</TooltipContent>
  </Tooltip>
</SidebarMenuItem>
```

- Sin `children` (subítems) con `locked`.
- El estilo del deshabilitado lo da el kit (`aria-disabled:opacity-50`). No se añaden colores.
- `SidebarUserBar({ showNotifications = true })`: con `false` pinta solo `NavUser`, sin
  `NotificationBellButton` ni el `Popover` del panel. `AppSidebar` le pasa `!locked`.
- No hace falta otro `TooltipProvider`: `SidebarProvider` ya monta uno (`delayDuration={0}`).

### Pantalla del no principal (`SubscriptionRequiredScreen.tsx`)

- Contenedor `min-h-screen bg-background` centrado. `Card` (`CardHeader`, `CardTitle`,
  `CardDescription`, `CardContent`/`CardFooter`), ancho `max-w-md`.
- Ícono de `lucide-react` (p. ej. `CreditCard` o `Lock`) en `text-muted-foreground`, con
  `aria-hidden`.
- Textos de la decisión 11 del spec. Usa `<h1>` para el título, porque es la única pantalla visible.
- `Button` «Cerrar sesión» (`useLogout()`). `Button variant="outline"` «Comprobar de nuevo», que hace
  `refetch()` de `useSession()` y muestra `disabled` y un spinner mientras `isFetching`.
- Sin sidebar ni `Toaster`: no hay acciones que lo necesiten.
- La dirección visual y el pulido (jerarquía, espaciado, entrada) salen de las tres skills de la
  regla 7. Si hay animación de entrada, ≤ 200 ms `ease-out` y `motion-reduce:animate-none`.

### Cerrar sesión (`features/auth/hooks/useLogout.ts`)

```ts
/** Server logout (best effort) and then local logout + redirect. Same behaviour NavUser had. */
export function useLogout(): () => Promise<void>;
```

### Tras pagar (`features/billing/hooks/useUnlockAfterPayment.ts`)

```ts
/** Spec decision 9. Runs once per mount when the attempt is APROBADO without pendingReactivation. */
export function useUnlockAfterPayment(attempt: IAttemptStatus | undefined): void;
```

Pasos, dentro de un `useEffect` con un `useRef<boolean>` que lo deja correr una sola vez:

1. `await qc.invalidateQueries({ queryKey: BILLING_KEYS.subscription })`.
2. `const session = await qc.fetchQuery({ queryKey: AUTH_KEYS.me, queryFn: fetchMe, staleTime: 0 })`.
   Actualiza la caché, y con eso el gate pasa a `open`.
3. Si `session.subscriptionRequired` → `return`: la página se queda como está.
4. `let target = HOME_PATH;` y, en un `try`, `const channel = await qc.fetchQuery({ queryKey:
   CHANNEL_STATUS_KEY, queryFn: fetchChannelStatusOrNull, staleTime: 0 })`:
   - si `!channel?.activo`, `target = WHATSAPP_SETUP_PATH`;
   - en el `catch`, `target` sigue siendo `HOME_PATH`.
5. `toast.success('Tu plan ya está activo')` y `navigate(target, { replace: true })`.

- Si `fetchMe` falla, no se navega. La página conserva sus botones, y el próximo 402 o el foco de la
  pestaña revalidan.
- `fetchChannelStatusOrNull` es la `queryFn` de hoy de `useChannelStatus`, que convierte el 404 en
  `null`, sacada a una función exportada. El hook la usa sin cambiar su comportamiento.
- `BillingReturnPage` solo añade `useUnlockAfterPayment(data)`. Su contenido no cambia.

### Banner (`BillingNoticeBanner.tsx`)

- `const { data: session } = useSession();` y `if (session?.subscriptionRequired) return null;` antes
  de calcular el aviso.
- `PLANS_URL` se importa de `lib/subscription-gate.ts`, en vez de la constante local.

## Notas

- **Por qué no `/billing/subscription` en el guard.** Responde 403 al no principal (`requirePrincipal`).
  El ADR 0025 §6 corrigió el plan: el guard usa `/auth/me` y sirve para los dos casos.
- **Ventana de carga tras el login.** El login no trae `subscriptionRequired`, así que entre el login y
  la primera respuesta de `/auth/me` se ve `Loading` (CA 7). Es una sola petición, exenta y por índice.
- **Tenant suspendido con el plan vigente.** También sale `subscriptionRequired: true`. El principal va
  a Facturación con el modal abierto, como en los otros casos (ADR 0025, mismo bloqueo).
  `BillingPage` ya muestra `PendingReactivationNotice` cuando corresponde. Pagar no levanta la
  suspensión (HU-BILL-03), y por eso `useUnlockAfterPayment` no navega con `pendingReactivation`.
- **`APROBADO` ya activó.** `GET /billing/attempts/:reference` aplica la transacción del proveedor
  (`aplicarTransaccionProveedor`) antes de responder. Cuando la página ve `APROBADO`, la suscripción ya
  está activa y `/auth/me` responde `false`. El paso 3 de `useUnlockAfterPayment` cubre el caso raro en
  que no sea así.
- **Toaster.** Se mantiene en el mismo nodo del árbol (`AppShell`) para `locked` y `open`. Si
  `AppLayout` alternara entre dos componentes distintos, React lo desmontaría y el toast del pago se
  perdería al desbloquear.
- **Socket.** El shell bloqueado no llama a `getSocket()`, así que no se abre la conexión. Al pasar a
  `open`, `SessionEffects` la abre como hoy. El cierre sigue en `logout()`.
- **Tests existentes.** Los que montan `AppLayout`, `AppSidebar`, `NavUser` o `BillingReturnPage`
  necesitan el mock de `fetchMe` (o la caché sembrada con `subscriptionRequired: false`), y el de
  `useLogout` donde aplique. Los que crean su propio `QueryClient` no cambian.
- **Despliegue.** Las empresas en `prueba` sin plan quedan bloqueadas al desplegar la pila (plan 05 §5).
  Johan avisa a los clientes antes. No es una tarea de código.

## Verificación

- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint`.
- `pnpm --filter @sofiapp/web test`: suite completa, con los tests nuevos y los adaptados.
- `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test`: sin cambios, siguen en
  verde.
- `rg "'SUBSCRIPTION_REQUIRED'" apps/frontend/src` → solo en tests (el código importa la constante).
- Sin Playwright (memoria del proyecto: Johan verifica en el navegador). Casos a revisar en light y
  dark, escritorio y móvil:
  - principal sin plan;
  - principal con el plan vencido;
  - no principal con el plan vencido;
  - sidebar expandido y colapsado con el tooltip;
  - pago aprobado sin canal y con canal.
