# MOB-05 — Plan técnico

> El CÓMO de `spec.md`. Toca cuatro áreas: backend (dos features nuevos y retoques en `auth`, `users` y
> `notification`), paquetes compartidos, app móvil y web. Los nombres nuevos van en inglés y los
> textos de UI y los `AppError`, en español (regla 8). Los campos legados (`nombre`, `rolEmpresa`,
> `esPrincipal`, `tipo`, `mensaje`…) se leen tal cual y no se renombran.

## Archivos a crear / tocar

```
packages/
├── shared/
│   ├── package.json                                  # TOCAR — exports["./account"]
│   └── src/
│       ├── access-errors.ts                          # TOCAR — SESSION_REVOKED_CODE
│       ├── auth/index.ts                             # TOCAR — re-exporta SESSION_REVOKED_CODE
│       └── account/
│           ├── account.schemas.ts                    # NUEVO — esquemas Zod + tipos
│           └── index.ts                              # NUEVO
├── core/src/
│   ├── version.ts                                    # NUEVO — compareVersions, isBelowMinimum
│   ├── version.test.ts                               # NUEVO
│   └── index.ts                                      # TOCAR
└── api-client/src/
    ├── account.api.ts (+ .test.ts)                   # NUEVO — createAccountApi
    ├── app-config.api.ts (+ .test.ts)                # NUEVO — createAppConfigApi
    ├── access-events.ts                              # TOCAR — sessionEndedReason lee también `code`
    ├── bearer.transport.ts (+ .test.ts)              # TOCAR — reason con la respuesta del refresh
    └── index.ts                                      # TOCAR

apps/backend/
├── .env.example                                      # TOCAR — 3 variables
└── src/
    ├── app.ts                                        # TOCAR — monta /api/app y /api/account
    ├── config/env.ts                                 # TOCAR — MOBILE_MIN_APP_VERSION_IOS/ANDROID, SUPPORT_EMAIL, ACCOUNT_DELETION_URL
    ├── middlewares/authenticate-jwt.middleware.ts    # TOCAR — code SESSION_REVOKED
    ├── features/app-config/
    │   ├── app-config.types.ts                       # NUEVO
    │   ├── app-config.service.ts                     # NUEVO
    │   ├── app-config.controller.ts                  # NUEVO
    │   ├── app-config.routes.ts                      # NUEVO
    │   └── app-config.routes.test.ts                 # NUEVO
    ├── features/account/
    │   ├── account.types.ts                          # NUEVO
    │   ├── ai-consent.model.ts                       # NUEVO — colección ai_consents
    │   ├── deletion-request.model.ts                 # NUEVO — colección account_deletion_requests
    │   ├── account.validation.ts                     # NUEVO
    │   ├── account.service.ts                        # NUEVO
    │   ├── account.controller.ts                     # NUEVO
    │   ├── account.routes.ts                         # NUEVO
    │   ├── account.service.test.ts                   # NUEVO
    │   ├── account.routes.test.ts                    # NUEVO
    │   └── account.isolation.test.ts                 # NUEVO
    ├── features/users/
    │   ├── user.routes.ts / controller / validation  # TOCAR — GET /deletion-requests, PATCH /deletion-requests/:id/dismiss
    │   ├── user.service.ts                           # TOCAR — retirarUsuario completa la solicitud
    │   └── user.deletion-requests.test.ts            # NUEVO
    ├── features/notification/
    │   ├── notification.types.ts / model             # TOCAR — tipo nuevo, conversacionId opcional
    │   └── notification.service.test.ts              # TOCAR
    └── features/auth/
        ├── refresh-token.service.ts                  # TOCAR — code SESSION_REVOKED
        └── refresh-token.service.test.ts / mobile-auth.routes.test.ts  # TOCAR

apps/mobile/
├── package.json                                      # TOCAR — expo-secure-store, expo-application, expo-crypto, zustand, @tanstack/react-query
├── app.config.ts                                     # TOCAR — plugin expo-secure-store; extra.iosAppStoreId (null hasta MOB-09)
├── app/
│   ├── _layout.tsx                                   # TOCAR — QueryClientProvider, bootstrap, Stack.Protected
│   ├── index.tsx                                     # BORRAR — reemplazado por los grupos
│   ├── update-required.tsx                           # NUEVO
│   ├── access-unavailable.tsx                        # NUEVO
│   ├── (auth)/_layout.tsx, login.tsx                 # NUEVO
│   └── (app)/_layout.tsx, index.tsx, settings.tsx, ai-consent.tsx   # NUEVO
├── src/
│   ├── config/env.ts                                 # NUEVO — EXPO_PUBLIC_API_URL, falla claro si falta
│   ├── lib/api.ts                                    # NUEVO — transporte Bearer + APIs (único cliente)
│   ├── lib/query-client.ts                           # NUEVO — QueryClient + focusManager ↔ AppState
│   ├── session/
│   │   ├── secure-token-store.ts (+ test)            # NUEVO — TokenStore sobre expo-secure-store
│   │   ├── device-id.ts                              # NUEVO — uuid persistente (expo-crypto)
│   │   ├── session.store.ts (+ test)                 # NUEVO — Zustand: status, user
│   │   ├── bootstrap.ts (+ test)                     # NUEVO — config → refresh → me → consentimiento
│   │   └── use-me.ts                                 # NUEVO
│   ├── screens/
│   │   ├── login-screen.tsx (+ test)                 # NUEVO
│   │   ├── access-unavailable-screen.tsx (+ test)    # NUEVO
│   │   ├── update-required-screen.tsx (+ test)       # NUEVO
│   │   ├── ai-consent-screen.tsx (+ test)            # NUEVO
│   │   ├── inbox-placeholder-screen.tsx              # NUEVO — se reemplaza en MOB-06
│   │   └── settings-screen.tsx (+ test)              # NUEVO
│   ├── screens/showcase-screen.tsx (+ test)          # BORRAR — muestra de MOB-04
│   └── components/ui/input.tsx, label.tsx, alert-dialog.tsx   # NUEVO — vía CLI de react-native-reusables
└── .maestro/login-logout.yaml                        # NUEVO

apps/frontend/src/
├── features/notifications/…                          # TOCAR — render y destino del tipo nuevo
└── features/users/…                                  # TOCAR — sección «Solicitudes de eliminación» + api/hooks

docs/
├── data-model.md                                     # TOCAR — ai_consents, account_deletion_requests, notifications.tipo
├── api-contract.md                                   # TOCAR — endpoints nuevos y code SESSION_REVOKED
├── plans/02-movil.md                                 # TOCAR — §7.1 cerrada; casillas de §4 (borrado, IA, 5.1.2)
├── plans/07-app-movil.md                             # TOCAR — §7 pregunta MOB-05 cerrada
└── ../apps/mobile/CLAUDE.md                          # TOCAR — estado; §4 suma SESSION_REVOKED
```

## Contratos

### Compartido (`@sofiapp/shared/account`)

```ts
/** Bump when the AI disclosure text changes: users must accept again (D4). */
export const AI_DISCLOSURE_VERSION = '2026-12-10' as const;

export const aiConsentBodySchema = z
  .object({
    textVersion: z.string().min(1).max(32),
    platform: z.enum(MOBILE_PLATFORMS),
    appVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  })
  .strict();
export type AiConsentRequest = z.infer<typeof aiConsentBodySchema>;

export interface IAiConsentStatus {
  currentVersion: string;
  acceptedVersion: string | null; // latest accepted by this user
  acceptedAt: string | null;      // ISO
}

export const DELETION_REQUEST_STATUSES = ['pending', 'completed', 'dismissed'] as const;
export type DeletionRequestStatus = (typeof DELETION_REQUEST_STATUSES)[number];

export interface IDeletionRequest {
  id: string;
  status: DeletionRequestStatus;
  requestedAt: string;
}

/** Admin view (web). Legacy names stay in the user fields. */
export interface IDeletionRequestListItem extends IDeletionRequest {
  userId: string;
  userName: string;
  userEmail: string;
  companyRole: CompanyRole | null;
}

export interface IAppConfig {
  minAppVersion: Record<MobilePlatform, string>;
  supportEmail: string | null;
  /** `LEGAL_PRIVACY_URL` (already used by billing acceptances). */
  privacyPolicyUrl: string;
  /** Public deletion page on the landing (D3); null hides the link. */
  accountDeletionUrl: string | null;
}
```

`access-errors.ts`: `export const SESSION_REVOKED_CODE = 'SESSION_REVOKED' as const;` (no entra en
`AccessErrorCode`, que sigue siendo el de 402). Solo se re-exporta desde `./auth` y `./account`,
nunca desde la raíz (la raíz exporta billing).

### Core

```ts
/** Semver `major.minor.patch` only; negative, zero or positive like `Array.sort`. */
export function compareVersions(a: string, b: string): number;
/** False on malformed input: a bad config must never lock users out (criterion 10). */
export function isBelowMinimum(installed: string, minimum: string): boolean;
```

### api-client

```ts
export interface AccountApi {
  getAiConsent(): Promise<IAiConsentStatus>;                  // GET  /account/ai-consent
  acceptAiConsent(dto: AiConsentRequest): Promise<IAiConsentStatus>; // POST /account/ai-consent
  getDeletionRequest(): Promise<IDeletionRequest | null>;     // GET  /account/deletion-request
  requestDeletion(): Promise<IDeletionRequest>;               // POST /account/deletion-request
}
export interface AppConfigApi {
  get(): Promise<IAppConfig>;                                 // GET /app/config (authenticated: false)
}
```

Listado y descarte para la web: `listDeletionRequests()` y `dismissDeletionRequest(id)` en el `api.ts`
del feature `users` de la web (no entran a `api-client` porque el móvil no los usa).

**Transporte (D6).** `sessionEndedReason(data)` devuelve `'revoked'` si `data.code ===
SESSION_REVOKED_CODE` o si el mensaje es «Sesión revocada.» (compatibilidad). En `bearer.transport`,
cuando el refresh falla con 401/400, el `reason` se calcula con la respuesta **del refresh** si trae
código y, si no, con la de la petición original. Sin cambios de forma en `AccessEvent`.

### Backend

**Variables (`config/env.ts`):**

```ts
MOBILE_MIN_APP_VERSION_IOS: z.string().regex(SEMVER).default('0.0.0'),
MOBILE_MIN_APP_VERSION_ANDROID: z.string().regex(SEMVER).default('0.0.0'),
SUPPORT_EMAIL: z.string().email().optional(),
ACCOUNT_DELETION_URL: z.string().url().optional(), // https://sofiapp.co/eliminar-cuenta once published
// privacyPolicyUrl reuses the existing LEGAL_PRIVACY_URL
```

**Modelos (tenant-scoped, acceso solo por `*Scoped`):**

```ts
// ai_consents
{ tenantId: ObjectId (req, index), userId: ObjectId (req), textVersion: string,
  acceptedAt: Date, platform: 'ios' | 'android', appVersion: string }
index { tenantId: 1, userId: 1, textVersion: 1 } unique
index { tenantId: 1, userId: 1, acceptedAt: -1 }

// account_deletion_requests
{ tenantId: ObjectId (req, index), userId: ObjectId (req), status: 'pending' | 'completed' | 'dismissed',
  requestedAt: Date, source: 'mobile', resolvedAt: Date | null, resolvedBy: ObjectId | null }
index { tenantId: 1, userId: 1 } unique, partialFilterExpression { status: 'pending' }  // one pending per user
index { tenantId: 1, status: 1, requestedAt: -1 }
```

**Notificaciones:** `NotificationTipo = 'handoff' | 'assignment' | 'account_deletion_request'`.
`conversacionId` pasa a `Types.ObjectId | null` (`required` solo para los dos tipos de conversación,
lo valida el service). Para el tipo nuevo: `clienteResumen` = nombre del solicitante, `actorId` =
solicitante, `mensaje` = «{nombre} solicitó eliminar su cuenta.». `toNotificationResponse` devuelve
`conversacionId: string | null` (la web se ajusta en el mismo cambio).

**Endpoints:**

| Método y ruta | Middlewares | Respuesta |
|---|---|---|
| `GET /api/app/config` | ninguno (público, antes del login) | `200 IAppConfig` |
| `GET /api/account/ai-consent` | `authenticateJWT, requireTenant, requireCurrentSubscription, authorize(['admin'])` | `200 IAiConsentStatus` |
| `POST /api/account/ai-consent` | ídem + `validate(aiConsentSchema)` | `200 IAiConsentStatus`; versión distinta de la vigente → `409`; repetir es idempotente (upsert) |
| `GET /api/account/deletion-request` | `authenticateJWT, requireTenant, requireCurrentSubscription, authorize(['admin'])` | `200 IDeletionRequest \| null` (la pendiente) |
| `POST /api/account/deletion-request` | ídem (D9) | `201` nueva / `200` si ya había pendiente; principal → `403` |
| `GET /api/users/deletion-requests` | `authenticateJWT, requireTenant, requireCurrentSubscription, ...soloAdministrador` | `200 IDeletionRequestListItem[]` (pendientes) |
| `PATCH /api/users/deletion-requests/:id/dismiss` | ídem + `validate` (`id` ObjectId) | `200 IDeletionRequest`; no pendiente o de otro tenant → `404` |

Las dos rutas de `users` piden `rolEmpresa: 'administrador'` (`soloAdministrador`), no el `gestion` de
AUTH-03, que incluye al coordinador. Son los administradores quienes reciben la notificación y pueden
eliminar a cualquiera; el coordinador solo gestiona su equipo. Ajustado al implementar. `tenantId` y `userId` salen de `req.user!` siempre; ninguna ruta recibe `userId` en
el cuerpo.

**Service (`account.service.ts`):**

- `getAiConsentStatus(tenantId, userId)`, `acceptAiConsent(tenantId, userId, dto)`: si
  `dto.textVersion !== AI_DISCLOSURE_VERSION` → `AppError('El aviso de IA cambió. Vuelve a leerlo.',
  409)`; `findOneAndUpdateScoped(..., { upsert: true })`.
- `getPendingDeletionRequest(tenantId, userId)`.
- `requestAccountDeletion(tenantId, userId)`: carga al usuario con `findByIdScoped`; si `esPrincipal` →
  `AppError(principalMessage(supportEmail), 403)`. Si ya hay pendiente, la devuelve (`created: false`).
  Si no, la crea (un `11000` concurrente se resuelve releyendo), luego `recordAuditEvent('account.deletion_requested')`
  y `notifyDeletionRequest` (administradores activos con `rolEmpresa: 'administrador'` + principal,
  sin duplicados, con `createNotification`; nunca lanza).
- `completeDeletionRequests(tenantId, userId, actorId, session)`: lo llama `retirarUsuario` en modo
  `eliminar`, dentro de su transacción.
- `listPendingDeletionRequests(tenantId)`, `dismissDeletionRequest(tenantId, actorId, id)`: en `users`,
  porque es gestión de usuarios; reutilizan el modelo de `account`.

**Refresh (D6).** En `rotateRefreshToken`: si el token es conocido, no está usado y tiene
`revokedAt` → `AppError(INVALID_SESSION, 401, { code: SESSION_REVOKED_CODE })`. En
`assertRefreshAccess`, un usuario inactivo o eliminado devuelve el mismo código. Los casos de
reutilización (`usedAt`), token desconocido, vencido o mal firmado no cambian. `authenticateJWT`
responde `{ message: 'Sesión revocada.', code: 'SESSION_REVOKED' }`.

No hay jobs de BullMQ: todo es una escritura corta y una notificación.

### Móvil

**Sesión (Zustand, `session.store.ts`):**

```ts
type SessionStatus =
  | 'booting' | 'offline' | 'update-required' | 'signed-out'
  | 'access-unavailable' | 'needs-ai-consent' | 'signed-in';
interface SessionState {
  status: SessionStatus;
  user: ISessionUser | null;
  signIn(response: IMobileLoginResponse): Promise<void>;
  signOut(): Promise<void>;       // mobileLogout(refresh) best effort → tokenStore.clear() → queryClient.clear()
  markAccessUnavailable(): void;
  markConsentAccepted(): void;
}
```

**`SecureTokenStore`.** El access token en una variable del módulo y el refresh en
`SecureStore.setItemAsync('sofiapp.refreshToken', …, { keychainAccessible: AFTER_FIRST_UNLOCK })`.
`clear()` borra ambos. `device-id.ts` genera `Crypto.randomUUID()` una sola vez y lo guarda en
`sofiapp.deviceId`; el logout no lo borra.

**`onAccessEvent`** (en `lib/api.ts`): `access-unavailable` → `markAccessUnavailable()`;
`session-ended` con `reason: 'revoked'` → `markAccessUnavailable()`; con `'expired'` → `status:
'signed-out'`.

**Bootstrap (`bootstrap.ts`), una vez por arranque:**

1. `appConfigApi.get()` (timeout corto, error ignorado) → `isBelowMinimum(Application.nativeApplicationVersion,
   config.minAppVersion[Platform.OS])` → `update-required`.
2. Sin refresh en secure store → `signed-out`.
3. `authApi.me()` (el transporte renueva solo con el 401) → si `rol !== 'admin' || !tenantId` →
   `signOut()`; si `subscriptionRequired` → `access-unavailable`.
4. `accountApi.getAiConsent()` → `acceptedVersion !== currentVersion` → `needs-ai-consent`; si no,
   `signed-in`.
5. Error de red (`ApiError.status === 0`) → `offline` con «Reintentar» (vuelve a correr el bootstrap).

El mismo paso 3–4 corre después del login.

**Rutas (`app/_layout.tsx`):**

```tsx
<Stack screenOptions={{ headerShown: false }}>
  <Stack.Protected guard={status === 'update-required'}><Stack.Screen name="update-required" /></Stack.Protected>
  <Stack.Protected guard={status === 'access-unavailable'}><Stack.Screen name="access-unavailable" /></Stack.Protected>
  <Stack.Protected guard={status === 'signed-out'}><Stack.Screen name="(auth)" /></Stack.Protected>
  <Stack.Protected guard={status === 'signed-in' || status === 'needs-ai-consent'}><Stack.Screen name="(app)" /></Stack.Protected>
</Stack>
```

`(app)/_layout.tsx` redirige a `ai-consent` mientras `status === 'needs-ai-consent'`; la bandeja y
ajustes quedan detrás. `booting` y `offline` se resuelven con el splash (`expo-splash-screen` hasta
que el bootstrap termine) y una vista de reintento. Todos los roles de empresa ven lo mismo en esta
spec (ADR 0027 D9).

**Pantallas (react-native-reusables + tokens; textos finales):**

| Pantalla | Contenido |
|---|---|
| Login | «Inicia sesión», Email, Contraseña (mostrar/ocultar con `accessibilityLabel`), «Entrar». Valida con `mobileLoginBodySchema.pick({ email: true, password: true })`; errores en español en la pantalla. Envía `deviceId` y `platform`. |
| Acceso no disponible | «Tu acceso no está disponible. Contacta al administrador de tu empresa.» + «Cerrar sesión». Nada más. |
| Actualizar | «Actualiza la app» / «Hay una versión nueva de SofiApp. Actualízala para seguir trabajando.» + «Ir a la tienda» (`Linking.openURL`: Android `market://details?id=${Application.applicationId}`; iOS `itms-apps://apps.apple.com/app/id${iosAppStoreId}`; si falta el id, el botón no se muestra). |
| Aviso de IA | Título «Cómo usamos la inteligencia artificial». Qué datos (mensajes de tus contactos, nombre y teléfono del contacto, historial de la conversación), a quién (Google Gemini, proveedor externo), para qué (sugerir y redactar respuestas, clasificar leads) y que no se usa para publicidad. Botones «Aceptar y continuar» y «Cerrar sesión». La versión que se envía es `AI_DISCLOSURE_VERSION`. |
| Bandeja (destino) | Estado vacío «Tu bandeja llega pronto» + acceso a Ajustes. |
| Ajustes | Nombre, email, rol. «Eliminar cuenta» → `AlertDialog` «¿Eliminar tu cuenta?» / «Un administrador de tu empresa revisará la solicitud. Las conversaciones y los contactos se quedan en la empresa.» → «Solicitar eliminación». Si hay pendiente: «Solicitud enviada el {fecha}». Principal: texto de D1 y sin botón. Enlaces «Política de privacidad» y «Cómo se eliminan los datos» (`Linking.openURL` con las URL de `/app/config`; ocultos si faltan). «Cerrar sesión». |

### Web

- Notificaciones: el tipo `account_deletion_request` navega a `/settings/users` (no a una conversación).
- `/settings/users`: tarjeta «Solicitudes de eliminación» (visible solo si hay pendientes) con nombre,
  email, rol y fecha; «Eliminar usuario» abre el diálogo de AUTH-05 que ya existe; «Descartar» con
  confirmación. shadcn/ui, light y dark.

## Notas

- **Página de borrado fuera del repo (D3).** Vive en la landing `sofiapp.co` (otro proyecto). Aquí
  solo se configura su URL (`ACCOUNT_DELETION_URL`). Su contenido mínimo está en el `spec.md`.
- **Regla 2.** Ninguna ruta nueva lee `tenantId` ni `userId` de body, params o query. `GET
  /api/app/config` no toca datos de tenants.
- **AUTH-05 manda.** El borrado real lo hace siempre `deleteTenantUser`, con sus validaciones (último
  administrador, equipo, conversaciones asignadas). La solicitud solo informa.
- **Notificación best-effort.** `createNotification` nunca lanza: si falla, la solicitud igual queda y
  aparece en la lista.
- **`conversacionId` opcional** cambia el contrato de `INotificationResponse`; la web (único
  consumidor) se ajusta en el mismo cambio.
- **Anti-billing.** Los textos nuevos del móvil no dicen «plan», «pago», «suscripción», «renovar» ni
  «web». El lint de MOB-04 lo comprueba.
- **Expo.** `expo-secure-store` necesita su plugin en `app.config.ts` y un dev build nuevo
  (`expo prebuild --clean`). En Jest se mockean `expo-secure-store`, `expo-application` y `expo-crypto`.
- **Diseño.** Al implementar las pantallas se invocan `emil-design-eng`, `impeccable:impeccable` y
  `frontend-design:frontend-design` (regla 7; `apps/mobile/CLAUDE.md` §2).

## Verificación

```bash
pnpm --filter @sofiapp/shared build
pnpm --filter @sofiapp/core test lint
pnpm --filter @sofiapp/api-client test lint
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
pnpm turbo run typecheck lint test --filter @sofiapp/mobile
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test
```

Manual en el emulador de Android (dev build nuevo): login → aviso de IA → bandeja; cerrar y reabrir
(restaura la sesión); desactivar al usuario desde la web (acceso no disponible al reabrir); subir
`MOBILE_MIN_APP_VERSION_ANDROID` (pantalla de actualización); solicitar el borrado (notificación y lista
en la web); logout. Maestro: `maestro test apps/mobile/.maestro/login-logout.yaml`.
