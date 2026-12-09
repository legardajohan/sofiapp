# MOB-02 — Socket con Bearer y registro de dispositivos para push (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 2 de `docs/plans/07-app-movil.md`; aplica ADR 0027 (D8, D9, D14) y se apoya en
> MOB-01 (Bearer, `deviceId`, revocación). Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del
> token, regla 8).

**Estado:** implementado

> **Nota posterior (2026-12-07).** El ADR de la estrategia móvil se renumeró de 0025 a 0027. Al traer
> develop (ADR 0025, pago primero): las rutas `/api/devices` llevan `requireCurrentSubscription` y
> responden `402 SUBSCRIPTION_REQUIRED` a una empresa no habilitada; el worker de push usa
> `isTenantEnabled` en vez de mirar solo `estado: 'suspendido'` (criterio 10), y el bloqueo general
> que aquí se atribuye a HU-SAAS-06 es el de HU-BILL-10.

## Historia

Como usuario móvil quiero recibir mensajes en vivo con la app abierta y que mi dispositivo quede
registrado para recibir avisos cuando esté cerrada.

## Objetivo

Hoy el móvil no puede tener tiempo real ni avisos:

- `realtime/socket.gateway.ts` solo lee la cookie `token` del handshake. Una app nativa no tiene
  cookie, así que su socket se rechaza.
- No existe modelo de dispositivos ni proveedor de push. Con la app en segundo plano el socket se
  corta y el usuario no se entera de que le escribieron o le asignaron una conversación.

Se agregan el handshake por `handshake.auth.token` (el mismo access token Bearer de MOB-01), una
colección `device_tokens` por empresa con alta y baja, y un envío de push asíncrono por una cola
BullMQ `push` que el worker atiende con un `IPushProvider` intercambiable.

## Decisiones

1. **Proveedor: Expo Push Service**, detrás de `IPushProvider` (ADR 0027 D8). La app es Expo (D1):
   un solo API para iOS y Android, sin manejar certificados de APNs ni credenciales de FCM en el
   backend. Se descarta FCM/APNs directo por ahora: duplica integración y credenciales sin aportar
   nada mientras el payload no lleve datos personales. Cambiar de proveedor es una implementación
   nueva de `IPushProvider`, sin tocar a quien envía.
2. **Ley 1581 y tercero que procesa datos.** Expo (Estados Unidos) recibe el token del dispositivo,
   un texto genérico y los IDs. **Nunca** recibe texto del mensaje, nombre o teléfono del contacto,
   ni nombre del actor (D8, ADR 0006). Los textos visibles son fijos y en español («Tienes un
   mensaje nuevo», «Te asignaron una conversación», «Sofi te transfirió una conversación»). Expo
   queda registrado como encargado del tratamiento en la documentación de la integración.
3. **Lista cerrada de eventos de push**: `message.new`, `conversation.assigned`,
   `conversation.handoff`. El tipo es una unión cerrada en TypeScript: un evento de billing no
   compila (M2, §5.4 de `02-movil.md`).
4. **Destinatarios.**
   - `message.new`: solo el asesor asignado de la conversación, solo para mensajes **entrantes** y
     solo si la IA está apagada en esa conversación. Una conversación sin asignar no genera push
     (el aviso llega cuando alguien la recibe por asignación o traspaso). Si Sofi atiende, el asesor
     no recibe un push por cada mensaje que Sofi ya contesta.
   - `conversation.assigned` y `conversation.handoff`: el mismo destinatario que hoy recibe la
     notificación de la campana (`createNotification`).
   - Nunca por el hilo de prueba (HU-IA-08), igual que hoy no llega a la bandeja.
5. **Agrupación de mensajes**: como máximo un push `message.new` por usuario y conversación cada
   60 s (deduplicación de BullMQ). Una ráfaga de diez mensajes no produce diez avisos.
6. **El push nunca frena el tiempo real**: se encola después de `publishRealtime`, falla suave (como
   `publishRealtime` y `createNotification`) y el envío ocurre en el worker.
7. **Identidad del dispositivo = `deviceId` de MOB-01.** `device_tokens` es único por
   `(tenantId, userId, deviceId)`; registrar otra vez el mismo dispositivo actualiza el token,
   `appVersion` y `lastSeenAt`. `DELETE /api/devices/:deviceId` usa el `deviceId` (el cliente no
   conoce el `_id` interno). Dentro de una empresa un token de push es único: si otro usuario de la
   misma empresa lo registra en el mismo teléfono, se le quita al anterior.
8. **Socket: misma regla que REST.** Si el handshake trae `auth.token`, solo cuenta ese token (no se
   cae a la cookie); si no, la cookie de la web. Un refresh token nunca abre socket. La verificación
   se extrae a una función única que usan `authenticateJWT` y el gateway.
9. **Limpieza**: el logout móvil borra el token de ese dispositivo; `revokeUserSessions` (ADR 0016:
   cambio de contraseña, desactivar, eliminar, cambiar rol) borra todos los del usuario en la misma
   transacción. Los tokens que Expo reporta como `DeviceNotRegistered` (en el envío o en los recibos)
   se eliminan. Un TTL de 60 días sobre `lastSeenAt` limpia dispositivos abandonados.
10. **Empresa suspendida (`estado: 'suspendido'`) no recibe push**: el worker lo comprueba antes de
    enviar. No es el bloqueo de HU-SAAS-06 (D14): solo evita avisos a una empresa sin servicio.

## Alcance

Incluye:
- Handshake de Socket.IO por `handshake.auth.token` con rooms solo de su empresa.
- Colección `device_tokens` (tenant-scoped) y feature `devices` con `POST /api/devices` y
  `DELETE /api/devices/:deviceId`.
- `IPushProvider`, `ExpoPushProvider`, cola `push` (envío con reintentos y verificación de recibos).
- Encolado en entrante nuevo, asignación y traspaso de Sofi.
- Limpieza en logout móvil, revocación y eliminación; TTL por inactividad.
- Documentación: `docs/integrations/push.md` (nuevo), `docs/api-contract.md`, `docs/data-model.md`.

Fuera de alcance:
- Recibir el push en la app, permisos del sistema y deep links → `MOB-08`.
- Cliente del socket y transporte Bearer en la app → `MOB-03` / `MOB-06`.
- Push del Organizador (`pendiente:vencido`) y de campañas: no están en el alcance móvil M1.
- Preferencias de notificación por usuario (silenciar, horarios).
- Bloqueo general de empresa suspendida en API, login y socket → `HU-SAAS-06`.
- Revalidar el socket cuando el access token de 15 min vence: el socket vivo se corta por
  revocación (AUTH-03), igual que en la web; al reconectar se exige un token vigente.

## Criterios de aceptación

1. Un socket con access token válido en `handshake.auth.token` se conecta y entra **solo** a
   `tenant:<su tenantId>` y `asesor:<su id>`; no recibe eventos de otra empresa.
2. Un handshake sin token, con token inválido o expirado, con un refresh token o con un token
   revocado (ADR 0016) se rechaza. Si trae `auth.token` inválido y una cookie válida, también se
   rechaza (sin caída a la cookie). La web con cookie sigue conectando igual que hoy.
3. `POST /api/devices` con `{ deviceId (uuid), platform: 'ios' | 'android', token, appVersion }`
   (`.strict()`, token con formato de Expo) → `200` con el dispositivo; repetirlo con el mismo
   `deviceId` actualiza `token`, `appVersion` y `lastSeenAt` sin duplicar. El `userId` y el
   `tenantId` salen del token. Si el mismo token estaba registrado por otro usuario de la empresa,
   queda solo en el nuevo.
4. `DELETE /api/devices/:deviceId` → `204` y el dispositivo del usuario se borra; si no existe, `204`
   igual (idempotente). Nunca borra el dispositivo de otro usuario.
5. `POST /api/auth/mobile/logout` borra el `device_token` de ese dispositivo. `revokeUserSessions`
   borra todos los del usuario en la misma transacción (cambio de contraseña, desactivar, eliminar,
   cambiar rol).
6. Un entrante en una conversación asignada y con la IA apagada encola un push `message.new` para el
   asesor asignado; sin asignar, con IA encendida, de prueba o saliente no encola nada. Diez
   entrantes seguidos de la misma conversación producen un solo push en 60 s.
7. Asignar una conversación y el traspaso de Sofi a un asesor nuevo encolan un push para el mismo
   destinatario que recibe la notificación de la campana; nunca en el hilo de prueba.
8. Encolar el push nunca lanza ni retrasa la respuesta: con Redis o Expo caídos, la asignación
   responde igual y `publishRealtime` sale antes del encolado.
9. El worker envía a todos los dispositivos del destinatario; el payload lleva solo `type` y
   `conversationId` más un texto fijo, sin datos del contacto ni del mensaje. Los tokens con
   `DeviceNotRegistered` (en el envío o en los recibos) se borran. Un fallo de red se reintenta.
10. Una empresa `suspendido` no recibe push (el job termina sin llamar al proveedor).
11. **Aislamiento multi-tenant:** los dispositivos, su registro, su baja, la limpieza y el envío
    nunca cruzan empresas (un `deviceId` o token igual en dos empresas son dos registros
    independientes; un push de A nunca usa tokens de B). Tests de aislamiento en verde y
    `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) en verde.

## Dependencias

- **MOB-01** (Bearer, `deviceId`, `mobileLogout`, `revokeUserSessions` con refresh).
- Lo consumen MOB-06 (socket en la app) y MOB-08 (recibir y abrir el push).
