# Integración — Notificaciones push (Expo Push Service)

> MOB-02 · ADR 0027 (D8). Envío de avisos a la app móvil cuando está cerrada o en segundo plano.
> Con la app abierta, el tiempo real sigue llegando por Socket.IO (`docs/api-contract.md` §7).

## Arquitectura

```
conversation.service (web o worker)
  └─ publishRealtime(evento)            ← primero el tiempo real
  └─ enqueuePush(tenantId, userId, …)   ← nunca lanza ni espera a Redis
        └─ cola BullMQ `push`
              ├─ job `send`      → worker: empresa habilitada → tokens del usuario → IPushProvider.send
              │                    → borra DeviceNotRegistered → agenda `receipts` (+15 min)
              └─ job `receipts`  → IPushProvider.checkReceipts → borra DeviceNotRegistered
```

- **Proveedor intercambiable:** quien envía depende de `IPushProvider`
  (`integrations/push/push-provider.interface.ts`). Hoy la implementación es `createExpoPushProvider`
  sobre la API HTTP de Expo (`/--/api/v2/push/send` y `/getReceipts`), con `fetch` de Node y sin SDK.
  Pasar a FCM/APNs directo es una implementación nueva.
- **Reintentos:** `attempts: 3`, backoff exponencial desde 2 s. Un error de red, un HTTP no 2xx o un
  rechazo de la petición entera lanzan y BullMQ reintenta.
- **Registro de dispositivos:** `POST /api/devices` y `DELETE /api/devices/:deviceId`; colección
  `device_tokens` (`docs/data-model.md`). El esquema del cuerpo es `registerDeviceBodySchema` de
  `@sofiapp/shared/account` (MOB-08): lo usan el backend y la app.
- **Mensaje que sale (MOB-08):** además del título, el texto y `data`, cada mensaje lleva `channelId`
  (canal de Android, tabla de abajo) y `badge`: el número de conversaciones asignadas al destinatario
  con mensajes sin leer, contado por el worker **en el tenant del job** (`countAssignedUnread`) justo
  antes de enviar. Es un número, no un dato personal, y no se guarda en el job.

## Eventos

Lista cerrada (`PushEventType`). Un evento de cobro no compila: nunca se avisa de pagos ni planes por
push (reglas de tiendas M2, `docs/plans/02-movil.md` §5.4).

| `type` | Cuándo | Destinatario | Texto visible |
|---|---|---|---|
| `message.new` | Entrante en una conversación asignada y con la IA apagada | El asesor asignado | «Tienes un mensaje nuevo» |
| `conversation.assigned` | Asignación manual a alguien | El nuevo asignado (el mismo de la campana) | «Te asignaron una conversación» |
| `conversation.handoff` | Sofi traspasa una conversación sin asesor | El asesor destino | «Sofi te transfirió una conversación» |

**Canales de Android (MOB-08 D2).** La app los crea justo antes de pedir el permiso (en Android 13+
crear el primero muestra el diálogo del sistema), con los mismos ids que manda el backend
(`PUSH_CHANNEL_OF`):

| `channelId` | Nombre en el teléfono | Eventos |
|---|---|---|
| `messages` | Mensajes nuevos | `message.new` |
| `assignments` | Asignaciones | `conversation.assigned`, `conversation.handoff` |
| `reminders` | Recordatorios | Reservado para los recordatorios de pendientes (MOB-13) |

Así la persona puede silenciar los mensajes y seguir recibiendo las asignaciones. En iOS no hay
categorías ni botones en el aviso: toda acción pide abrir la app con sesión.

- Sin asignar, con la IA encendida, saliente o de prueba (HU-IA-08): no hay push.
- **Agrupación:** como máximo un `message.new` por usuario y conversación cada 60 s (deduplicación
  de BullMQ con id `msg-<tenantId>-<userId>-<conversationId>`).
- Empresa no habilitada (`isTenantEnabled` falso: sin plan, plan vencido, suspendida o inexistente;
  ADR 0025 §2): el job termina sin llamar al proveedor. Su app solo muestra la pantalla de acceso no
  disponible, así que un aviso no le sirve.

## Datos personales (Ley 1581, ADR 0006)

Expo (Expo, Inc., Estados Unidos) actúa como **encargado del tratamiento** del envío. Recibe:

- El token del dispositivo (`ExponentPushToken[...]`).
- El título fijo `SofiApp`, uno de los textos fijos de la tabla y
  `data: { type, conversationId }`.

**Nunca** recibe texto de mensajes, nombre o teléfono del contacto, nombre del asesor ni del actor.
Con la pantalla bloqueada el aviso no revela quién escribió ni qué. La app abre la conversación por
su ID y la carga con su propia sesión (MOB-08). También recibe `channelId` y el `badge` (un número).

Para entregarlo, Expo usa **Firebase Cloud Messaging** (Google) en Android y **APNs** (Apple) en iOS,
que reciben el mismo contenido.

> Pendiente antes de producción (MOB-09): que la política de privacidad nombre como encargados a Expo
> (envío de push) y a Sentry (reportes de errores de la app, ver abajo), con la transferencia
> internacional del token del dispositivo y de los reportes.

## Cliente móvil (MOB-08)

Vive en `apps/mobile/src/notifications/`:

| Archivo | Qué hace |
|---|---|
| `push-permission.ts` | Crea los canales y pide el permiso. Se llama tras el **primer envío confirmado** de la sesión (`send-runner.ts`) o desde Ajustes › Notificaciones, nunca al arrancar. |
| `push-registration.ts` | Con permiso y sesión, `getExpoPushTokenAsync({ projectId })` → `POST /api/devices`, en cada arranque y cuando el token rota (`addPushTokenListener`). Sin `EAS_PROJECT_ID` o en un emulador no registra. |
| `push-routing.ts` | Lista blanca pura: `type` conocido y `conversationId` de 24 hex → `/conversations/[id]`; cualquier otra cosa → bandeja. |
| `pending-intent.store.ts` | El push tocado espera aquí hasta que la sesión está `signed-in`. Sin sesión el layout muestra el login o el acceso no disponible, y tras un login válido se abre. |
| `use-push-handlers.ts` | En el layout raíz: push tocado (también el que abrió la app cerrada). En `(app)`: registro, badge, franja en primer plano y consumo del destino, que antes invalida bandeja e hilo. |
| `foreground-banner.tsx` | Con la app abierta no sale el aviso del sistema: una franja tocable con el mismo texto fijo, salvo que esa conversación ya esté en pantalla. |
| `badge.ts` | `GET /api/conversations/unread-count` → `setBadgeCountAsync`, al arrancar, al volver a primer plano, al recibir un push y al marcar leída. Al cerrar sesión: badge en 0 y avisos descartados. |

Una conversación que ya no existe o es de otra empresa responde `404`: el hilo muestra «Esta
conversación ya no está disponible» con «Ir a la bandeja».

## Reportes de errores de la app (Sentry, MOB-08 D8)

`@sentry/react-native` (Functional Software, Inc., Estados Unidos) recibe los errores de JS y
nativos de la app, como encargado. Solo arranca si el build tiene `EXPO_PUBLIC_SENTRY_DSN`. Va con
`sendDefaultPii: false`, sin captura de pantalla, sin jerarquía de vistas, sin replay y sin trazas.
Antes de salir, `src/observability/scrub.ts` (`beforeSend` y `beforeBreadcrumb`):

- deja de la petición solo el método y la URL sin query; quita cuerpo, cabeceras y cookies;
- reemplaza correos, números de 7 o más dígitos, `Bearer …`, JWT y `ExponentPushToken[…]` en
  cualquier texto;
- descarta los breadcrumbs de consola y los `extra`;
- deja del usuario solo su id opaco.

## Configuración

| Variable | Obligatoria | Uso |
|---|---|---|
| `EXPO_ACCESS_TOKEN` | No | Solo si se activa *enhanced push security* en el proyecto de Expo. Se envía como `Authorization: Bearer`. |

**App móvil (build, MOB-08).** Nada de esto va en git:

| Dónde | Qué |
|---|---|
| `EAS_PROJECT_ID` (variable de EAS o `.env` local) | Proyecto de Expo; `app.config.ts` lo pone en `extra.eas.projectId`. Sin él no hay token de push. |
| `GOOGLE_SERVICES_JSON` (*file secret* de EAS) | Ruta del `google-services.json` de Firebase para FCM; `android.googleServicesFile`. Los archivos locales están en el `.gitignore` de la app. |
| `eas credentials` | Clave de servicio de FCM v1 (Android) y clave APNs `.p8` (iOS). |
| `EXPO_PUBLIC_SENTRY_DSN` (por perfil de `eas.json`) | DSN de Sentry. Es público por diseño (solo permite enviar eventos). |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` (secret de EAS) | Subida de source maps en el build. Sin ellos el build sigue, sin source maps. |

## Limpieza de tokens

| Caso | Qué se borra |
|---|---|
| `POST /api/auth/mobile/logout` | El token del dispositivo de ese refresh |
| `revokeUserSessions` (contraseña, desactivar, eliminar, cambiar rol) | Todos los del usuario, en la misma transacción |
| `DeviceNotRegistered` en el envío o en los recibos | Ese token |
| Sin registrarse en 60 días | TTL sobre `lastSeenAt` |
| Otro usuario de la empresa registra el mismo token | El registro anterior |
