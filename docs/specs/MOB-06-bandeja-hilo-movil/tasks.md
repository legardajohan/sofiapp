# MOB-06 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-06`, creada desde `mobile`
> (con MOB-05 ya fusionado, PR #70); el PR va hacia `mobile`.

## Implementación

### 0. Rama
- [x] `git switch -c feat/MOB-06 origin/mobile` (sin upstream; se publica con `git push -u` al cerrar).

### 1. `@sofiapp/shared/inbox`
- [x] `src/inbox/inbox.types.ts`:
  - Mover desde la web `ConversationDTO`, `MessageDTO`, `MediaDTO`, `EstadoMedia`,
    `PreviewEnlaceDTO`, `TipoMensaje`, `TIPOS_MENSAJE`, `FiltroBandeja`, `EstadoComercial`,
    `Paginated` y los eventos `Realtime*`.
  - Crear `InboxFilters`, `ThreadQuery`, `TagDTO`, `TenantUserDTO` e `InboxRealtimeEvent`.
  - Llevar la forma mínima de handoff (motivo y condición) que usa `ConversationDTO`.
- [x] `src/inbox/inbox.schemas.ts`: `conversationListQuerySchema` y `threadQuerySchema` (`before`
      objectId opcional).
- [x] `src/inbox/index.ts` + `exports["./inbox"]` en `package.json`. Nunca exportar desde la raíz.
- [x] `SOCKET_ERROR_CODES` (`TOKEN_INVALID`, `SESSION_REVOKED`, `UNAUTHENTICATED`) en
      `access-errors.ts`, re-exportado en `./auth`.

### 2. `@sofiapp/core`
- [x] `media.ts`: `formatFileSize`, `formatDuration`, `fileFormatLabel` y `hasFile`, portadas de
      `inbox/lib/media.ts` y `audio.ts` con los mismos resultados. Exportar en `index.ts`.
- [x] `media.test.ts`: mismos casos que los tests de la web de esas funciones.

### 3. Backend — cursor del hilo y códigos del socket
- [x] `conversation.validation.ts`: `threadSchema` compone `threadQuerySchema`. La query de lista
      compone `conversationListQuerySchema`, sin cambiar defaults ni máximos.
- [x] `conversation.types.ts`: `ThreadQuery` con `before?`.
- [x] `conversation.service.ts` `getThread`:
  - Rama con `before`: ancla con `findOneScoped(Message, tenantId, { _id: before, clienteId })`, o
    404 `Mensaje no encontrado.`
  - Filtro `(createdAt, _id) <` ancla y orden `{ createdAt: -1, _id: -1 }`.
  - Invertir el resultado, `page: 1`.
  - Desempate por `_id` también en la rama de offset.
- [x] Revisar con `explain` el índice `{ tenantId, clienteId, createdAt }` de `message.model.ts`.
      Agregar `_id` solo si hay `SORT` en memoria.
      → Resultado: el orden `{ createdAt: -1, _id: -1 }` necesita `_id` en el índice para no ordenar en
      memoria. Se cambió a `{ tenantId, clienteId, createdAt, _id }`; el índice viejo se borra a mano
      donde exista.
- [x] `realtime/socket.gateway.ts`: `err.data.code` en cada rechazo, sin cambiar los mensajes.
- [x] `seed/seed-thread-1000.ts` + script `seed:thread-1000`. Se niega a correr en producción.

### 4. `@sofiapp/api-client`
- [x] `package.json`: `peerDependencies` `react` y `@tanstack/react-query` (catálogo), y las mismas
      en `devDependencies`.
- [x] `inbox.api.ts`: `createInboxApi(transport)`.
  - `listConversations` y `listMessages` (con `before`).
  - `markConversationRead`, `listTags` y `listTenantUsers({ active })`.
  - Rutas sin `/api` y sin `tenantId`.
- [x] `inbox.keys.ts`: `inboxKeys` con los prefijos actuales (`conversations`, `thread`, `tags`,
      `users`).
- [x] `inbox.hooks.ts`: `createInboxHooks(api)`.
  - `useConversations` (infinita por página) y `useMessages` (infinita hacia atrás con `before`).
  - `useMarkConversationRead`, `useTags` y `useTenantUsers({ includeInactive })`.
- [x] `inbox.realtime.ts`: `applyInboxEvent(queryClient, event)` según D5. `message:updated`
      reemplaza por id dentro de `InfiniteData`.
- [x] `media-url.ts`: `resolveMediaUrl(apiBaseUrl, urlArchivo)`.
- [x] `bearer.transport.ts`: `refreshAccessToken()`, que reutiliza la renovación única y devuelve
      `null` si la sesión terminó.
- [x] Exportar todo en `index.ts`. `pnpm --filter @sofiapp/api-client lint` en verde: sin RN, Expo,
      DOM ni billing.

### 5. Web — migración sin cambio visible
- [x] Antes de escribir, invocar `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design`: se toca `ConversationThread.tsx` (regla 7).
- [x] `src/api/inbox-client.ts`: `inboxApi` e `inboxHooks` sobre el transporte de cookie.
- [x] `inbox/types.ts` re-exporta de `@sofiapp/shared/inbox`, con alias `InboxFiltros` →
      `InboxFilters`. Assistant-sandbox importa `MessageDTO` de shared.
- [x] `inbox/api.ts`: `fetchConversations`, `fetchThread` y `markConversationRead` delegan, con la
      misma firma.
- [x] `useConversations.ts` y `useThread` delegan en `inboxHooks`. La forma que recibe `InboxPage` no
      cambia. `ConversationThread.tsx` lee los mensajes aplanados.
- [x] `useInboxRealtime.ts` delega en `applyInboxEvent`. Ajustar `useInboxRealtime.test.tsx` a
      `InfiniteData`.
- [x] `tags/api.ts` `fetchTags` y `users/api.ts` `fetchTenantUsers*` delegan.
- [x] `inbox/lib/media.ts` y `audio.ts` usan `@sofiapp/core` donde coincida; lo que depende del DOM
      se queda.
- [x] Lo migrado usa `isApiError`/`apiErrorMessage` en lugar de `axios.isAxiosError`.

### 6. Móvil — dependencias
- [x] `npx expo install @shopify/flash-list @react-native-community/netinfo expo-image expo-audio expo-video`
      y `pnpm add socket.io-client`.
      → FlashList 2.3, NetInfo 12, expo-image/audio/video 58; plugins en `app.config.ts` (`expo-audio` sin micrófono).
- [x] Confirmar que FlashList soporta `maintainVisibleContentPosition` y `onStartReached` (pregunta
      abierta 1); anotar aquí el resultado.
      → Sí: FlashList 2.3 tipa `maintainVisibleContentPosition.startRenderingFromBottom` y `onStartReached` (typecheck en verde).
- [x] Mocks de los módulos nativos en `jest.setup.js`; mapeos ESM en `jest.config.js` si hacen falta.
- [ ] Recompilar el dev client: `pnpm --filter @sofiapp/mobile android`.

### 7. Móvil — tiempo real y red
- [x] `src/lib/api.ts`: `inboxApi`. `src/inbox/hooks.ts`: `inboxHooks`.
- [x] `src/realtime/socket.ts`:
  - `auth` como función que lee el token en memoria, `transports: ['websocket']`.
  - `TOKEN_INVALID` → `refreshAccessToken()` y reconectar.
  - `SESSION_REVOKED` o `io server disconnect` → `access-unavailable`.
  - Se conecta al entrar en `signed-in` y se cierra en el logout.
- [x] `src/realtime/use-realtime.ts`:
  - Los 5 eventos llaman a `applyInboxEvent`.
  - En `connect` y al volver `AppState` a `active`, invalidar la bandeja y el hilo abierto.
- [x] `src/lib/online-manager.ts`: `onlineManager` ↔ NetInfo.
- [x] `src/components/offline-banner.tsx`: «Sin conexión», con `accessibilityLiveRegion`.

### 8. Móvil — bandeja
- [x] Antes de escribir, invocar `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design` (§2.6).
- [x] `inbox-filters.store.ts`: la vista inicial sale del rol (asesor → «Mías»; los demás →
      «Todas»).
- [x] `inbox-screen.tsx`:
  - Cabecera con acceso a Ajustes y aviso sin conexión.
  - Chip resumen de filtros.
  - FlashList con scroll infinito y deslizar para refrescar.
  - Esqueletos de carga, vacío con «Limpiar filtros» y error con «Reintentar».
- [x] `conversation-row.tsx`:
  - Iniciales, nombre o teléfono, vista previa, `formatShortTime` y no leídos.
  - Asignado, etiquetas (2 + N) y Sofi o transferencia.
  - `accessibilityLabel` completo y área táctil ≥ 44.
- [x] `inbox-filters.tsx`:
  - Hoja con Vista, Estado, Etiqueta y Asignado a (agrupado con `groupOptions`, con inactivos y
    «Sin asignar»).
  - Usar `react-native-reusables` donde exista el componente.
      → `RadioGroup` de react-native-reusables (vendorizado sobre `@rn-primitives/radio-group`) en un `Modal`; RN reusables no trae hoja inferior.
- [x] `app/(app)/index.tsx` → `InboxScreen`. Borrar `inbox-placeholder-screen.tsx`.

### 9. Móvil — hilo y burbujas
- [x] `app/(app)/conversations/[id].tsx` + registro en `app/(app)/_layout.tsx` (cabecera con nombre o
      teléfono).
- [x] `thread-screen.tsx`:
  - FlashList que arranca abajo; `onStartReached` → página anterior.
  - `getItemType` por `tipo`.
  - Marca como leída al abrir.
  - Esqueletos, vacío y error.
- [x] `message-bubble.tsx` (`React.memo`): lado por `direccion`; etiqueta Sofi, Campaña o
      Plantilla; texto, enlace y respaldo de `sticker`/`otro`.
- [x] `bubbles/image.tsx`: `expo-image` con proporción reservada y visor. Un 403 refresca el hilo una
      vez.
- [x] `bubbles/video.tsx` + `media-viewer.tsx`: tarjeta → modal con `expo-video`.
- [x] `bubbles/audio.tsx` + `audio-player.store.ts`: `expo-audio`, una reproducción a la vez,
      `formatDuration`.
- [x] `bubbles/document.tsx`: nombre, formato y tamaño → `Linking.openURL`.
- [x] `bubbles/media-state.tsx`: pendiente y fallida con `media.error`.

### 10. Rendimiento
- [ ] `pnpm --filter @sofiapp/api seed:thread-1000` y abrir esa conversación en el emulador.
- [ ] Recorrer los 1.000 mensajes con el monitor de rendimiento. Anotar los FPS de JS y de UI y
      cualquier zona en blanco o salto.

### 11. Documentación
- [x] `docs/api-contract.md` §7:
  - Visibilidad real: los eventos de la bandeja van a todo el tenant.
  - Códigos del `connect_error`.
  - `before` en el hilo.
- [x] `docs/plans/07-app-movil.md`: criterio 1 de MOB-06 ajustado a D1.
- [x] `apps/mobile/CLAUDE.md`: estado MOB-06; en §6, lo ya extraído (bandeja, hilo, etiquetas,
      usuarios, hooks).
- [x] `apps/frontend/CLAUDE.md`: la bandeja (lectura) va por `api-client`; la clave del hilo es
      `InfiniteData`.

## Tests

### Aislamiento (obligatorio) — `conversation.thread-cursor.test.ts`
- [x] `before` con el id de un mensaje de **otro tenant** → 404 y ningún mensaje ajeno.
- [x] `before` con el id de un mensaje de **otra conversación** del mismo tenant → 404.

### Backend — casos
- [x] Sin `before`: misma respuesta que hoy (página 1, de vieja a nueva).
- [x] Con `before`: devuelve exactamente los `limit` anteriores, sin repetir el ancla.
- [x] Recorrido completo por cursor de N mensajes con `createdAt` iguales → sin duplicados ni
      huecos.
- [x] Un mensaje nuevo insertado a mitad del recorrido no corre las páginas siguientes.
- [x] `before` no es un objectId → 400.
- [x] Gateway: token vencido → `data.code = 'TOKEN_INVALID'`; sesión revocada → `SESSION_REVOKED`;
      sin token → `UNAUTHENTICATED`. Los mensajes no cambian.

### Paquetes — vitest
- [x] `core/media`: tamaños, duraciones y etiquetas de formato.
- [x] `inbox.api`: rutas, query params (`before`, filtros, `activo=false`) y ningún `tenantId`.
- [x] `inbox.hooks` con un `QueryClient` de prueba:
  - `useMessages` pide la página anterior con `before` = el más viejo y se detiene con
    `data.length < limit`.
  - `useConversations` pagina mientras `page * limit < total`.
- [x] `applyInboxEvent`: `message:updated` reemplaza solo ese mensaje dentro de las páginas; los
      demás eventos invalidan las claves esperadas.
- [x] `resolveMediaUrl`: relativa, absoluta y `null`.
- [x] `refreshAccessToken`: renovación única con llamadas simultáneas; `null` y `AccessEvent` cuando
      el refresh falla.

### Web
- [x] `useInboxRealtime.test`, `ConversationList.test` y `MessageBubble.test` en verde, adaptados
      solo a la forma `InfiniteData`.

### Móvil — RNTL (`await render`/`fireEvent`, RNTL 14)
- [x] Bandeja: esqueleto → filas; vacío con filtros → «Limpiar filtros»; error → «Reintentar».
- [x] Filtros: la vista inicial del asesor es «Mías»; elegir estado o etiqueta cambia la query.
- [x] Un `message:new` simulado refresca la lista.
- [x] Hilo: una burbuja por cada tipo (texto, enlace, imagen, video, audio, documento, pendiente,
      fallida, `otro`); abrir llama a marcar como leída.
- [x] Una imagen con 403 refresca el hilo una sola vez.
- [x] Sin red: aparece «Sin conexión».
- [x] Socket: `TOKEN_INVALID` → renueva y reconecta; `SESSION_REVOKED` → `access-unavailable`.

### E2E
- [x] `apps/mobile/.maestro/open-conversation.yaml`: login → bandeja → abrir la primera conversación
      → se ve el hilo → volver. Se corre a mano con un dev build.

## Verificación final
- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde.
- [x] `pnpm --filter @sofiapp/core test lint` y `pnpm --filter @sofiapp/api-client test lint` en
      verde.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y los tests de la web en
      verde.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` en verde (anti-billing y tokens).
- [ ] Prueba manual en el emulador de Android:
  - Bandeja y filtros, y un mensaje en vivo.
  - Modo avión y segundo plano.
  - Token vencido (`JWT_MOBILE_ACCESS_EXPIRES_IN=1m`).
  - Media de cada tipo y URL vencida.
  - Claro y oscuro.
- [ ] Medición de los 1.000 mensajes anotada en la tarea 10.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: solo `*Scoped`, `tenantId` del token, test de
      aislamiento del cursor.
- [x] `git status` sin capturas (`*.png`/`*.jpg`) sueltas.

## Definición de "hecho"
- Los 9 criterios del `spec.md` se cumplen y tienen un test que los respalda. El 6 (fluidez) y el 8
  (tema) llevan además la medición y la revisión visual.
- La web se comporta igual que antes de la migración.
- `spec.md` en **Estado:** implementado.
- PR de `feat/MOB-06` hacia `mobile` con merge commit.
