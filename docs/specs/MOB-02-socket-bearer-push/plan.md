# MOB-02 — Plan técnico

> El CÓMO de `spec.md`. Un feature nuevo `devices` (patrón de 6 archivos de `apps/backend/CLAUDE.md`),
> una integración `push` detrás de `IPushProvider`, una cola BullMQ y retoques en `auth`, `realtime` y
> `conversation`. Nombres nuevos en inglés (regla 8); textos de UI y `AppError` en español.

## Archivos a crear / tocar

```
apps/backend/
├── .env.example                                   # TOCAR — EXPO_ACCESS_TOKEN (opcional)
└── src/
    ├── config/
    │   ├── env.ts                                 # TOCAR — EXPO_ACCESS_TOKEN opcional
    │   └── queues.ts                              # TOCAR — PUSH_QUEUE_NAME, jobs, pushQueue, opciones
    ├── features/auth/
    │   ├── access-token.ts                        # NUEVO — verifyAccessToken() compartido REST + socket
    │   ├── auth.service.ts                        # TOCAR — mobileLogout borra el device_token del dispositivo
    │   ├── refresh-token.service.ts               # TOCAR — findFamilyDevice(tenantId, family)
    │   └── session.service.ts                     # TOCAR — revokeUserSessions borra device_tokens
    ├── features/devices/
    │   ├── device.types.ts                        # NUEVO
    │   ├── device.model.ts                        # NUEVO — colección device_tokens
    │   ├── device.validation.ts                   # NUEVO
    │   ├── device.service.ts                      # NUEVO
    │   ├── device.controller.ts                   # NUEVO
    │   ├── device.routes.ts                       # NUEVO
    │   ├── device.routes.test.ts                  # NUEVO
    │   ├── device.service.test.ts                 # NUEVO
    │   └── device.isolation.test.ts               # NUEVO
    ├── features/conversation/conversation.service.ts  # TOCAR — encolar push en entrante, asignación, handoff
    ├── features/conversation/conversation.push.test.ts # NUEVO
    ├── integrations/push/
    │   ├── push-provider.interface.ts             # NUEVO — IPushProvider y tipos
    │   ├── expo-push.provider.ts                  # NUEVO — API HTTP de Expo con fetch (sin SDK)
│   ├── expo-push.provider.test.ts             # NUEVO
    │   └── push.messages.ts                       # NUEVO — textos fijos por tipo de evento (español)
    ├── services/push/
    │   ├── push.enqueue.ts                        # NUEVO — enqueuePush(): falla suave, deduplicación
    │   └── push.enqueue.test.ts                   # NUEVO
    ├── workers/
    │   ├── push.processor.ts                      # NUEVO — envío y verificación de recibos
    │   └── push.processor.test.ts                 # NUEVO
    ├── middlewares/
    │   ├── authenticate-jwt.middleware.ts         # TOCAR — usa verifyAccessToken()
    │   └── csrf.middleware.ts                     # (sin cambio: Bearer ya está exento desde MOB-01)
    ├── realtime/
    │   ├── socket.gateway.ts                      # TOCAR — handshake.auth.token o cookie
    │   └── socket.gateway.test.ts                 # NUEVO (o ampliar el existente)
    ├── app.ts                                     # TOCAR — app.use('/api/devices', deviceRoutes)
    └── worker.ts                                  # TOCAR — Worker de la cola push
docs/
├── integrations/push.md                           # NUEVO — Expo, Ley 1581, recibos, límites
├── api-contract.md                                # TOCAR — /api/devices y handshake del socket
└── data-model.md                                  # TOCAR — colección device_tokens
```

## Contratos

### Verificación del access token (`features/auth/access-token.ts`)

```ts
export interface IAccessClaims {
  sub: string;
  tenantId: string | null;      // null = superadmin
  rol: SafeUser['rol'];
  rolEmpresa?: RolEmpresa;      // resolverRolEmpresa(payload) si rol === 'admin'
  iat: number | undefined;
}
/** jwt.verify + rechaza typ === REFRESH_TOKEN_TYPE. null si es inválido. Sin I/O. */
export function verifyAccessToken(token: string): IAccessClaims | null;
```

`authenticateJWT` y el gateway la usan; la consulta de revocación (`isTokenRevoked`) sigue en cada
uno porque es asíncrona y su manejo de error difiere (HTTP 401 vs `next(new Error)`).

### Socket (`socket.gateway.ts`, el `io.use` de la línea 45)

```ts
function readHandshakeToken(socket: Socket): string | undefined {
  const auth = socket.handshake.auth as Record<string, unknown> | undefined;
  if (auth && 'token' in auth) return typeof auth.token === 'string' ? auth.token : undefined; // sin caída a cookie
  return parseCookies(socket.handshake.headers.cookie)['token'];
}
```

- Sin token → `'No autenticado.'`. `verifyAccessToken` null → `'Token inválido o expirado.'`.
- `tenantId` null (superadmin) → `'Token sin tenant.'` (como hoy).
- Revocado → `'Sesión revocada.'`. Los rooms siguen siendo `tenant:<tenantId>` y `asesor:<sub>`.
- CORS no cambia: un cliente nativo no envía `Origin`.

### Tipos (`device.types.ts`)

```ts
export const MOBILE_PLATFORMS  // reexporta el de auth.types (MOB-01), no se duplica
export interface IDeviceToken {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  deviceId: string;            // el de MOB-01 (uuid por instalación)
  platform: MobilePlatform;
  token: string;               // ExponentPushToken[...]
  appVersion: string;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
export type RegisterDeviceDTO = z.infer<typeof registerDeviceSchema>['body'];
export interface IDeviceResponse { deviceId: string; platform: MobilePlatform; appVersion: string; lastSeenAt: string; }
```

La respuesta **no** devuelve el token de push.

### Modelo (`device.model.ts`, colección `device_tokens`)

| Índice | Para qué |
|---|---|
| `{ tenantId, userId, deviceId }` único | Un registro por dispositivo y usuario; upsert del alta |
| `{ tenantId, token }` único | Un token pertenece a un solo usuario dentro de la empresa |
| `{ tenantId, userId }` | Envío y limpieza por usuario |
| `{ lastSeenAt: 1 }` TTL `expireAfterSeconds: 60 días` | Dispositivos abandonados |

`tenantId` requerido e indexado. Solo `*Scoped`.

### Validación (`device.validation.ts`)

```ts
registerDeviceSchema = z.object({ body: z.object({
  deviceId: z.string().uuid(),
  platform: z.enum(MOBILE_PLATFORMS),
  token: z.string().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/).max(200),
  appVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
}).strict() });
removeDeviceSchema = z.object({ params: z.object({ deviceId: z.string().uuid() }) });
```

### Servicio (`device.service.ts`)

```ts
registerDevice(tenantId, userId, dto): Promise<IDeviceResponse>
  // 1. deleteManyScoped(DeviceToken, tenantId, { token, userId: { $ne: userId } })
  // 2. findOneAndUpdateScoped({ userId, deviceId }, { $set: {...dto, lastSeenAt: now} }, { upsert: true, new: true })
  //    Carrera del índice { tenantId, token } (E11000) → un reintento.
removeDevice(tenantId, userId, deviceId): Promise<void>            // deleteOneScoped, idempotente
removeUserDevices(tenantId, userId, session?): Promise<void>       // deleteManyScoped con session
removeTokens(tenantId, tokens: string[]): Promise<void>            // DeviceNotRegistered
listUserTokens(tenantId, userId): Promise<string[]>                // para el worker
```

`deleteManyScoped` acepta `options: { session? }` (mismo cambio que MOB-01 hizo en `updateManyScoped`).

### Rutas (`device.routes.ts`, montadas en `/api/devices`)

| Método | Ruta | Cadena | Respuesta |
|---|---|---|---|
| POST | `/` | `authenticateJWT → requireTenant → authorize(['admin']) → validate(registerDeviceSchema)` | `200 IDeviceResponse` |
| DELETE | `/:deviceId` | `authenticateJWT → requireTenant → authorize(['admin']) → validate(removeDeviceSchema)` | `204` |

`userId` y `tenantId` salen de `req.user`. CSRF: el móvil va con Bearer (exento desde MOB-01).

### Push

```ts
// integrations/push/push-provider.interface.ts
export type PushEventType = 'message.new' | 'conversation.assigned' | 'conversation.handoff';
export interface IPushPayload { type: PushEventType; conversationId: string; }
export interface IPushSendResult { tickets: IPushTicket[]; invalidTokens: string[]; }
export interface IPushReceiptResult { invalidTokens: string[]; }
export interface IPushProvider {
  send(tokens: string[], payload: IPushPayload): Promise<IPushSendResult>;
  checkReceipts(tickets: readonly IPushTicket[]): Promise<IPushReceiptResult>;
}
```

- `createExpoPushProvider(fetchFn = fetch)`: llama a la API HTTP de Expo (`/--/api/v2/push/send`, hasta
  100 mensajes por petición, y `/--/api/v2/push/getReceipts`, hasta 1000 ids) con `fetch` de Node y
  timeout de 10 s; `Authorization: Bearer EXPO_ACCESS_TOKEN` si está definido. Descarta los tokens con
  formato inválido. Mensaje: `title: 'SofiApp'`, `body: PUSH_MESSAGES[type]`,
  `data: { type, conversationId }`, `sound: 'default'`, `priority: 'high'`. HTTP no 2xx o `errors` a
  nivel de petición → lanza (BullMQ reintenta). `DeviceNotRegistered` en el ticket o en el recibo →
  `invalidTokens`. **Sin SDK:** son dos endpoints y evita una dependencia nueva.
- `push.messages.ts`: `Record<PushEventType, string>` con los textos fijos en español.

### Cola (`config/queues.ts`)

```ts
PUSH_QUEUE_NAME = 'push'
PUSH_SEND_JOB = 'send'          // { tenantId, userId, payload }
PUSH_RECEIPTS_JOB = 'receipts'  // { tenantId, tickets }, delay 15 min
PUSH_JOB_OPTS = { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 1000, removeOnFail: 5000 }
```

`enqueuePush(tenantId, userId, payload): void` (`services/push/push.enqueue.ts`): nunca lanza ni espera a
Redis (`add` sin `await`, con `.catch` que loguea);
para `message.new` añade `deduplication: { id: 'msg-<tenantId>-<userId>-<conversationId>', ttl: 60_000 }`.
Se llama **después** de `publishRealtime` / `createNotification`.

### Worker (`workers/push.processor.ts`)

`send`:
1. Tenant con `estado === 'suspendido'` → termina sin enviar (consulta por `_id` del tenant, que es
   la colección raíz).
2. `listUserTokens(tenantId, userId)`; si no hay, termina.
3. `provider.send(tokens, payload)`; `removeTokens(invalidTokens)`.
4. Si hay tickets, encola `receipts` con delay de 15 min.

`receipts`: `provider.checkReceipts(tickets)` → `removeTokens(invalidTokens)`.

El procesador recibe el `IPushProvider` por parámetro (como `GeminiProvider` en `ai-reply`), así los
tests usan un proveedor falso; el agendado de recibos también se inyecta. `worker.ts` instancia
`createExpoPushProvider()` y un `Worker` con
concurrencia 5.

### Puntos de enganche (`conversation.service.ts`)

| Dónde | Condición | Evento |
|---|---|---|
| `notifyInboundMessage` (después de `publishRealtime`) | `source.asesorId` y `iaHabilitada === false`, no es de prueba | `message.new` al asesor |
| `assignConversation` (rama real, si `asignadoA`) | después de `publishRealtime` | `conversation.assigned` a `asignadoA` |
| `handoffConversation` (rama `!yaTeniaAsesor && destino`) | después de `publishRealtime` | `conversation.handoff` a `destino` |

Las ramas de prueba (`ownerDePrueba`) retornan antes: no encolan.

### Limpieza (`auth`)

- `mobileLogout`: con las claims del refresh, `findFamilyDevice(tenantId, fam)` → `{ userId, deviceId }`
  → `removeDevice`. Sigue siendo idempotente (`204` siempre).
- `revokeUserSessions(tenantId, userId, session)`: tras revocar refresh, `removeUserDevices(..., session)`.

## Notas

- **Aislamiento**: todo acceso a `device_tokens` por `*Scoped`; el worker usa el `tenantId` del job,
  que nació de un token (REST) o del tenant ya resuelto del entrante. La deduplicación incluye el
  `tenantId` en su id.
- **Ley 1581**: `docs/integrations/push.md` registra a Expo como encargado, lo que recibe y lo que no.
  Antes de producción, revisar que la política de privacidad lo mencione (pregunta abierta).
- **Sin cambio de contrato para la web**: el handshake por cookie y los eventos no cambian.
- `EXPO_ACCESS_TOKEN` es opcional: solo hace falta si se activa *enhanced push security* en Expo.
- Los textos visibles del push son genéricos a propósito: con la pantalla bloqueada no exponen quién
  escribió ni qué.

## Verificación

```
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
```

Prueba manual (opcional, sin app): conectar `socket.io-client` con `auth: { token }` tras
`/api/auth/mobile/login`; registrar un token de Expo de un dispositivo de prueba y asignarle una
conversación.
