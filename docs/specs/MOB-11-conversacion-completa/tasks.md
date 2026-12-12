# MOB-11 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-11`, creada desde
> `mobile` (MOB-10 ya fusionado, PR #75); el PR va hacia `mobile`.

## Implementación

### 1. Paquetes compartidos
- [x] `@sofiapp/shared/inbox`: `AiInterestLevel`, `AiTrafficLightDTO`, `SummaryDTO`,
      `ConversationPermissionsDTO`, `ConversationOverviewDTO` (copiados de la web, campos legados
      intactos).
- [x] `@sofiapp/shared/send-window`: `SendCategory`, `SendCategoryStatusDTO`,
      `SendWindowStatusDTO`; subruta en `package.json`.
- [x] `@sofiapp/core`: `formatReopening` (con `localDate`/`addDays`) y `HANDOFF_REASON_LABEL`, con
      tests (hoy, mañana, otro día, sin apertura, zona distinta a la del dispositivo).
- [x] `@sofiapp/api-client`: `setAiEnabled`, `getOverview`, `applyTrafficLight`, `retryMedia` en
      `conversationActionsApi`; `createSendWindowApi`, `reopeningFromError`, `sendWindowKeys`,
      `createSendWindowHooks` (`useSendWindowStatus`, `useSendWindowClosed`); hooks `useOverview`,
      `useSetAiEnabled` (optimista), `useApplyTrafficLight`, `useRetryMedia`; exportar en `index.ts`.

### 2. Backend (solo tests, sin código de feature)
- [x] `conversation.mobile-actions.isolation.test.ts` (rutas): `PATCH /:id/ia` desde otro tenant → 404 y sin cambios.
- [x] Mismo archivo: `POST /api/media/:id/reintentar` desde otro tenant → 404 y sin encolar.

### 3. Web — migración
- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` (regla 7),
      aunque el cambio no sea visual.
- [x] `features/inbox/types.ts`: alias de los tipos de shared.
- [x] `features/inbox/api.ts`: overview, semáforo, reintento y Sofi delegan en `conversationActionsApi`.
- [x] `features/send-window`: tipos de shared, `fetchSendWindowStatus` con `createSendWindowApi`,
      `STATUS_KEY` = `sendWindowKeys.status`, `textoReapertura`/`cuandoAbre` con `formatReopening`,
      rama `ApiError` con `reopeningFromError`.
- [x] `features/handoff/types.ts`: `MOTIVO_LABEL` = `HANDOFF_REASON_LABEL`.
- [x] `api/inbox-client.ts`: `sendWindowApi`.

### 4. Móvil — diseño y base
- [x] Skills de `apps/mobile/CLAUDE.md` §2.6 antes de escribir componentes (`expo:expo-overview` →
      las que derive, `expo:expo-animation`; criterio de `impeccable:impeccable` y
      `frontend-design:frontend-design`).
- [x] `components/ui/switch.tsx` de react-native-reusables, con tokens. Vendorizado a mano sobre
      `@rn-primitives/switch` (instalado con `npx expo install`), con la forma de los demás `ui/`.
- [x] `inbox/tag-chip.tsx`: extraer `TagChip` de `conversation-row.tsx`.
- [x] `lib/api.ts` y `inbox/hooks.ts`: `sendWindowApi` y `sendWindowHooks`.

### 5. Móvil — hilo
- [x] `thread-screen.tsx`: cabecera desde `useOverview` con la lista cacheada como respaldo (D6).
- [x] `thread/sofi-toggle.tsx`: chip + `Switch` + `AlertDialog` en los dos sentidos; optimista con
      reversión y motivo (D4, D5).
- [x] `thread/intent-strip.tsx`: reglas de `IntentStrip`, «Aplicar» con 409 legible (D7).
- [x] `thread/handoff-notice.tsx` y `thread/send-window-notice.tsx`, en tono neutro (D8).
- [x] `composer/composer.tsx`: `blocked: null | 'window24h' | 'sendWindow'`.
- [x] `composer/send-runner.ts`: 423 → refrescar estado y frase de reapertura.
- [x] `media-context.tsx`, `bubbles/media-state.tsx`, `message-bubble.tsx`: «Reintentar» (D9).
- [x] `inbox-filters.store.ts`: «Sofi activa» (D10).
- [ ] Revisar cada pantalla nueva en light y dark **en el dev build** (pendiente: solo tokens
      semánticos, sin colores fijos salvo el de la etiqueta, que es dato; falta mirarlo en un teléfono).

### 6. Docs
- [x] `docs/plans/07-app-movil.md`: «Lo que decidió la spec» en el alcance de MOB-11.
- [x] `docs/api-contract.md`: nota en `GET /send-window/status` (también lo usa el móvil).

## Tests

- [x] **Aislamiento (backend):** `ia` y `reintentar` desde otro tenant → 404; los de `overview`
      (`conversation.overview.routes.test.ts`) y `semaforo` (`ai-semaforo.isolation.test.ts`)
      siguen en verde.
- [x] `@sofiapp/core`: `formatReopening`.
- [x] `@sofiapp/api-client`: rutas y métodos de las llamadas nuevas; `reopeningFromError` (423 con y
      sin apertura, otro status → `undefined`); `useSetAiEnabled` (optimista, reversión al fallar,
      borra `handoff` al activar); `useSendWindowClosed` (abierto mientras carga o si falla).
- [x] Web: `IntentStrip`, `ventana-cerrada`, `InboxFilters` y `ConversationList` en verde, sin
      cambios en sus aserciones.
- [x] RNTL `sofi-toggle`: muestra el estado; tocar abre la confirmación; cancelar no llama; confirmar
      cambia al instante; un fallo revierte y muestra el motivo.
- [x] RNTL `intent-strip`: sin clasificación no pinta nada; etiqueta borrada no pinta nada; pendiente
      muestra «Aplicar» y lo llama; aplicada muestra la hora; 409 muestra el mensaje.
- [x] RNTL avisos: traspaso con condición y con motivo; fuera de horario con la frase de reapertura y
      compositor bloqueado; con la consulta fallida el compositor sigue habilitado.
- [x] RNTL `media-state`: «Reintentar» llama `retry(messageId)` y se deshabilita mientras reintenta.
- [x] RNTL filtro: «Sofi activa» envía `filtro=sofi`.
- [x] RNTL `thread-screen`: la cabecera sale del overview aunque la conversación no esté en la lista.
- [x] Maestro `.maestro/sofi-and-notices.yaml`.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde (3463 tests;
      `inbound-message.processor.test.ts` › «una ráfaga de tres mensajes comparte un único jobId»
      falló una vez bajo la carga de la corrida completa y pasa 33/33 aislado tres veces: depende de
      una ventana de tiempo, ajeno a MOB-11).
- [x] `pnpm --filter @sofiapp/web build`, `lint` y `test` en verde.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` en verde (anti-billing y tokens).
- [x] Tests de `@sofiapp/api-client` y `@sofiapp/core` en verde.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: ninguna consulta nueva a Mongo; el `tenantId`
      sale del token en todas las rutas consumidas.
- [ ] Prueba manual de `plan.md` § Verificación en el dev build, light y dark.
- [x] `git status` sin capturas sueltas.

## Definición de "hecho"

- Los 12 criterios de `spec.md` se cumplen y cada uno tiene su test o su paso manual.
- La web no cambia de comportamiento y usa el mismo código que el móvil para Sofi, overview,
  semáforo, reintento y horario de envío.
- `spec.md` pasa a `**Estado:** implementado`.
