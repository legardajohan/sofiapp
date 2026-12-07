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
  `device_tokens` (`docs/data-model.md`).

## Eventos

Lista cerrada (`PushEventType`). Un evento de cobro no compila: nunca se avisa de pagos ni planes por
push (reglas de tiendas M2, `docs/plans/02-movil.md` §5.4).

| `type` | Cuándo | Destinatario | Texto visible |
|---|---|---|---|
| `message.new` | Entrante en una conversación asignada y con la IA apagada | El asesor asignado | «Tienes un mensaje nuevo» |
| `conversation.assigned` | Asignación manual a alguien | El nuevo asignado (el mismo de la campana) | «Te asignaron una conversación» |
| `conversation.handoff` | Sofi traspasa una conversación sin asesor | El asesor destino | «Sofi te transfirió una conversación» |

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
su ID y la carga con su propia sesión (MOB-08).

> Pendiente antes de producción: que la política de privacidad mencione a Expo como encargado y la
> transferencia internacional del token del dispositivo.

## Configuración

| Variable | Obligatoria | Uso |
|---|---|---|
| `EXPO_ACCESS_TOKEN` | No | Solo si se activa *enhanced push security* en el proyecto de Expo. Se envía como `Authorization: Bearer`. |

## Limpieza de tokens

| Caso | Qué se borra |
|---|---|
| `POST /api/auth/mobile/logout` | El token del dispositivo de ese refresh |
| `revokeUserSessions` (contraseña, desactivar, eliminar, cambiar rol) | Todos los del usuario, en la misma transacción |
| `DeviceNotRegistered` en el envío o en los recibos | Ese token |
| Sin registrarse en 60 días | TTL sobre `lastSeenAt` |
| Otro usuario de la empresa registra el mismo token | El registro anterior |
