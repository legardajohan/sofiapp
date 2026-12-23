# MOB-10 — Plan técnico

> El CÓMO de `spec.md`. Rama `feat/MOB-10`, creada desde `origin/mobile` (con MOB-08 fusionado,
> PR #74); el PR va hacia `mobile`.

## Archivos a crear / tocar

### Repo (pendiente de MOB-08)

| Archivo | Cambio |
|---|---|
| `apps/mobile/CLAUDE.md` | §2.6: orden de skills (sistema existente → skills de Expo → criterio visual), tabla de decisiones frente a las skills de Expo, `expo-animation` en lugar de `emil-design-eng`. Se commitea tal cual quedó |
| `.claude/settings.json` | `enabledPlugins: { "expo@claude-plugins-official": true }` (instalación del plugin para el proyecto) |

### Paquetes compartidos

| Archivo | Cambio |
|---|---|
| `packages/shared/src/notifications/notifications.types.ts` (nuevo) | `NOTIFICATION_TYPES`, `NotificationType` (`'handoff' \| 'assignment' \| 'account_deletion_request'`), `NotificationDTO` (campos legados: `tipo`, `conversacionId`, `clienteResumen`, `actorId`, `actorNombre`, `mensaje`, `leidaAt`, `createdAt`), `UnreadNotificationsDTO { count }`, `RealtimeNotificationEvent` |
| `packages/shared/src/notifications/notifications.schemas.ts` (nuevo) | `listNotificationsQuerySchema` (`page` ≥ 1, `limit` 1–50, defaults 1 y 20) |
| `packages/shared/src/notifications/index.ts` + `package.json` `exports["./notifications"]` | Subruta nueva (nunca la raíz) |
| `packages/shared/src/auth/auth.schemas.ts` + `index.ts` | `PASSWORD_MIN_LENGTH = 8` (lo usa `changeOwnPasswordBodySchema`); `mobileChangePasswordBodySchema = changeOwnPasswordBodySchema.extend({ deviceId: uuid, platform: MOBILE_PLATFORMS })` estricto; `MobileChangePasswordRequest` |
| `packages/core/src/relative-time.ts` (nuevo) + test | `formatRelativeTime(iso, now)`: el `haceRelativo` de la web («Ahora», «Hace 5 min», «Ayer», …) |
| `packages/core/src/password.ts` (nuevo) + test | `validatePasswordChange({ actual, nueva, confirmacion })` → `{ actual, nueva, confirmacion }` con el texto de error o `null` (reglas del diálogo de la web) |
| `packages/core/src/activity.ts` (nuevo) | `ACTIVITY_HEARTBEAT_MS = 60_000`, `ACTIVITY_IDLE_MS = 300_000` |
| `packages/core/src/index.ts` | Exporta lo anterior |
| `packages/api-client/src/notifications.api.ts` (nuevo) + test | `createNotificationsApi(transport)`: `list(page, limit)`, `unreadCount()`, `markRead(id)`, `markAllRead()` |
| `packages/api-client/src/notifications.keys.ts` (nuevo) | `notificationsKeys`: `all ['notifications']`, `list(page, limit)`, `infinite(limit)`, `unreadCount ['notifications','unread-count']` (mismas claves que hoy usa la web) |
| `packages/api-client/src/notifications.hooks.ts` (nuevo) + test | `createNotificationsHooks(api)`: `useNotifications(page, limit)` (web), `useInfiniteNotifications(limit)` (móvil), `useUnreadCount()`, `useMarkNotificationRead()`, `useMarkAllNotificationsRead()`; `invalidateNotifications(queryClient)` |
| `packages/api-client/src/activity.api.ts` (nuevo) + test | `createActivityApi(transport)`: `heartbeat()` → `POST /activity/heartbeat` sin cuerpo |
| `packages/api-client/src/auth.api.ts` | `mobileChangePassword(dto)` → `POST /auth/mobile/password` → `IMobileTokens` |
| `packages/api-client/src/index.ts` | Exporta lo anterior |

### Backend

| Archivo | Cambio |
|---|---|
| `features/notification/notification.types.ts` | `NotificationTipo` e `INotificationResponse` pasan a ser alias de `NotificationType` y `NotificationDTO` de shared |
| `features/notification/notification.validation.ts` | `listNotificationsSchema` compone `listNotificationsQuerySchema`; nuevo `unreadCountSchema` vacío |
| `features/notification/notification.routes.ts` | `GET /unread-count` gana `validate(unreadCountSchema)` (hoy es la única ruta del feature sin `validate`). Como todo `z.object({})` del proyecto, lo que llegue en la query se descarta en silencio |
| `realtime/realtime.types.ts` | El evento `notification:new` usa `RealtimeNotificationEvent` de shared |
| `features/auth/auth.validation.ts` | `mobileChangePasswordSchema` (compone el body de shared) |
| `features/auth/auth.service.ts` | Se extrae `applyOwnPasswordChange(tenantId, sub, actual, nueva)` (verificar, hashear, revocar en transacción, auditar, avisar a los sockets) y lo usan `changeOwnPassword` (web, igual que hoy) y `changeOwnPasswordMobile(tenantId, sub, dto)`, que además emite un refresh token para `deviceId`/`platform` y un access token con `iat` posterior a la revocación |
| `features/auth/auth.controller.ts` | `mobileChangePasswordController`: `tenantId` y `sub` del token, responde `200 IMobileTokens` |
| `features/auth/auth.routes.ts` | `POST /mobile/password`: `authenticateJWT → requireTenant → validate → asyncHandler`, la misma cadena que `PATCH /me/password` (`/api/auth` está exenta del gating, ADR 0025 §3) |

### Web (migración, sin cambiar comportamiento)

| Archivo | Cambio |
|---|---|
| `features/notifications/api.ts`, `hooks/*`, `types.ts`, `lib/format.ts` | Delegan en `@sofiapp/api-client`, `@sofiapp/shared/notifications` y `@sofiapp/core`; `lib/format.ts` y `types.ts` se borran |
| `features/notifications/hooks/useNotificationsRealtime.ts` | Usa `invalidateNotifications`; los toasts no cambian |
| `features/activity/api.ts`, `hooks/useActivityHeartbeat.ts` | `enviarLatido` delega en `createActivityApi`; `HEARTBEAT_MS` e `IDLE_MS` salen de `@sofiapp/core` |
| `features/users/components/ChangeOwnPasswordDialog.tsx` | Usa `validatePasswordChange` y `PASSWORD_MIN_LENGTH` |

### Móvil

| Archivo | Cambio |
|---|---|
| `package.json` | `npx expo install @expo/ui expo-linear-gradient` |
| `app/(app)/_layout.tsx` | La pila monta `(tabs)` como primera pantalla y, encima, `conversations/[id]`, `notifications`, `settings/*` y las rutas de «Más»; envuelve el árbol en el registrador de toques del latido |
| `app/(app)/(tabs)/_layout.tsx` (nuevo) | `Tabs` de expo-router: Bandeja (`index`), Leads (`leads`), Organizador (`organizer`), Más (`more`); íconos lucide, colores de `useThemeColors()`, etiquetas en español, área segura inferior |
| `app/(app)/(tabs)/index.tsx` (movido desde `app/(app)/index.tsx`) | La Bandeja (la URL `/` no cambia: los push y los deep links siguen igual) |
| `app/(app)/(tabs)/leads.tsx`, `organizer.tsx` (nuevos) | `ComingSoon` (D2) |
| `app/(app)/(tabs)/more.tsx` (nuevo) | `MoreScreen` |
| `app/(app)/notifications.tsx` (nuevo) | `NotificationsScreen` |
| `app/(app)/settings/index.tsx` (movido desde `settings.tsx`), `settings/password.tsx` (nuevo) | Ajustes y Cambiar mi contraseña |
| `app/(app)/pipeline.tsx`, `stages.tsx`, `tags.tsx`, `campaigns.tsx`, `reports.tsx`, `users.tsx`, `assistant-reports.tsx` (nuevos) | `ComingSoon` con el nombre de cada módulo |
| `src/navigation/mobile-nav-config.ts` (nuevo) + test | Entradas de «Más» (`label`, `href`, `icon`, `rolesEmpresa?`) y `moreEntriesFor(user)`, gemelo de `navGroupsForRole` |
| `src/navigation/more-screen.tsx` (nuevo) | Lista de entradas con `Pressable`, ícono, chevron; sin títulos de sección en mayúsculas |
| `src/components/coming-soon.tsx` (nuevo) | Estado neutro con `StateMessage` |
| `src/notifications/notification-bell.tsx` (nuevo) | Botón de la cabecera: `Bell`/`BellRing`, contador con «9+», `accessibilityLabel` con el número |
| `src/notifications/notifications-screen.tsx` (nuevo) | FlashList con `useInfiniteNotifications`, fila por tipo (ícono, mensaje, contacto, `formatRelativeTime`), «Marcar todas como leídas» en la cabecera, carga/error/vacío |
| `src/notifications/open-notification.ts` (nuevo) | Pura: notificación + usuario → `{ href } \| null` (conversación; Usuarios solo con `canManageUsers`) |
| `src/inbox/inbox-screen.tsx` | La campana reemplaza al engranaje |
| `src/realtime/use-realtime.ts` | `conversation:assigned` y `notification:new` llaman a `invalidateNotifications` |
| `src/activity/heartbeat.ts` (nuevo) + test | Pura: `createHeartbeat({ send, now, setInterval, clearInterval })` con `start()`, `stop()`, `touch()`, `foreground(active)` |
| `src/activity/use-activity-heartbeat.ts` (nuevo) | Conecta `heartbeat.ts` con `AppState`, el estado de la sesión y `activityApi`; montado en `app/(app)/_layout.tsx` |
| `src/screens/settings-screen.tsx` | Fila «Cambiar mi contraseña» (ruta `settings/password`) y sección «Apariencia» (`RadioGroupOption`) |
| `src/theme/theme-preference.ts` (nuevo) + test | `'system' \| 'light' \| 'dark'` en Zustand, guardado con `expo-secure-store` (clave `sofiapp.themePreference`), aplicado con `colorScheme.set` de NativeWind; `loadThemePreference()` en `app/_layout.tsx` mientras está el splash |
| `src/screens/change-password-screen.tsx` (nuevo) | Tres campos con `Input` y `Label`, mostrar u ocultar, `validatePasswordChange`, error de la actual junto a su campo |
| `src/session/session.store.ts` | `rotatingSession: boolean` |
| `src/session/session-actions.ts` | `changeOwnPassword(actual, nueva)`: `rotatingSession` en `true` → `authApi.mobileChangePassword` → `secureTokenStore.setTokens` → `registerPushToken()` → `rotatingSession` en `false` |
| `src/lib/api.ts` | `notificationsApi`, `activityApi`, `notificationsHooks`; `handleAccessEvent` ignora eventos mientras `rotatingSession` |
| `app/(app)/_layout.tsx` | `useRealtime(status === 'signed-in' && !rotatingSession)` |
| `jest.setup.js` | Sin cambios: ningún archivo importa todavía `@expo/ui` ni `expo-linear-gradient`; el fake llega con la primera historia que los use |

### Docs

`docs/api-contract.md` (`POST /api/auth/mobile/password`, `validate` en `unread-count`),
`apps/mobile/CLAUDE.md` (§1 estado, §5 navegación y extracciones de notificaciones y actividad, §9
Maestro), `docs/plans/07-app-movil.md` (MOB-10 implementado; nota en MOB-12/13 sobre `@expo/ui`) y
`.maestro/tabs-and-bell.yaml`.

## Contratos

### Endpoint nuevo

```
POST /api/auth/mobile/password
  authenticateJWT → requireTenant → validate(mobileChangePasswordSchema) → asyncHandler
  body  { actual: string (1–128), nueva: string (PASSWORD_MIN_LENGTH–128),
          deviceId: uuid, platform: 'ios' | 'android' }   .strict()
  200   { accessToken, refreshToken, accessTokenExpiresIn }   (IMobileTokens)
  400   «La contraseña actual no es correcta.»   (sin revocar nada)
  401   usuario inactivo, eliminado o token revocado
  500   superadmin sin tenant: lo corta `requireTenant`, igual que en `PATCH /me/password` (no emite tokens)
```

Efecto, en una transacción: nuevo `passwordHash`, `revokeUserSessions` (sesiones web, refresh tokens
móviles de **todos** los dispositivos y sus tokens de push). Después: auditoría
`user.password_changed`, `notifySessionsRevoked` y emisión de un refresh token para `deviceId` con
el `tenantId` y el `sub` del token, nunca del cuerpo. El access token se firma con `iat` posterior a
`revokedAt`, como hace hoy la cookie de la web.

### Endpoints que ya existen (sin cambios de forma)

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/notifications?page&limit` | Lista paginada del usuario del token |
| GET | `/api/notifications/unread-count` | `{ count }` (gana `validate`) |
| PATCH | `/api/notifications/:id/read` | Marca una |
| PATCH | `/api/notifications/read-all` | Marca todas |
| POST | `/api/activity/heartbeat` | Latido sin cuerpo |

### Navegación

```ts
interface MoreEntry {
  key: 'pipeline' | 'stages' | 'tags' | 'campaigns' | 'reports' | 'users' | 'assistant-reports' | 'settings';
  label: string;          // «Embudo», «Etapas», «Etiquetas», «Campañas», «Reportes», «Usuarios», «Asistente IA › Reportes», «Ajustes»
  href: Href;
  icon: LucideIcon;
  rolesEmpresa?: readonly CompanyRole[];   // Usuarios: USER_MANAGEMENT_ROLES; Etapas, Etiquetas, Campañas, Asistente: SETTINGS_ROLES; Reportes: REPORTS_ROLES
}
export function moreEntriesFor(user: RoleUser): MoreEntry[];
```

### Notificación tocada

```ts
export function openNotification(n: NotificationDTO, user: RoleUser): { href: Href } | null;
// handoff / assignment → `/conversations/${conversacionId}`
// account_deletion_request → '/users' si canManageUsers(user); si no, null (solo se marca leída)
```

## Notas

- **Rutas en inglés** (regla 8): `leads`, `organizer`, `more`, `notifications`, `pipeline`,
  `stages`, `tags`, `campaigns`, `reports`, `users`, `assistant-reports`, `settings/password`. Las
  etiquetas visibles, en español.
- **Push y deep links no cambian:** la Bandeja sigue en `/` dentro del grupo `(tabs)` y el hilo en
  `/conversations/[id]`, encima de las pestañas.
- **Rotación de tokens (D8).** Mientras dura el cambio de contraseña: el socket se cierra (el
  `notifySessionsRevoked` del backend no lo encuentra abierto) y `handleAccessEvent` ignora un
  `401` de una petición que salió con el token viejo; al terminar se invalidan las consultas
  activas. Si la petición falla por red, nada cambió en el servidor y la sesión sigue.
- **Latido (D7).** El toque se registra con `onTouchStart` en la vista raíz de `(app)`: no consume el
  gesto. Sin `pointermove`: como en la web, solo cuenta la interacción real. Al volver a primer plano
  cuenta como interacción y el ciclo se reinicia.
- **Campana y push.** Un push en primer plano (MOB-08) y la campana no se pisan: el push muestra la
  franja y el evento de socket refresca la campana.
- **Anti-billing.** `mobile-nav-config.ts` no tiene entrada de Facturación; el control del lint lo
  cubre (ningún texto de plan, pago ni `/billing`).
- **Diseño.** Antes de cada pantalla: §2.6 de `apps/mobile/CLAUDE.md` (`expo:expo-overview` →
  `expo-router`, `expo-animation`, `expo-native-ui`, `expo-design-system` en modo adopción;
  `impeccable` y `frontend-design`). El contador de la campana con `tabular-nums`; filas de «Más» con
  área táctil ≥ 44.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test` (aislamiento de
  notificaciones y del endpoint de contraseña móvil).
- `pnpm --filter @sofiapp/shared build` · `pnpm --filter @sofiapp/core test lint` ·
  `pnpm --filter @sofiapp/api-client test lint`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test`.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`.
- `pnpm turbo run build typecheck lint test`.
- Arrancar `app.ts` (ruta nueva) sin errores.
- Dev build recompilado una vez (`@expo/ui`, `expo-linear-gradient`); Maestro `tabs-and-bell.yaml`.
