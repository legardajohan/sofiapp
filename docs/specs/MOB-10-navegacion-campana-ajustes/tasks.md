# MOB-10 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-10`, creada desde
> `origin/mobile` (MOB-08 ya fusionado, PR #74); el PR va hacia `mobile`.

## Implementación

### 0. Rama y pendientes
- [x] `git checkout -b feat/MOB-10 origin/mobile`. Viajan con ella, sin commitear, los pendientes de
      MOB-08: `apps/mobile/CLAUDE.md` §2.6 y `.claude/settings.json` (plugin de Expo).
- [x] Commit propio de esos dos archivos, antes del código: `docs(mobile): add Expo skills order and
      design decisions` y `chore: enable the Expo plugin for the project` (o uno solo si se prefiere).

### 1. Paquetes compartidos
- [x] `@sofiapp/shared/notifications`: tipos, `RealtimeNotificationEvent`,
      `listNotificationsQuerySchema`; subruta en `package.json`.
- [x] `@sofiapp/shared/auth`: `PASSWORD_MIN_LENGTH`, `mobileChangePasswordBodySchema`,
      `MobileChangePasswordRequest`.
- [x] `@sofiapp/core`: `formatRelativeTime`, `validatePasswordChange`, `ACTIVITY_HEARTBEAT_MS`,
      `ACTIVITY_IDLE_MS`, con tests.
- [x] `@sofiapp/api-client`: `createNotificationsApi`, `notificationsKeys`,
      `createNotificationsHooks`, `invalidateNotifications`, `createActivityApi`,
      `authApi.mobileChangePassword`; exportar en `index.ts`.

### 2. Backend — notificaciones (patrón de feature)
- [x] `notification.types.ts`: alias de los tipos de shared.
- [x] `notification.validation.ts`: compone `listNotificationsQuerySchema`; `unreadCountSchema`.
- [x] `notification.routes.ts`: `validate(unreadCountSchema)` en `GET /unread-count`.
- [x] `realtime.types.ts`: `notification:new` con el tipo de shared.

### 3. Backend — contraseña desde el móvil
- [x] `auth.validation.ts`: `mobileChangePasswordSchema`.
- [x] `auth.service.ts`: `applyOwnPasswordChange` compartido; `changeOwnPassword` (web, sin cambios
      de comportamiento) y `changeOwnPasswordMobile` (refresh para `deviceId`, access con `iat`
      posterior a la revocación).
- [x] `auth.controller.ts`: `mobileChangePasswordController` delgado, `tenantId` y `sub` del token.
- [x] `auth.routes.ts`: `POST /mobile/password` con la cadena de `PATCH /me/password`.

### 4. Web — migración
- [x] Notificaciones: `api.ts` y hooks delegan en `@sofiapp/api-client`; tipos de
      `@sofiapp/shared/notifications`; `formatRelativeTime` de `@sofiapp/core`; borrar
      `types.ts` y `lib/format.ts`.
- [x] `useNotificationsRealtime`: `invalidateNotifications`.
- [x] Latido: `createActivityApi` y las constantes de `@sofiapp/core`.
- [x] `ChangeOwnPasswordDialog`: `validatePasswordChange` y `PASSWORD_MIN_LENGTH`.
- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` antes
      de tocar el diálogo (regla 7 raíz), aunque el cambio no sea visual.

### 5. Móvil — dependencias y diseño
- [x] `npx expo install @expo/ui expo-linear-gradient` (`~58.1.1`, `~58.0.4`). Sin fakes en
      `jest.setup.js`: nada los importa todavía.
- [x] Antes de cada pantalla, aplicar §2.6 de `apps/mobile/CLAUDE.md`: `expo:expo-overview` →
      `expo-router`, `expo-animation`, `expo-native-ui`, `expo-design-system`;
      `impeccable:impeccable` y `frontend-design:frontend-design`.

### 6. Móvil — navegación
- [x] `src/navigation/mobile-nav-config.ts` y `moreEntriesFor`.
- [x] `app/(app)/(tabs)/_layout.tsx` con las cuatro pestañas; mover la Bandeja a `(tabs)/index.tsx`.
- [x] `src/components/coming-soon.tsx`; `leads`, `organizer` y las siete rutas de «Más».
- [x] `src/navigation/more-screen.tsx` y `(tabs)/more.tsx`.
- [x] `app/(app)/_layout.tsx`: pila con `(tabs)` y las pantallas de encima.
- [x] Ajustes a `settings/index.tsx`; quitar el engranaje de la Bandeja.

### 7. Móvil — campana
- [x] `src/lib/api.ts`: `notificationsApi` y `notificationsHooks`.
- [x] `notification-bell.tsx` en la cabecera de la Bandeja.
- [x] `open-notification.ts` (puro).
- [x] `notifications-screen.tsx` y `app/(app)/notifications.tsx`.
- [x] `use-realtime.ts`: invalidar notificaciones con `conversation:assigned` y `notification:new`.

### 8. Móvil — latido
- [x] `src/activity/heartbeat.ts` (puro) y `use-activity-heartbeat.ts`.
- [x] Registrador de toques y montaje en `app/(app)/_layout.tsx`.

### 8b. Móvil — apariencia (agregado a pedido)
- [x] `src/theme/theme-preference.ts`: preferencia guardada por instalación y aplicada con NativeWind.
- [x] `loadThemePreference()` en el arranque; sección «Apariencia» en Ajustes.
- [x] Tests: `theme-preference.test.ts` y la sección en `settings-screen.test.tsx`.

### 9. Móvil — contraseña
- [x] `session.store.ts`: `rotatingSession`.
- [x] `session-actions.ts`: `changeOwnPassword` con la rotación de tokens y el registro de push.
- [x] `src/lib/api.ts`: `handleAccessEvent` ignora eventos mientras `rotatingSession`.
- [x] `app/(app)/_layout.tsx`: `useRealtime` en pausa mientras `rotatingSession`.
- [x] `change-password-screen.tsx`, `settings/password.tsx` y la fila en Ajustes.

## Tests

- [x] **Backend — contraseña móvil:** 200 con tokens nuevos que funcionan (`/auth/me` y `refresh`);
      la sesión web, otro teléfono y los tokens de push se revocan; la actual incorrecta da 400 sin
      revocar nada; el superadmin, 403; cuerpo con campos extra, 400.
- [x] **Aislamiento — contraseña móvil:** el token de tenantA nunca cambia la contraseña ni emite
      tokens de un usuario de tenantB, aunque el `deviceId` exista en tenantB.
- [x] **Aislamiento — notificaciones:** `notification.isolation.test.ts` y
      `notification.two-admins.test.ts` siguen en verde; `notification.routes.test.ts` nuevo: el
      conteo es solo del usuario y la empresa del token, y un `userId`/`tenantId` en la query se
      descarta (el esquema vacío del proyecto no rechaza, descarta).
- [x] `app.gating-inventory.test.ts` en verde (`/api/auth/mobile/password` está en la lista exenta
      de `/api/auth`).
- [x] **core:** `formatRelativeTime` (segundos, minutos, horas, ayer, días, fecha) y
      `validatePasswordChange` (cada regla).
- [x] **api-client:** notificaciones (rutas, `page`/`limit`, marcar una y todas, claves,
      invalidación), latido y `mobileChangePassword`.
- [x] **Web:** build, lint y tests en verde; los tests existentes de la campana, del latido y del
      diálogo pasan sin cambios de comportamiento.
- [x] **Móvil — unitarias:** `moreEntriesFor` por rol (administrador, coordinador, asesor; Usuarios
      solo para los dos primeros; nunca Facturación); `openNotification` (conversación, borrado con y
      sin permiso); `heartbeat` (late cada 60 s en primer plano con toque reciente; no late en
      segundo plano, sin sesión ni tras 5 min sin toque; al volver no late de inmediato).
- [x] **Móvil — RNTL:** pestañas visibles; «Más» por rol; pantalla provisional; campana con y sin no
      leídas y «9+»; lista con carga, error, vacío y más páginas; tocar marca y navega; marcar todas;
      evento de socket que refresca; cambio de contraseña (validación, error de la actual, éxito que
      guarda los tokens y no cierra la sesión).
- [x] **Anti-billing:** el script del móvil en verde.
- [ ] **Maestro:** `.maestro/tabs-and-bell.yaml` escrito (pestañas, «Más», Ajustes, campana y
      lista). **Pendiente de correr a mano** contra el dev build recompilado.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `test` en verde.
- [x] Web: `build`, `lint` y `test` en verde.
- [x] `pnpm turbo run build typecheck lint test` en verde.
- [x] Arrancar `app.ts` y `worker.ts` sin errores.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 para `POST /auth/mobile/password` y las
      notificaciones.
- [ ] Revisión visual de pestañas, «Más», campana, notificaciones y cambio de contraseña en light y
      dark, en iOS y Android. **Pendiente (manual):** hecho solo por código y tests RNTL.
- [ ] Dev build recompilado una vez con `@expo/ui` y `expo-linear-gradient`. **Pendiente (manual):**
      `pnpm --filter @sofiapp/mobile android` / `eas build --profile development --platform ios`.
- [x] Docs: `docs/api-contract.md`, `apps/mobile/CLAUDE.md`, plan 07.
- [x] `spec.md` → `**Estado:** implementado`.

## Definición de "hecho"

- Los 12 criterios de `spec.md` se cumplen y cada uno tiene su test o su verificación manual anotada.
- Cambiar la contraseña desde el teléfono nunca deja la app en «acceso no disponible».
- La web se comporta igual que antes de la migración.
- Ninguna entrada lleva a facturación; cada módulo sin historia muestra su pantalla provisional.
- Sin `any`, tipos de retorno explícitos, controllers sin `try/catch` y `tsc --noEmit` en verde.
