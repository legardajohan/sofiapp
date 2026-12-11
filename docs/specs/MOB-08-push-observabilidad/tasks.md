# MOB-08 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-08`, creada desde `mobile`
> (con MOB-07 ya fusionado, PR #73); el PR va hacia `mobile`.

## Implementación

### 0. Rama
- [x] `git checkout -b feat/MOB-08 origin/mobile` (`a15df81`). Viajan con ella, sin commitear, la
      «Enmienda 2» del ADR 0027, el plan 07 y `docs/specs/MOB-08-a-MOB-19-historias-segunda-ola-movil.txt`.

### 1. Paquetes compartidos
- [x] `access-errors.ts`: `USAGE_LIMIT_CODE`; exportarlo en `@sofiapp/shared/auth`.
- [x] `inbox.types.ts`: `UnreadCountDTO`; exportarlo en `@sofiapp/shared/inbox`.
- [x] `account/account.schemas.ts`: `registerDeviceBodySchema` y `RegisterDeviceBody` (movidos del
      backend, con `EXPO_PUSH_TOKEN_PATTERN`); exportarlos en `@sofiapp/shared/account`.
- [x] `api-client`: `createDevicesApi` (`register`, `remove`), `inboxApi.unreadCount()`,
      `inboxKeys.unreadCount`; exportar en `index.ts`.

### 2. Backend — límite de uso
- [x] `usage.service.ts`: `assertWithinQuota` lanza el `429` con `{ code: USAGE_LIMIT_CODE, metric }`
      y el mismo `message`.

### 3. Backend — conteo de no leídas (patrón de feature)
- [x] `conversation.service.ts`: `countAssignedUnread(tenantId, userId)` con `countScoped`.
- [x] `conversation.validation.ts`: esquema vacío de `{ body, params, query }` para la ruta.
- [x] `conversation.controller.ts`: `unreadCountController` delgado, `tenantId` y `userId` del token.
- [x] `conversation.routes.ts`: `GET /unread-count` antes de `/:id`, con la cadena completa
      (`authenticateJWT → requireTenant → requireCurrentSubscription → authorize(['admin']) →
      validate → asyncHandler`).

### 4. Backend — push
- [x] `push-provider.interface.ts`: `badge?: number` en `IPushPayload`.
- [x] `push.messages.ts`: `PushChannel`, `PUSH_CHANNELS` y `PUSH_CHANNEL_OF` (canal por tipo).
- [x] `expo-push.provider.ts`: `channelId` y `badge` en cada mensaje.
- [x] `push.processor.ts`: calcula el `badge` con `countAssignedUnread` antes de enviar.
- [x] `device.validation.ts`: compone el esquema de `shared`.

### 5. Móvil — dependencias y configuración
- [x] `npx expo install expo-notifications expo-device @sentry/react-native`.
- [x] `app.config.ts`: plugins, `extra.eas.projectId` (`EAS_PROJECT_ID`), `googleServicesFile`
      (`GOOGLE_SERVICES_JSON`); test en `app.config.test.ts`.
- [x] `metro.config.js` con `getSentryExpoConfig`; `.gitignore` con los archivos de Firebase.
- [x] `src/lib/api.ts`: `devicesApi` (el conteo va por `inboxApi.unreadCount`).
- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` antes de
      la franja y la fila de Ajustes (`apps/mobile/CLAUDE.md` §2.6).

### 6. Móvil — errores sin texto de plan
- [x] `src/lib/errors.ts`: `mobileErrorMessage` (`USAGE_LIMIT` → «Tu empresa alcanzó el límite de
      uso. Contacta al administrador.»).
- [x] Reemplazar `apiErrorMessage` en `apps/mobile/src`.
- [x] `check-mobile-billing.mjs`: prohibir `apiErrorMessage` fuera de `src/lib/errors.ts`, con su test.

### 7. Móvil — notificaciones
- [x] `push-permission.ts`: canales `messages`, `assignments`, `reminders` creados dentro de
      `requestPushPermission()`; `getPushPermission()`.
- [x] `push-registration.ts`: token con `projectId` → `devicesApi.register`; listener de rotación;
      no hace nada sin permiso o sin dispositivo físico.
- [x] `push-routing.ts`: lista blanca (conversación o bandeja).
- [x] `pending-intent.store.ts`: intención guardada hasta `signed-in`.
- [x] `use-push-handlers.ts`: primer plano sin aviso del sistema, push tocado, arranque en frío,
      invalidación de bandeja e hilo, navegación.
- [x] `foreground-banner.tsx`: franja tocable, oculta si ya está en esa conversación; light y dark.
- [x] `badge.ts`: `syncBadge()`, `scheduleBadgeSync()` (una vez por ráfaga, 1,5 s) y
      `clearNotifications()`; llamadas al arrancar, al volver a primer plano, al recibir un push, tras
      marcar leída y con los eventos de tiempo real de la bandeja (`use-realtime.ts`).
- [x] `send-runner.ts`: permiso tras el primer envío confirmado (una vez por sesión).
- [x] `thread-screen.tsx`: 404 desde push → «Esta conversación ya no está disponible» con «Ir a la
      bandeja»; marca la conversación activa para que su push no muestre la franja.
- [x] `settings-screen.tsx`: fila «Notificaciones».
- [x] `session-actions.ts`: `signOut()` limpia badge y avisos.
- [x] `app/_layout.tsx` y `app/(app)/_layout.tsx`: montaje de manejadores, registro y franja.

### 8. Móvil — Sentry
- [x] `src/observability/scrub.ts`: `scrubEvent` y `scrubBreadcrumb`.
- [x] `src/observability/sentry.ts`: `initSentry()` inactivo sin DSN; opciones sin PII.
- [x] `app/_layout.tsx`: `initSentry()` y `Sentry.wrap`.
- [x] `jest.setup.js`: fakes de `expo-notifications`, `expo-device` y `@sentry/react-native`.

### 9. Configuración externa (fuera del repo)

> Pendiente de la persona con acceso a Expo, Firebase, Apple y Sentry. Sin esto el código queda
> inactivo sin fallar: no hay token de push sin `EAS_PROJECT_ID` y Sentry no arranca sin DSN.

- [ ] `eas init` y `EAS_PROJECT_ID`.
- [ ] Firebase: apps Android de las tres variantes, `google-services.json` como secret file de EAS.
- [ ] Credenciales FCM v1 y clave APNs en `eas credentials`.
- [ ] Sentry: organización, proyecto, DSN y token para source maps como secrets de EAS.
- [ ] Recompilar el dev build.

## Tests

- [x] **Backend — límite de uso:** el `429` lleva `code: 'USAGE_LIMIT'` y `metric`, y el `message` es
      el de antes.
- [x] **Backend — conteo:** cuenta solo asignadas al usuario con `noLeidos > 0`; ruta `200`.
- [x] **Aislamiento:** con conversaciones de otro tenant asignadas a un id igual, el conteo no cambia;
      el badge del processor tampoco.
- [x] `app.gating-inventory.test.ts`: la ruta nueva responde `402` con la empresa bloqueada.
- [x] **Backend — push:** el provider manda `channelId` por tipo y `badge`; el processor calcula el
      `badge` y no envía si la empresa no está habilitada (caso existente).
- [x] **api-client:** `devicesApi` y `unreadCount`.
- [x] **Móvil — unitarias:** `targetForPush` (tipos válidos, id inválido, tipo desconocido),
      `mobileErrorMessage`, `scrubEvent`/`scrubBreadcrumb` (correo, teléfono, Bearer, token de Expo,
      cuerpo, query string, consola), `syncBadge`/`clearNotifications`.
- [x] **Móvil — RNTL:** el permiso no se pide al arrancar y sí tras el primer envío; intención
      pendiente consumida solo con `signed-in`; franja en primer plano y oculta en la misma
      conversación; 404 desde push; fila de Ajustes con permiso concedido y negado; `signOut` limpia.
- [x] **Anti-billing:** el script del móvil falla con un import directo de `apiErrorMessage`.
- [ ] **Maestro:** `.maestro/push-deep-link.yaml`, a mano contra un dev build. *(Flujo escrito; falta
      correrlo contra el dev build recompilado.)*
- [ ] **Dispositivos reales iOS y Android:** app cerrada, en segundo plano y abierta; badge; cierre de
      sesión; error de prueba en Sentry sin datos personales.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `test` en verde.
- [x] `pnpm turbo run build typecheck lint test` en verde (incluye anti-billing y tokens del móvil).
      *(16/19 en la corrida paralela: 3 tests de la web —KnowledgeBasePage, PurchaseDialog— vencieron
      el timeout de 15 s por carga; solos pasan 75/75. MOB-08 no toca `apps/frontend`.)*
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 completo para `unread-count` y el badge.
- [ ] Revisión visual de la franja y de Ajustes › Notificaciones en light y dark.
- [x] Docs: `docs/integrations/push.md`, `docs/api-contract.md`, `apps/mobile/CLAUDE.md`, plan 07 y
      la nota de privacidad (Expo y Sentry como encargados).
- [x] `spec.md` → `**Estado:** implementado`.

## Definición de "hecho"

- Los 11 criterios de `spec.md` se cumplen y cada uno tiene su test o su verificación manual anotada.
- Un push nunca lleva datos del contacto ni del mensaje, nunca habla de pagos y nunca abre una ruta
  fuera de la lista blanca.
- El conteo y el badge no cruzan tenants (tests de aislamiento en verde).
- Ningún texto de plan llega a la pantalla del móvil.
- Sin `any`, tipos de retorno explícitos, controllers sin `try/catch` y `tsc --noEmit` en verde.
