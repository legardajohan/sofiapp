# MOB-06 — Plan técnico

> El CÓMO de `spec.md`. Toca cinco áreas:
> - **Paquetes compartidos:** `shared/inbox`, `core/media` y la bandeja en `api-client`.
> - **Backend:** dos retoques retrocompatibles.
> - **Web:** se migra a lo compartido sin cambio visible.
> - **App móvil:** bandeja, hilo y socket.
> - **Documentación.**
>
> Los nombres nuevos van en inglés y los textos de UI, en español (regla 8). Los campos legados de los
> DTO (`nombre`, `telefono`, `noLeidos`, `asignadoA`, `estadoComercial`, `direccion`, `texto`,
> `urlArchivo`, `estado`…) se leen tal cual y no se renombran.

## Archivos a crear / tocar

```
packages/
├── shared/
│   ├── package.json                           # TOCAR — exports["./inbox"]
│   └── src/inbox/
│       ├── index.ts                           # NUEVO
│       ├── inbox.types.ts                     # NUEVO — DTOs, filtros, eventos, Paginated, TagDTO, TenantUserDTO
│       └── inbox.schemas.ts                   # NUEVO — conversationListQuerySchema, threadQuerySchema (con before)
├── core/src/
│   ├── media.ts                               # NUEVO — formatFileSize, formatDuration, fileFormatLabel, hasFile
│   ├── media.test.ts                          # NUEVO
│   └── index.ts                               # TOCAR
└── api-client/
    ├── package.json                           # TOCAR — peerDependencies react y @tanstack/react-query (catalog)
    └── src/
        ├── inbox.api.ts                       # NUEVO — createInboxApi(transport)
        ├── inbox.keys.ts                      # NUEVO — inboxKeys
        ├── inbox.hooks.ts                     # NUEVO — createInboxHooks(api)
        ├── inbox.realtime.ts                  # NUEVO — applyInboxEvent(queryClient, event)
        ├── media-url.ts                       # NUEVO — resolveMediaUrl(apiBaseUrl, urlArchivo)
        ├── bearer.transport.ts                # TOCAR — refreshAccessToken()
        ├── index.ts                           # TOCAR
        └── *.test.ts                          # NUEVO — api, hooks, realtime, media-url, refresh

apps/backend/src/
├── features/conversation/
│   ├── conversation.validation.ts             # TOCAR — threadSchema compone threadQuerySchema (before)
│   ├── conversation.service.ts                # TOCAR — getThread: rama con cursor
│   ├── conversation.types.ts                  # TOCAR — ThreadQuery con before
│   └── conversation.thread-cursor.test.ts     # NUEVO — casos + aislamiento
├── features/message/message.model.ts          # REVISAR — índice { tenantId, clienteId, createdAt } (+ _id si hace falta)
├── realtime/socket.gateway.ts                 # TOCAR — err.data.code en connect_error
├── realtime/socket.gateway.test.ts            # TOCAR — casos de código
└── seed/seed-thread-1000.ts                   # NUEVO — semilla de desarrollo (+ script en package.json)

apps/frontend/src/
├── api/inbox-client.ts                        # NUEVO — inboxApi + inboxHooks sobre el transporte de cookie
└── features/
    ├── inbox/
    │   ├── api.ts                             # TOCAR — fetchConversations, fetchThread, markConversationRead delegan
    │   ├── types.ts                           # TOCAR — re-exporta de @sofiapp/shared/inbox
    │   ├── hooks/useConversations.ts          # TOCAR — delega en inboxHooks
    │   ├── hooks/useThread.ts                 # TOCAR — useThread delega (useMessages); las mutaciones se quedan
    │   ├── hooks/useInboxRealtime.ts          # TOCAR — delega en applyInboxEvent
    │   ├── lib/media.ts, lib/audio.ts         # TOCAR — usan @sofiapp/core/media donde aplique
    │   └── components/ConversationThread.tsx  # TOCAR — lee pages
    ├── tags/api.ts                            # TOCAR — fetchTags delega
    ├── users/api.ts                           # TOCAR — fetchTenantUsers y fetchTenantUsersInactivos delegan
    └── assistant-sandbox/**                   # TOCAR — MessageDTO desde shared

apps/mobile/
├── package.json                               # TOCAR — flash-list, netinfo, expo-image, expo-audio, expo-video, socket.io-client
├── app/(app)/
│   ├── _layout.tsx                            # TOCAR — ruta conversations/[id]
│   ├── index.tsx                              # TOCAR — InboxScreen
│   └── conversations/[id].tsx                 # NUEVO — ThreadScreen
├── src/
│   ├── lib/api.ts                             # TOCAR — inboxApi
│   ├── lib/online-manager.ts                  # NUEVO — onlineManager ↔ NetInfo
│   ├── realtime/socket.ts                     # NUEVO — cliente socket con renovación
│   ├── realtime/use-realtime.ts               # NUEVO — eventos → applyInboxEvent; primer plano y reconexión
│   ├── components/offline-banner.tsx          # NUEVO
│   ├── inbox/
│   │   ├── hooks.ts                           # NUEVO — inboxHooks = createInboxHooks(inboxApi)
│   │   ├── inbox-filters.store.ts             # NUEVO — filtros en Zustand (vista inicial por rol)
│   │   ├── inbox-screen.tsx                   # NUEVO
│   │   ├── conversation-row.tsx               # NUEVO
│   │   ├── inbox-filters.tsx                  # NUEVO — hoja de filtros
│   │   ├── thread-screen.tsx                  # NUEVO
│   │   ├── message-bubble.tsx                 # NUEVO
│   │   ├── bubbles/{image,video,audio,document,media-state}.tsx  # NUEVO
│   │   ├── media-viewer.tsx                   # NUEVO — imagen a pantalla completa y modal de video
│   │   └── audio-player.store.ts              # NUEVO — una reproducción a la vez
│   └── screens/inbox-placeholder-screen.tsx   # BORRAR
└── .maestro/open-conversation.yaml            # NUEVO

docs/
├── api-contract.md                            # TOCAR — §7 visibilidad real y códigos del socket; before en el hilo
├── plans/07-app-movil.md                      # TOCAR — criterio 1 de MOB-06 (D1)
apps/mobile/CLAUDE.md                          # TOCAR — estado MOB-06, §6 lo extraído
apps/frontend/CLAUDE.md                        # TOCAR — la bandeja va por api-client
```

## Contratos

### Compartido (`@sofiapp/shared/inbox`)

- **Tipos.** Se mueven tal cual desde `apps/frontend/src/features/inbox/types.ts`:
  - `ConversationDTO`, `MessageDTO`, `MediaDTO`, `EstadoMedia`, `PreviewEnlaceDTO`.
  - `TipoMensaje` y `TIPOS_MENSAJE`.
  - `FiltroBandeja`, `EstadoComercial`, `Paginated<T>`.
  - Los eventos `RealtimeMessageEvent`, `RealtimeMessageUpdatedEvent`, `RealtimeConversationEvent`,
    `RealtimeAssignedEvent` y `RealtimeReassignedEvent`.
- **Tipos nuevos:**
  ```ts
  export interface InboxFilters {                       // reemplaza a InboxFiltros (alias en la web)
    filtro: FiltroBandeja;
    asignadoA?: string;                                 // id o 'sin_asignar'
    estado?: EstadoComercial;
    etiqueta?: string;
  }
  export interface TagDTO { id: string; nombre: string; color: string; semaforo: SemaforoSlug | null; origen?: 'manual' | 'campana'; campaignId?: string | null }
  export interface TenantUserDTO { id: string; nombre: string; rolEmpresa?: RolEmpresa; activo: boolean }
  export interface ThreadQuery { limit?: number; before?: string }
  export type InboxRealtimeEvent = RealtimeMessageEvent | RealtimeMessageUpdatedEvent | RealtimeConversationEvent | RealtimeAssignedEvent | RealtimeReassignedEvent;
  ```
- **Dependencias de tipos.** `ConversationDTO` usa `TagDTO`, `HandoffMotivo` y `CondicionExtra`, que
  hoy viven en la web. Se mueve solo la forma mínima que usa el DTO (`key`, `nombre` de la condición;
  la unión de motivos). Los tipos completos de handoff y de etiquetas se quedan en la web y
  re-exportan de aquí lo común.
- **Esquemas Zod:** `conversationListQuerySchema` (`page`, `limit` ≤ 100 con default 20, `filtro`,
  `asignadoA`, `estado`, `etiqueta`) y `threadQuerySchema` (`page`, `limit` ≤ 100 con default 50,
  `before` objectId opcional). El backend los compone en `z.object({ body, params, query })`.

### Core (`@sofiapp/core`)

| Función | Origen | Nota |
|---|---|---|
| `formatFileSize(bytes)` | `inbox/lib/media.ts` `formatearTamano` | |
| `formatDuration(seconds)` | `inbox/lib/audio.ts` `formatearDuracion` | |
| `fileFormatLabel(mimeType, fileName)` | `inbox/lib/media.ts` `etiquetaFormato` | |
| `hasFile(message)` | `inbox/lib/media.ts` `llevaArchivo` | genérica sobre `{ tipo, media }` |

Lo que depende de `File`, `MediaRecorder` o `apiUrl` se queda en la web. La hora de la fila usa
`formatShortTime`, que ya está en `core`.

### api-client

```ts
export interface InboxApi {
  listConversations(filters: InboxFilters, page: number): Promise<Paginated<ConversationDTO>>;
  listMessages(conversationId: string, query?: ThreadQuery): Promise<Paginated<MessageDTO>>;
  markConversationRead(conversationId: string): Promise<ConversationDTO>;
  listTags(): Promise<TagDTO[]>;
  listTenantUsers(options?: { active?: boolean }): Promise<TenantUserDTO[]>;
}
export function createInboxApi(transport: HttpTransport): InboxApi;

export const inboxKeys = {
  conversationsRoot: ['conversations'] as const,
  conversations: (filters: InboxFilters) => ['conversations', filters] as const,
  thread: (id: string) => ['thread', id] as const,   // mismo prefijo que hoy (D4)
  tags: ['tags'] as const,
  users: ['users'] as const,
  inactiveUsers: ['users', 'inactivos'] as const,
};

export function createInboxHooks(api: InboxApi): {
  useConversations(filters: InboxFilters): UseInfiniteQueryResult<InfiniteData<Paginated<ConversationDTO>>>;
  useMessages(conversationId: string | null): UseInfiniteQueryResult<InfiniteData<Paginated<MessageDTO>>>;
  useMarkConversationRead(): UseMutationResult<ConversationDTO, unknown, string>;
  useTags(): UseQueryResult<TagDTO[]>;
  useTenantUsers(options?: { includeInactive?: boolean }): { data: TenantUserDTO[] | undefined; isLoading: boolean };
};

export function applyInboxEvent(queryClient: QueryClient, event: InboxRealtimeEvent): void;
export function resolveMediaUrl(apiBaseUrl: string, urlArchivo: string | null): string | null;
```

- **`useConversations`** usa `useInfiniteQuery` con `page`. `getNextPageParam` devuelve la página
  siguiente mientras `page * limit < total`. La web hoy usa una sola página: lee `pages[0]` y no
  llama a `fetchNextPage`, así que no cambia nada.
- **`useMessages`** usa `useInfiniteQuery`. La primera página va sin `before`; las anteriores, con
  `before = id del mensaje más viejo cargado`. `getNextPageParam` (hacia atrás) devuelve `undefined`
  cuando `data.length < limit`. Cada página viene ordenada de vieja a nueva, como hoy.
- **`applyInboxEvent`** sigue la tabla de D5:
  - `message:updated` → `setQueryData` sobre `inboxKeys.thread(id)` y mapea cada página.
  - Los demás eventos invalidan, igual que hoy el `useInboxRealtime` de la web. Eso incluye
    `contact-history` y `conversation-overview`, que solo existen en la web; invalidarlas en el móvil
    no hace nada.
- **`resolveMediaUrl`** concatena `apiBaseUrl` (sin barra final) + `urlArchivo`. Devuelve `null` si
  `urlArchivo` es `null`, y deja la URL tal cual si ya es absoluta.
- **`refreshAccessToken()`** es nuevo en el `BearerTransport`. Usa la renovación única que ya existe
  (cola de 401 simultáneos). Devuelve el access token nuevo, o `null` si la sesión terminó; en ese
  caso emite el `AccessEvent` correspondiente.
- **Dependencias.** `peerDependencies`: `react` y `@tanstack/react-query` (versiones del catálogo);
  las mismas van en `devDependencies` para los tests. `check-shared-packages.mjs` ya permite `react` y
  `@tanstack/react-query`, y sigue prohibiendo React Native, Expo, el DOM y billing.

### Backend

| Método y ruta | Middlewares | Cambio | Respuesta |
|---|---|---|---|
| `GET /api/conversations/:id/messages` | `authenticateJWT → requireTenant → requireCurrentSubscription → authorize(['admin']) → validate(threadSchema)` (sin cambio) | query `before?: objectId` | `Paginated<IMessageResponse>`, cada página de vieja a nueva |

**`getThread` con `before`:**
1. Se busca la conversación con `findByIdScoped`; si no existe → 404, como hoy.
2. Se busca el ancla con `findOneScoped(Message, tenantId, { _id: before, clienteId })`. Si no está
   ahí → 404 `Mensaje no encontrado.`
3. Se toman los mensajes anteriores al ancla:
   `{ clienteId, $or: [{ createdAt: { $lt: ancla.createdAt } }, { createdAt: ancla.createdAt, _id: { $lt: ancla._id } }] }`,
   ordenados por `{ createdAt: -1, _id: -1 }`, con `limit`.
4. Se invierte el resultado, como en la rama de offset.
5. `page: 1`; `total` = el total de la conversación.

Sin `before`, se agrega `_id` como desempate del orden y lo demás queda igual.

- **Índice.** Se usa el que ya existe `{ tenantId, clienteId, createdAt }`. Se agrega `_id` solo si
  el `explain` de la consulta con cursor muestra un `SORT` en memoria.
- **Socket (`socket.gateway.ts`).** Cada `next(new Error(msg))` pasa a llevar
  `Object.assign(err, { data: { code } })`. Los mensajes no cambian:

  | Mensaje actual | `code` |
  |---|---|
  | `'Token inválido o expirado.'` | `TOKEN_INVALID` |
  | `'Sesión revocada.'` | `SESSION_REVOKED` |
  | `'No autenticado.'` / `'Token sin tenant.'` | `UNAUTHENTICATED` |

  Las constantes van en `@sofiapp/shared/auth` (`SOCKET_ERROR_CODES`), junto a
  `SESSION_REVOKED_CODE`.
- **Semilla** `seed:thread-1000`: crea en un tenant de desarrollo una conversación con 1.000
  mensajes alternando tipos, incluida media `disponible` que apunta a archivos locales. Se niega a
  correr con `NODE_ENV=production`.

### Web

- `src/api/inbox-client.ts`: `export const inboxApi = createInboxApi(transport)` sobre el
  `CookieCsrfTransport` de `auth-client.ts`, y `export const inboxHooks = createInboxHooks(inboxApi)`.
- Las funciones `fetchConversations`, `fetchThread`, `markConversationRead`, `fetchTags` y
  `fetchTenantUsers*` mantienen su firma y delegan. Las mutaciones (enviar, asignar, etiquetas,
  Sofi) siguen en axios hasta MOB-07.
- `useConversations` devuelve los datos de la primera página con la misma forma que hoy
  (`{ data: Paginated }`), para no tocar `InboxPage`.
- `useThread` devuelve `pages.flatMap(p => p.data)` en el lugar donde antes estaba `data.data`.
- `useInboxRealtime` llama a `applyInboxEvent` en cada evento y conserva los `socket.on/off`.
- Los errores de lo migrado son `ApiError`. Donde hoy se usa `errorMessage` de axios se cambia a
  `apiErrorMessage` (§6.4).

### Móvil

- **Rutas.** `app/(app)/index.tsx` → `InboxScreen`. `app/(app)/conversations/[id].tsx` →
  `ThreadScreen`, con el encabezado nombre o teléfono y «Volver». Ajustes sigue en la cabecera de la
  bandeja.
- **Filtros** (`inbox-filters.store.ts`, Zustand):
  - La vista inicial sale de `useSessionStore().user.rolEmpresa`: `asesor` → `mios`; los demás →
    `todos`.
  - La hoja de filtros usa `react-native-reusables`, con secciones Vista, Estado, Etiqueta y
    Asignado a.
  - Asignado a se agrupa con `groupOptions` de `@sofiapp/core` e incluye inactivos y «Sin asignar».
  - Un chip resumen muestra los filtros activos, con «Limpiar».
- **Fila (`conversation-row.tsx`).** Sigue lo que muestra la web:
  - avatar con iniciales, nombre o teléfono, `preview ?? 'Sin mensajes'`
  - `formatShortTime(ultimoMensajeAt)` y el contador de no leídos
  - el asignado, hasta 2 chips de etiqueta (+N) y el ícono de Sofi o de transferencia

  Toda la fila es un `Pressable` que abre el hilo, con un `accessibilityLabel` que la describe
  completa.
- **Hilo (`thread-screen.tsx`).**
  - FlashList v2 con `maintainVisibleContentPosition={{ startRenderingFromBottom: true }}`, y
    `onStartReached` → `fetchNextPage`.
  - Al montar llama a `useMarkConversationRead` si `noLeidos > 0`.
  - `keyExtractor` = `message.id`. `getItemType` = `tipo`, para que FlashList recicle por tipo.
- **Burbujas** (`message-bubble.tsx`, con `React.memo` por `id`, `status` y `media.estado`):
  - El lado depende de `direccion`. La etiqueta muestra Sofi, Campaña o Plantilla según `sender` y
    `origen`.
  - `image`: `expo-image` con proporción reservada; un toque abre el visor. Si `onError` devuelve
    403 → `invalidateQueries(inboxKeys.thread(id))` una vez por montaje.
  - `video`: tarjeta con ícono y duración; un toque abre un modal con `VideoView` de `expo-video`.
  - `audio`: `expo-audio` con play/pausa, barra y duración (`formatDuration`). El store garantiza una
    sola reproducción a la vez.
  - `document`: nombre, formato y tamaño (`fileFormatLabel`, `formatFileSize`); un toque abre la URL
    con `Linking.openURL`.
  - `media-state`: pendiente (indicador) y fallida (texto `media.error`).
  - `sticker`/`otro`: «Mensaje no compatible». `enlace`: texto + dominio.
- **Socket (`realtime/socket.ts`).**
  - `io(origin, { auth: (cb) => cb({ token: tokenStore.getAccessToken() }), transports: ['websocket'] })`.
    El `origin` es `EXPO_PUBLIC_API_URL` sin `/api`.
  - `connect_error` con `TOKEN_INVALID` → `await transport.refreshAccessToken()`. Con token, vuelve
    a conectar; con `null`, no hace nada, porque el transporte ya emitió el evento de sesión.
  - `SESSION_REVOKED`, o `disconnect` con motivo `io server disconnect` →
    `useSessionStore.setStatus('access-unavailable')`.
  - Se conecta al entrar en `signed-in` y se cierra en el logout.
- **`use-realtime.ts`.**
  - Escucha los 5 eventos y llama a `applyInboxEvent`.
  - En `connect` (también al reconectar) y cuando `AppState` vuelve a `active`, invalida
    `conversationsRoot` y el hilo abierto.
- **Sin red.** `online-manager.ts` llama a `onlineManager.setEventListener` con NetInfo
  (`isConnected && isInternetReachable !== false`). `offline-banner.tsx` va bajo la cabecera de la
  bandeja y del hilo, con `accessibilityLiveRegion`.
- **Estados.**
  - Carga: esqueletos de filas y de burbujas.
  - Vacío de la bandeja: «No hay conversaciones con estos filtros» y «Limpiar filtros».
  - Vacío del hilo: «Aún no hay mensajes».
  - Error: mensaje con «Reintentar». Nunca se muestra el texto del servidor si es de acceso (§4).
- **Diseño.** Tokens de NativeWind; los íconos toman el color de `useThemeColors()`. Claro y oscuro.
  Antes de escribir cada pantalla se invocan `emil-design-eng`, `impeccable:impeccable` y
  `frontend-design:frontend-design` (§2.6).

## Notas

- **Riesgo de la migración web.** `['thread', id]` pasa de `Paginated` a `InfiniteData`. Toda
  escritura directa sobre esa clave se mueve a `applyInboxEvent` y a los tests. Hoy son
  `useInboxRealtime.ts:63` y `useInboxRealtime.test.tsx`. Las invalidaciones por prefijo siguen
  funcionando.
- **Envíos de la web.** `useSendReply` y los demás invalidan `['thread', id]`. Con la query infinita,
  el refetch vuelve a pedir las páginas cargadas (en la web, solo la primera). El comportamiento no
  cambia.
- **Eventos a todo el tenant (D1).** Un asesor recibe los eventos de todas las conversaciones del
  tenant. Invalidar solo refresca las queries activas, así que no genera peticiones de más.
- **Recompilar.** `expo-image`, `expo-audio`, `expo-video`, NetInfo y FlashList tienen código
  nativo: hay que recompilar el dev client (`pnpm --filter @sofiapp/mobile android`).
- **Jest.** Los paquetes que se publican como `.mjs` (como `lucide-react-native`) se mapean a su
  build CJS en `jest.config.js`. Los módulos nativos nuevos se mockean en `jest.setup.js`.
- **Hermes.** Si `URL` no está disponible, `resolveMediaUrl` concatena cadenas, y el dominio de los
  enlaces sale de una expresión regular (pregunta abierta 2).

## Verificación

- `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test`, incluido
  `conversation.thread-cursor.test.ts` con su aislamiento.
- `pnpm --filter @sofiapp/shared build`, `pnpm --filter @sofiapp/core test lint`,
  `pnpm --filter @sofiapp/api-client test lint`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y los tests de la web.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (anti-billing y tokens).
- Manual en el emulador:
  - Recorrido de bandeja e hilo.
  - Un mensaje entrante en vivo.
  - Modo avión → aviso → volver.
  - Segundo plano → volver.
  - Esperar a que venza el token (o acortar `JWT_MOBILE_ACCESS_EXPIRES_IN` en desarrollo, p. ej.
    `1m`) → el socket sigue.
  - Semilla de 1.000 mensajes con el monitor de rendimiento.
- Maestro `open-conversation.yaml`.
