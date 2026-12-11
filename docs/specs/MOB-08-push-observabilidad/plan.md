# MOB-08 — Plan técnico

> El CÓMO de `spec.md`. Toca cuatro áreas:
> - **Backend:** código del límite de uso, conteo de no leídas, canal y badge en el push.
> - **Paquetes compartidos:** constante del código, DTO del conteo, esquema del registro de
>   dispositivo, API de dispositivos y del conteo.
> - **App móvil:** notificaciones, badge, Sentry y traducción de errores.
> - **Documentación y configuración externa.**
>
> Nombres nuevos en inglés; textos de UI y `message` de `AppError` en español (regla 8). Lo que ya
> hizo MOB-02 no se rehace: cola `push`, `IPushProvider`, `createExpoPushProvider`, textos fijos,
> `POST/DELETE /api/devices`, limpieza de tokens en logout y revocación.

## Archivos a crear o tocar

### Paquetes compartidos

| Archivo | Cambio |
|---|---|
| `packages/shared/src/access-errors.ts` | `USAGE_LIMIT_CODE = 'USAGE_LIMIT'` con su comentario (por qué el móvil no muestra el mensaje) |
| `packages/shared/src/auth/index.ts` | Exporta `USAGE_LIMIT_CODE` |
| `packages/shared/src/inbox/inbox.types.ts` + `index.ts` | `UnreadCountDTO { assignedUnread: number }` |
| `packages/shared/src/account/` (`device.schemas.ts` + `index.ts`) | `registerDeviceBodySchema` (movido desde el backend) y `RegisterDeviceBody`; `MOBILE_PLATFORMS` si no está ya compartido |
| `packages/api-client/src/devices.api.ts` | `createDevicesApi(transport)`: `register(body)` → `POST /devices`, `remove(deviceId)` → `DELETE /devices/:id` |
| `packages/api-client/src/inbox.api.ts`, `inbox.keys.ts` | `unreadCount()` → `GET /conversations/unread-count`; clave `inboxKeys.unreadCount` |
| `packages/api-client/src/index.ts` | Exporta lo nuevo |

### Backend

| Archivo | Cambio |
|---|---|
| `features/usage/usage.service.ts` | `assertWithinQuota` lanza `new AppError(mismoMensaje, 429, { code: USAGE_LIMIT_CODE, metric })`. El `errorHandler` ya serializa `details` antes del `message` |
| `features/devices/device.validation.ts` | Compone `registerDeviceBodySchema` de `shared` |
| `features/conversation/conversation.service.ts` | `countAssignedUnread(tenantId, userId): Promise<number>` con `countScoped(Cliente, tenantId, { asesorId, noLeidos: { $gt: 0 } })` |
| `features/conversation/conversation.controller.ts` | `unreadCountController`: `tenantId` y `userId` del token → `{ assignedUnread }` |
| `features/conversation/conversation.routes.ts` | `GET /unread-count` **antes** de `/:id`, con la cadena completa |
| `integrations/push/push-provider.interface.ts` | `IPushPayload` gana `badge?: number` (no es dato personal) |
| `integrations/push/push.messages.ts` | `PUSH_CHANNELS: Readonly<Record<PushEventType, PushChannel>>` (`message.new` → `messages`; `conversation.*` → `assignments`) y el tipo `PushChannel = 'messages' \| 'assignments' \| 'reminders'` |
| `integrations/push/expo-push.provider.ts` | Agrega `channelId` y, si viene, `badge` a cada mensaje |
| `workers/push.processor.ts` | Antes de enviar: `badge = await countAssignedUnread(tenantId, userId)` |

### App móvil

| Archivo | Cambio |
|---|---|
| `package.json` | `expo-notifications`, `expo-device`, `@sentry/react-native` (con `npx expo install`) |
| `app.config.ts` | Plugins `expo-notifications` (ícono monocromo y color de marca) y `@sentry/react-native/expo`; `extra.eas.projectId` desde `EAS_PROJECT_ID`; `android.googleServicesFile` desde `GOOGLE_SERVICES_JSON` (o `./google-services.json` si existe) |
| `metro.config.js` | `getSentryExpoConfig` |
| `.gitignore` | `google-services.json`, `GoogleService-Info.plist` |
| `src/lib/api.ts` | `devicesApi` e `inboxApi.unreadCount` sobre el transporte Bearer |
| `src/lib/errors.ts` (nuevo) | `mobileErrorMessage(error, fallback)`: `USAGE_LIMIT` → texto neutro; si no, `apiErrorMessage`. Reemplaza los usos de `apiErrorMessage` en `src/` |
| `scripts/check-mobile-billing.mjs` | Falla si un archivo del móvil importa `apiErrorMessage` fuera de `src/lib/errors.ts` |
| `src/notifications/push-permission.ts` | `ensureChannels()` y `requestPushPermission()`; `getPushPermission()` para Ajustes |
| `src/notifications/push-registration.ts` | `registerForPush()`: token con `projectId` → `devicesApi.register`; `addPushTokenListener`; sin permiso o sin dispositivo físico no hace nada |
| `src/notifications/push-routing.ts` | Puro: `routeForPush(data) → { kind: 'conversation', id } \| { kind: 'inbox' }` con la lista blanca |
| `src/notifications/pending-intent.store.ts` | Zustand: guarda la intención hasta `signed-in` |
| `src/notifications/use-push-handlers.ts` | Manejador de primer plano (sin aviso del sistema, franja), respuesta tocada y `getLastNotificationResponseAsync` en frío; consume la intención con `signed-in`, invalida bandeja e hilo y navega |
| `src/notifications/foreground-banner.tsx` | Franja tocable con texto fijo, tokens, light y dark, accesible |
| `src/notifications/badge.ts` | `syncBadge()` con `inboxApi.unreadCount` → `setBadgeCountAsync`; al arrancar, al volver a primer plano, tras marcar leída y con eventos de la bandeja; `clearBadge()` |
| `src/observability/scrub.ts` | Puro: `scrubEvent` y `scrubBreadcrumb` |
| `src/observability/sentry.ts` | `initSentry()` con DSN de `EXPO_PUBLIC_SENTRY_DSN`; `sendDefaultPii: false`, `attachScreenshot: false`, `attachViewHierarchy: false`, sin replay; `beforeSend`/`beforeBreadcrumb` con el filtro; usuario solo con `id` |
| `app/_layout.tsx` | `initSentry()` y `Sentry.wrap`; registra el manejador de arranque en frío |
| `app/(app)/_layout.tsx` | `usePushHandlers()`, `registerForPush()` y `syncBadge()` con la sesión `signed-in`; `ForegroundBanner` |
| `src/inbox/composer/send-runner.ts` | Tras el primer envío confirmado de la sesión: `requestPushPermission()` (una vez) y `registerForPush()` |
| `src/inbox/thread-screen.tsx` | Tras marcar leída: `syncBadge()`; 404 de una conversación abierta desde push → aviso y vuelta a la bandeja |
| `src/screens/settings-screen.tsx` | Fila «Notificaciones»: estado, «Activar» o cómo activarlas en el sistema |
| `src/session/session-actions.ts` | `signOut()`: `clearBadge()` y `dismissAllNotificationsAsync()` |
| `jest.setup.js` | Fakes de `expo-notifications`, `expo-device` y `@sentry/react-native` |
| `.maestro/push-deep-link.yaml` | Con la app cerrada abre `sofiapp-dev://conversations/<id>` y espera el hilo |

### Documentación

`docs/integrations/push.md` (canales, badge, cliente, encargados), `docs/api-contract.md`
(`unread-count`, `USAGE_LIMIT`), `apps/mobile/CLAUDE.md` (§7 y comandos), `docs/plans/07-app-movil.md`
(MOB-08 implementado), y la nota para la política de privacidad (Expo y Sentry como encargados).

## Contratos

### `GET /api/conversations/unread-count`

- Cadena: `authenticateJWT → requireTenant → requireCurrentSubscription → authorize(['admin']) →
  validate(empty) → asyncHandler(controller)`.
- Respuesta `200 { assignedUnread: number }`: conversaciones del tenant del token con
  `asesorId === req.user!.sub` y `noLeidos > 0`. Usa el índice existente `{ tenantId, asesorId }`.

### `429` de límite de uso

```jsonc
{ "code": "USAGE_LIMIT", "metric": "mensajes", "message": "Límite del plan alcanzado para \"mensajes\"." }
```

El `message` no cambia (la web lo muestra igual). El móvil nunca lo muestra.

### Push (Expo)

```jsonc
{
  "to": "ExponentPushToken[…]",
  "title": "SofiApp",
  "body": "Te asignaron una conversación",
  "data": { "type": "conversation.assigned", "conversationId": "<24 hex>" },
  "channelId": "assignments",
  "badge": 3,
  "sound": "default",
  "priority": "high"
}
```

Solo tipo, IDs y un número. Nada del contacto ni del mensaje (ADR 0006, Ley 1581).

### Ruteo del push (móvil)

| `data` | Destino |
|---|---|
| `type ∈ PUSH_EVENT_TYPES` y `conversationId` de 24 hex | `/conversations/[id]` |
| Cualquier otro caso | Bandeja |

La intención se consume solo con `status === 'signed-in'`.

### Filtro de Sentry (`scrubEvent`)

- `request`: se quitan `data`, `cookies`, `headers` y la query string de `url`.
- `user`: solo `id`.
- Texto de `message`, `exception.values[].value`, `extra`, `contexts` y breadcrumbs: se reemplazan
  correos, teléfonos (7 o más dígitos), `Bearer …` y `Expo(nent)PushToken[…]` por `[filtrado]`.
- Breadcrumbs de `console`: se descarta el mensaje. Breadcrumbs `http`/`fetch`: solo método, ruta sin
  query y código.

## Configuración externa

| Qué | Dónde | Uso |
|---|---|---|
| Proyecto de EAS (`eas init`) | `EAS_PROJECT_ID` | `getExpoPushTokenAsync({ projectId })` |
| Firebase, app Android por variante | `google-services.json` como secret file de EAS (`GOOGLE_SERVICES_JSON`) | FCM en Android |
| Cuenta de servicio FCM v1 | `eas credentials` (Android) | Expo envía por FCM |
| Clave APNs `.p8` | `eas credentials` (iOS) | Expo envía por APNs |
| Sentry (organización y proyecto) | `EXPO_PUBLIC_SENTRY_DSN`; `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` como secrets de EAS | Errores y source maps |

## Notas

- **Dev build nuevo:** `expo-notifications` y `@sentry/react-native` son nativos; hay que recompilar.
  El push no funciona en emuladores sin Google Play ni en el simulador de iOS.
- **Android 13+:** crear el primer canal abre el diálogo del permiso; por eso los canales se crean
  dentro de `requestPushPermission()` y no al arrancar.
- **Token por usuario:** si otro usuario entra en el mismo teléfono, el backend ya borra el registro
  anterior (MOB-02); el nuevo login vuelve a registrar.
- **Badge en Android:** lo pinta el lanzador según los avisos activos; `setBadgeCountAsync` funciona
  en la mayoría de lanzadores, no en todos.
- **Sin cambios en la web.** El `429` conserva su `message`; la web no usa el código.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test` (incluye aislamiento y
  `app.gating-inventory.test.ts`).
- `pnpm turbo run build typecheck lint test` (incluye el anti-billing del móvil).
- Dispositivos reales iOS y Android: app cerrada, en segundo plano y abierta; badge; cierre de sesión.
- Maestro: `push-deep-link.yaml`.
- Forzar un error de prueba y revisar en Sentry que el evento llega sin datos personales.
