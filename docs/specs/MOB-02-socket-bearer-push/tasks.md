# MOB-02 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-02`, apilada sobre
> `feat/MOB-01`.

## Implementación

### 1. Configuración
- [ ] `expo-server-sdk` en `apps/backend/package.json`.
- [ ] `config/env.ts`: `EXPO_ACCESS_TOKEN` opcional. `.env.example` con la variable comentada.
- [ ] `config/queues.ts`: `PUSH_QUEUE_NAME`, `PUSH_SEND_JOB`, `PUSH_RECEIPTS_JOB`, `PUSH_JOB_OPTS`, `pushQueue`.
- [ ] `repositories/base.repository.ts`: `deleteManyScoped` acepta `options: { session? }`.

### 2. Socket con Bearer (criterios 1–2)
- [ ] `features/auth/access-token.ts`: `verifyAccessToken()` (rechaza `typ` refresh).
- [ ] `authenticateJWT` usa `verifyAccessToken()` sin cambiar su comportamiento.
- [ ] `socket.gateway.ts`: `readHandshakeToken()` (`auth.token` sin caída a cookie) + `verifyAccessToken()`.

### 3. Feature `devices` (criterios 3–4)
- [ ] `device.types.ts`: `IDeviceToken`, `RegisterDeviceDTO`, `IDeviceResponse`.
- [ ] `device.model.ts`: colección `device_tokens`, `tenantId` requerido; índices
      `{ tenantId, userId, deviceId }` único, `{ tenantId, token }` único, `{ tenantId, userId }`,
      TTL de 60 días sobre `lastSeenAt`.
- [ ] `device.validation.ts`: `registerDeviceSchema` (`.strict()`, token de Expo), `removeDeviceSchema`.
- [ ] `device.service.ts`: `registerDevice`, `removeDevice`, `removeUserDevices`, `removeTokens`,
      `listUserTokens`. Solo `*Scoped`.
- [ ] `device.controller.ts`: dos controllers delgados.
- [ ] `device.routes.ts`: `POST /`, `DELETE /:deviceId` con la cadena canónica.
- [ ] Montar en `app.ts`: `app.use('/api/devices', deviceRoutes)`.

### 4. Limpieza (criterio 5)
- [ ] `refresh-token.service.ts`: `findFamilyDevice(tenantId, family)`.
- [ ] `auth.service.ts`: `mobileLogout` borra el dispositivo de la familia.
- [ ] `session.service.ts`: `revokeUserSessions` llama a `removeUserDevices` con la `session`.

### 5. Push (criterios 8–10)
- [ ] `integrations/push/push-provider.interface.ts`: `PushEventType` (unión cerrada), `IPushProvider`.
- [ ] `integrations/push/push.messages.ts`: textos fijos en español.
- [ ] `integrations/push/expo-push.provider.ts`: envío por chunks, recibos, `DeviceNotRegistered`.
- [ ] `services/push/push.enqueue.ts`: `enqueuePush()` falla suave, deduplicación de 60 s para `message.new`.
- [ ] `workers/push.processor.ts`: `send` (empresa suspendida, tokens, inválidos, recibos con delay) y `receipts`.
- [ ] `worker.ts`: `Worker` de `push` con `ExpoPushProvider`, concurrencia 5, log de `failed`.

### 6. Enganches (criterios 6–7)
- [ ] `notifyInboundMessage`: `message.new` si hay asesor y la IA está apagada; después de `publishRealtime`.
- [ ] `assignConversation`: `conversation.assigned` en la rama real.
- [ ] `handoffConversation`: `conversation.handoff` cuando hay destinatario nuevo.

## Tests

- [ ] `socket.gateway.test.ts`: `auth.token` válido entra a sus rooms; sin token, inválido,
      expirado, refresh, revocado → rechazo; `auth.token` inválido + cookie válida → rechazo;
      cookie sola → conecta (web sin cambio).
- [ ] `device.routes.test.ts`: alta, re-alta sin duplicar, token movido entre usuarios de la empresa,
      validación (`.strict()`, token mal formado → 400), baja idempotente, no borra el de otro.
- [ ] `device.service.test.ts`: logout móvil borra el dispositivo; `revokeUserSessions` borra todos
      (desactivar, eliminar, cambiar rol, contraseña).
- [ ] `push.enqueue.test.ts`: falla suave con la cola caída; deduplicación de `message.new`.
- [ ] `push.processor.test.ts` (proveedor falso): envío a todos los tokens; payload solo
      `type` + `conversationId` y texto fijo; inválidos borrados (envío y recibos); empresa
      suspendida no envía; error de red relanza.
- [ ] Enganches: entrante asignado con IA apagada encola; sin asignar, IA encendida, prueba y
      saliente no; asignación y handoff encolan al mismo destinatario que la campana; con la cola
      caída la asignación responde igual.
- [ ] **Aislamiento** (`device.isolation.test.ts`): mismo `deviceId` y token en A y B son
      independientes; el alta en A no toca B; baja, `removeUserDevices` y `removeTokens` de A no
      tocan B; el job de push de A solo lee tokens de A; un socket de A no recibe eventos de B.

## Verificación final

- [ ] `pnpm --filter @sofiapp/api typecheck` en verde.
- [ ] `pnpm --filter @sofiapp/api test` en verde.
- [ ] Checklist de PR de `docs/multi-tenancy.md` §9.
- [ ] Docs: `docs/integrations/push.md` (nuevo), `docs/api-contract.md`, `docs/data-model.md`.
- [ ] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

Los 11 criterios de `spec.md` cubiertos por tests, typecheck y suite en verde, docs actualizadas y
`spec.md` con `**Estado:** implementado`.
