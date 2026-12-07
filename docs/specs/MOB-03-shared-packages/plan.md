# MOB-03 — Plan técnico

> El CÓMO de `spec.md`. No es un feature de backend con 6 archivos: son dos paquetes nuevos del
> monorepo, una subruta en `shared` y la migración de auth y sesión de la web. Código en inglés
> (regla 8); textos de UI y mensajes en español.

## Archivos a crear / tocar

```
pnpm-workspace.yaml                                # TOCAR — catalog: react, react-dom, @types/react, @tanstack/react-query
turbo.json                                         # (sin cambio: build/typecheck/test ya dependen de ^build)
packages/
├── shared/
│   ├── package.json                               # TOCAR — exports "./auth" y "./groups", dependencia zod (misma versión que el backend)
│   └── src/auth/
│       ├── index.ts                               # NUEVO — subruta @sofiapp/shared/auth
│       ├── roles.ts                               # NUEVO — USER_ROLES, COMPANY_ROLES, UserRole, CompanyRole
│       └── auth.schemas.ts                        # NUEVO — esquemas Zod + DTOs inferidos + ISessionUser
├── core/
│   ├── package.json                               # NUEVO — @sofiapp/core (build tsc, test vitest)
│   ├── tsconfig.json                              # NUEVO — lib ES2022, types: [], excluye tests
│   ├── vitest.config.ts                           # NUEVO
│   └── src/
│       ├── index.ts                               # NUEVO
│       ├── roles.ts (+ .test.ts)                  # NUEVO — de apps/frontend/src/lib/roles.ts
│       ├── format.ts (+ .test.ts)                 # NUEVO — de lib/format.ts
│       ├── currency.ts (+ .test.ts)               # NUEVO — de lib/currency.ts
│       ├── agenda.ts (+ .test.ts)                 # NUEVO — de lib/agenda.ts (+ su test)
│       └── user-groups.ts (+ .test.ts)            # NUEVO — de lib/grupos-usuarios.ts
└── api-client/
    ├── package.json                               # NUEVO — @sofiapp/api-client
    ├── tsconfig.json · vitest.config.ts           # NUEVO
    └── src/
        ├── index.ts                               # NUEVO
        ├── platform.d.ts                          # NUEVO — tipos mínimos de fetch/AbortController/setTimeout
        ├── errors.ts                              # NUEVO — ApiError, isApiError, apiErrorMessage
        ├── access-events.ts                       # NUEVO — AccessEvent, detección desde una respuesta
        ├── transport.ts                           # NUEVO — HttpTransport, HttpRequest, ejecución común (fetch + timeout)
        ├── cookie-csrf.transport.ts (+ .test.ts)  # NUEVO
        ├── bearer.transport.ts (+ .test.ts)       # NUEVO — TokenStore, refresh en vuelo único
        └── auth.api.ts (+ .test.ts)               # NUEVO — createAuthApi(transport)
scripts/check-shared-packages.mjs                  # NUEVO — control de plataforma y de billing (core, api-client)
apps/backend/
├── package.json                                   # (sin cambio: ya depende de @sofiapp/shared)
└── src/features/auth/
    ├── auth.validation.ts                         # TOCAR — compone los esquemas de shared/auth
    └── auth.types.ts                              # TOCAR — DTOs desde shared/auth (UserRol/RolEmpresa por alias)
apps/frontend/
├── package.json                                   # TOCAR — @sofiapp/core, @sofiapp/api-client, catalog:
└── src/
    ├── api/auth-client.ts                         # NUEVO — transporte cookie + createAuthApi + onAccessEvent
    ├── api/apiClient.ts                           # (sin cambio de lógica; sigue para lo no migrado)
    ├── features/auth/api.ts                       # TOCAR — delega en authApi
    ├── features/auth/LoginPage.tsx                # TOCAR — mensaje de error con ApiError
    ├── features/users/api.ts                      # TOCAR — changeOwnPassword por authApi
    ├── features/users/hooks/useManageUsers.ts     # TOCAR — motivoError acepta ApiError
    ├── stores/authStore.ts                        # TOCAR — UserRol/RolEmpresa desde shared/auth
    ├── lib/{roles,format,currency,agenda,grupos-usuarios}.ts  # BORRAR (+ agenda.test.ts)
    └── **/*.ts(x)                                 # TOCAR — importaciones a @sofiapp/core (≈100 archivos)
apps/frontend/CLAUDE.md                            # TOCAR — cliente HTTP: api-client para lo extraído, apiClient para lo demás
apps/mobile/CLAUDE.md                              # TOCAR — §6 guía de extracción paso a paso
docs/architecture.md                               # TOCAR — paquetes core y api-client ya existen
```

## Contratos

### `@sofiapp/shared/auth`

```ts
export const USER_ROLES = ['superadmin', 'admin'] as const;            // valores legados
export const COMPANY_ROLES = ['administrador', 'coordinador', 'asesor'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export type CompanyRole = (typeof COMPANY_ROLES)[number];
export const MOBILE_PLATFORMS = ['ios', 'android'] as const;

export const loginBodySchema         // { email, password }
export const mobileLoginBodySchema   // .strict() { email, password ≤128, deviceId uuid, platform }
export const refreshTokenBodySchema  // .strict() { refreshToken ≤4096 }
export const changeOwnPasswordBodySchema // .strict() { actual, nueva ≥8 } con los mensajes actuales
export type LoginRequest = z.infer<typeof loginBodySchema>;           // y uno por esquema
export interface ISessionUser { sub; nombre; email; rol: UserRole; rolEmpresa?: CompanyRole; tenantId: string | null; esPrincipal; puedeGestionarAdministradores }
export interface IMobileTokens { accessToken; refreshToken; accessTokenExpiresIn }
export interface IMobileLoginResponse extends IMobileTokens { user: ISessionUser }
```

`package.json` de `shared`: `exports: { ".": …, "./auth": { import: "./dist/auth/index.js", types: "./dist/auth/index.d.ts" } }`
y `dependencies: { zod: "^3.24.0" }` (la del backend: una sola instancia de Zod).

El backend: `loginSchema = z.object({ body: loginBodySchema, params: empty, query: empty })`, etc.
`UserRol`/`RolEmpresa` del backend pasan a ser alias de `UserRole`/`CompanyRole` (sin renombrar los
usos legados).

### `@sofiapp/core` — exports (español → inglés)

| Antes (`apps/frontend/src/lib`) | Después (`@sofiapp/core`) |
|---|---|
| `ROL_LABEL`, `ROL_EMPRESA_LABEL`, `ROLES_EMPRESA` | `USER_ROLE_LABEL`, `COMPANY_ROLE_LABEL`, `COMPANY_ROLES` (de shared) |
| `roleLabel`, `nombreConRol`, `tieneRolEmpresa` | `roleLabel`, `nameWithRole`, `hasCompanyRole` |
| `ROLES_DATOS_SENSIBLES`, `ROLES_REPORTES`, `ROLES_GESTION_USUARIOS`, `ROLES_CONFIGURACION` | `SENSITIVE_DATA_ROLES`, `REPORTS_ROLES`, `USER_MANAGEMENT_ROLES`, `SETTINGS_ROLES` |
| `puedeVerDatosSensibles`, `puedeVerReportes`, `puedeGestionarUsuarios`, `puedeConfigurar` | `canSeeSensitiveData`, `canSeeReports`, `canManageUsers`, `canConfigure` |
| `esAdministrador`, `esCoordinador`, `MOTIVO_DATOS_SENSIBLES` | `isAdministrator`, `isCoordinator`, `SENSITIVE_DATA_REASON` |
| `gestionaAdministradores`, `puedeConcederPermisoAdmin`, `rolesQuePuedeCrear` | `managesAdministrators`, `canGrantAdminPermission`, `creatableRoles` |
| `formatEntero`, `formatPorcentaje`, `formatHoraCorta` | `formatInteger`, `formatPercent`, `formatShortTime` |
| `formatCurrency`, `formatNumber`, `Currency` | iguales |
| `zonaDelNavegador`, `aDiaCivil`, `deDiaCivil`, `estaVencido`, `etiquetaDia`, `etiquetaProgramacion` | `deviceTimeZone`, `toCivilDay`, `fromCivilDay`, `isOverdue`, `dayLabel`, `scheduleLabel` |
| `agruparPorRol`, `describirDestino`, `opcionesDeGrupo`, `miembrosDe`, `grupoParaBackend` | `groupByRole`, `describeAssignmentTarget`, `groupOptions`, `membersOf`, `groupForBackend` |
| `SeccionUsuarios`, `OpcionGrupo`, `FiltroRolUsuario` | `UserSection`, `GroupOption`, `UserRoleFilter` |

`user-groups.ts` deja de depender de `UserDTO` de la web: es genérico sobre
`TUser extends IGroupableUser` (`{ id; nombre; activo; rolEmpresa?; esPrincipal?; coordinadorId? }`,
campos legados del API). Los textos («Administradores», «Sin calcular», «Tu usuario no tiene acceso a
este dato.») no cambian. `deviceTimeZone()` sigue usando `Intl` (sin DOM).

### `@sofiapp/api-client`

```ts
export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;                    // relativo a la base, sin '/api': '/auth/me'
  body?: unknown;
  /** false = no adjunta credenciales de sesión ni dispara refresh (login, refresh). */
  authenticated?: boolean;         // default true
}
export interface HttpTransport { request<T>(req: HttpRequest): Promise<T> }

export type AccessEvent =
  | { type: 'session-ended'; reason: 'expired' | 'revoked' }
  | { type: 'access-unavailable'; code: AccessErrorCode };        // TENANT_SUSPENDED

export interface ApiError extends Error { name: 'ApiError'; status: number; code?: string; data: unknown }
export function isApiError(e: unknown): e is ApiError;
export function apiErrorMessage(e: unknown, fallback: string): string;

interface BaseTransportOptions {
  baseUrl: string;                 // la web: API_BASE_URL; el móvil: su URL del API
  fetch: FetchLike;
  onAccessEvent?: (e: AccessEvent) => void;
  timeoutMs?: number;              // 10_000, igual que apiClient
}
export function createCookieCsrfTransport(o: BaseTransportOptions & { readCsrfToken: () => string | null }): HttpTransport;

export interface TokenStore {
  getAccessToken(): string | null;                 // en memoria
  getRefreshToken(): Promise<string | null>;       // secure store en el móvil
  setTokens(t: IMobileTokens): Promise<void>;
  clear(): Promise<void>;
}
export function createBearerTransport(o: BaseTransportOptions & { tokenStore: TokenStore }): HttpTransport;

export function createAuthApi(t: HttpTransport): {
  login(dto: LoginRequest): Promise<ISessionUser>;                   // web (cookie)
  me(): Promise<ISessionUser>;
  logout(): Promise<void>;
  changeOwnPassword(dto: ChangeOwnPasswordRequest): Promise<void>;
  mobileLogin(dto: MobileLoginRequest): Promise<IMobileLoginResponse>; // authenticated: false
  mobileLogout(refreshToken: string): Promise<void>;                   // authenticated: false
};
```

`ApiError` se crea con una función fábrica (estilo funcional del repo) sobre `Error`.

**`CookieCsrfTransport`:** `credentials: 'include'`; en `POST/PUT/PATCH/DELETE` agrega
`X-CSRF-Token` si `readCsrfToken()` devuelve valor. `401` en una petición autenticada →
`session-ended` (la web decide si cierra sesión según su estado, como hoy).

**`BearerTransport`:**
1. Si hay un refresh en curso, espera a que termine antes de enviar.
2. Envía con `Authorization: Bearer <access>` (si `authenticated !== false`).
3. `401` → `refreshOnce()`: una sola promesa compartida que lee el refresh token, llama a
   `POST /auth/mobile/refresh` sin credenciales, guarda el par con `setTokens` y se limpia al acabar.
   Éxito → reintenta la petición **una** vez. Fallo → `clear()`, `session-ended`, `ApiError` 401.
4. El refresh y `mobileLogin` nunca pasan por el paso 3.

**Ambos:** `403` con `code: 'TENANT_SUSPENDED'` → `access-unavailable`. Timeout con
`AbortController` + `setTimeout`. Respuesta `204` → `undefined`. Error → `ApiError` con el
`message` del cuerpo (o uno genérico en español si no viene).

### Web (`apps/frontend/src/api/auth-client.ts`)

```ts
export const authTransport = createCookieCsrfTransport({
  baseUrl: API_BASE_URL,
  fetch: (...a) => fetch(...a),
  readCsrfToken: () => getCookie('csrfToken'),
  onAccessEvent: (e) => {
    // Igual que el interceptor de apiClient: solo con sesión activa (sin bucle con el /me del arranque).
    if (e.type === 'session-ended' && useAuthStore.getState().status === 'authenticated') useAuthStore.getState().logout();
  },
});
export const authApi = createAuthApi(authTransport);
```

`getCookie` se mueve de `apiClient.ts` a un helper compartido de la web. `features/auth/api.ts`
mantiene sus firmas (`login`, `fetchMe`, `logout`) delegando en `authApi`, así los componentes no
cambian. `LoginPage` y `motivoError` usan `apiErrorMessage` y siguen aceptando errores de axios.

### Catálogo de pnpm

```yaml
catalog:
  react: ^19.0.0
  react-dom: ^19.0.0
  '@types/react': <la actual de la web>
  '@tanstack/react-query': ^5.62.0
```

### Control de paquetes (`scripts/check-shared-packages.mjs`)

Recorre `packages/core/src` y `packages/api-client/src` (sin tests) y falla si encuentra
`document.`, `window.`, `localStorage`, `from 'react-native'`, `from 'expo`, `billing` o un import
de la raíz `'@sofiapp/shared'`. Se ejecuta como parte del `lint` de ambos paquetes.

## Notas

- **Diff grande pero mecánico** en la web (≈100 importaciones). `tsc --noEmit` de la web es la red:
  cualquier nombre que falte rompe el build.
- **`Intl` en Hermes:** `core` usa `Intl.NumberFormat` y `Intl.DateTimeFormat`. La web no cambia;
  MOB-04 debe comprobar que el motor de React Native los soporta con `es-CO`.
- **Dos clientes en la web temporalmente:** `apiClient` (axios) para lo no extraído y `authTransport`
  para auth y sesión. `apps/frontend/CLAUDE.md` lo explica; la regla «un solo cliente» se cumple por
  feature.
- **Sin `tenantId` en ninguna petición** de los paquetes (regla 2).
- Si `zod` del backend y de `shared` divergen, Zod podría duplicarse: se fija la misma versión.
- **Desviación (implementación):** `user-groups.ts` necesita el parser de grupos de
  `destino-usuarios.ts`, que solo se exportaba por la raíz de `shared` (y la raíz exporta billing).
  Se añadió la subruta `@sofiapp/shared/groups`; el control de paquetes permite `/auth` y `/groups`
  y sigue prohibiendo la raíz.
- **Nombres:** la convivencia en la web se llama `authApi` (`src/api/auth-client.ts`), no
  `authTransport`; el transporte queda privado a ese archivo.

## Verificación

```
pnpm --filter @sofiapp/shared build
pnpm --filter @sofiapp/core build && pnpm --filter @sofiapp/core test && pnpm --filter @sofiapp/core lint
pnpm --filter @sofiapp/api-client build && pnpm --filter @sofiapp/api-client test && pnpm --filter @sofiapp/api-client lint
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test
pnpm --filter @sofiapp/api typecheck && pnpm --filter @sofiapp/api test
pnpm why react
```

Prueba manual en la web: login, recarga con sesión, cambio de contraseña con la actual errónea y
correcta, logout y expiración de sesión (borrar la cookie y navegar).
