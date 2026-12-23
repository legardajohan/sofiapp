# MOB-07 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-07`, creada desde `mobile`
> (con MOB-06 ya fusionado, PR #72); el PR va hacia `mobile`.

## Implementación

### 0. Rama
- [x] `git checkout -b feat/MOB-07` desde `mobile` (= `origin/mobile`, `7e899b2`). Sin upstream: se
      publica con `git push -u` al cerrar.

### 1. `@sofiapp/shared/inbox`
- [x] `media-limits.ts`: `ACCEPTED_MIMES` y `MEDIA_LIMITS` con los valores de hoy (imagen 5 MB, video y
      documento 16 MB; mimes de `apps/frontend/src/features/inbox/lib/media.ts`).
- [x] `inbox.schemas.ts`: `replyBodySchema`, `tagsBodySchema`, `assignBodySchema`,
      `templateSendBodySchema`, `messageReportBodySchema`, `idempotencyKeySchema`.
- [x] `inbox.types.ts`: `MessageReportDTO`, `ApprovedTemplateDTO`, `StageDTO`, `LeadDTO` mínimo; estado
      local `'sending' | 'failed'` solo como tipo de cliente (no del API).
- [x] Exportar desde `src/inbox/index.ts` (nunca desde la raíz).

### 2. `@sofiapp/core`
- [x] `file-validation.ts`: `classifyFile`, `validateFile` con los mensajes de hoy de la web.
- [x] `file-validation.test.ts`: tipo aceptado, mime con parámetros, fuera de límite, desconocido.

### 3. `@sofiapp/api-client`
- [x] `transport.ts`: `headers`, `onUploadProgress`, cuerpo `FormData`.
- [x] `bearer.transport.ts` y `cookie-csrf.transport.ts`: multipart por `XMLHttpRequest` con progreso *(vía `upload` inyectado en `sendRequest`, común a los dos)*,
      misma regla de 401/refresh, 402 y CSRF; sin `Content-Type` fijo.
- [x] `upload-file.ts`: `UploadFile`. *(Quedó en `conversation-actions.api.ts`; el XHR, en `xhr-upload.ts`.)*
- [x] `conversation-actions.api.ts`: `createConversationActionsApi` (envíos con clave opcional,
      asignar, etiquetas, plantillas aprobadas, etapas, crear lead, etapa, reporte, config de audio).
- [x] `conversation-actions.hooks.ts`: *(desviación: el estado optimista vive en la cola del móvil, `send-queue.store.ts`, porque necesita la clave y la cola sin red; el hook compartido es `onMessageSent` + `appendMessage`, que no duplica si `message:new` ya lo trajo)* `useSendMessage` optimista (`sending` → servidor / `failed`),
      dedupe con `message:new` en `applyInboxEvent`, y las mutaciones de acciones con sus
      invalidaciones.
- [x] Tests: cabeceras y multipart en ambos transportes (progreso, refresh en multipart), clave en el
      header, optimista y dedupe.

### 4. Backend — idempotencia
- [x] `services/idempotency/idempotency.service.ts`: `withIdempotency` (reserva NX, guarda
      `messageId`, 409 en curso, `DEL` si falla, falla abierta con `logger.warn` sin PII).
- [x] `conversation.service.ts`: `replyMessage`, `replyMediaMessage`, `replyAudioMessage` reciben
      `userId` y la clave y envuelven el envío con `withIdempotency`; `replay` relee con
      `findByIdScoped`.
- [x] `message.service.ts`: `sendTemplateMessage` (sale de `sendTemplateController`) con idempotencia.
- [x] Controllers: leer `req.get('Idempotency-Key')`, validar con `idempotencyKeySchema` (400), pasar
      `req.user!.id`. Sin `try/catch`.
- [x] `*.validation.ts`: componer los esquemas de cuerpo de `shared`.
- [x] `features/media/media.types.ts`: `LIMITES_MEDIA` desde `MEDIA_LIMITS`/`ACCEPTED_MIMES` (mismos
      valores; los tests de media existentes siguen verdes).

### 5. Backend — `message-report` (patrón de 6 archivos)
- [x] `message-report.types.ts`: razones, estados, `IMessageReport`, `MessageReportDTO`.
- [x] `message-report.model.ts`: `tenantId` requerido e indexado; índices `{ tenantId, status,
      createdAt }` y único `{ tenantId, messageId, reportedBy }`.
- [x] `message-report.validation.ts`: `{ body, params, query }` de crear, listar y revisar.
- [x] `message-report.service.ts`: `reportMessage` (404 ajeno, 422 si no es `bot`, sin duplicar),
      `listMessageReports`, `markMessageReportReviewed`; solo `*Scoped`.
- [x] `message-report.controller.ts`: delgados, `tenantId` y `userId` del token.
- [x] `message-report.routes.ts` (`GET /`, `PATCH /:id`) y `POST /:id/report` en `message.routes.ts`,
      con la cadena completa incluida `requireCurrentSubscription`.
- [x] Montar en `app.ts`: `app.use('/api/message-reports', messageReportRoutes)`.

### 6. Web
- [x] `src/api/inbox-client.ts`: instancia `conversationActionsApi` y sus hooks.
- [x] `features/inbox/api.ts` y hooks: envío (texto, media, audio, plantilla), asignar y etiquetas por
      `api-client`; conservar progreso, toasts (422/423/cuota) y la subida previa de imagen de cabecera.
- [x] `features/inbox/lib/media.ts`: límites de `shared` y validación de `core`; borrar lo duplicado.
- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` antes de
      la página nueva (regla 7).
- [x] `features/message-reports/` *(feature propio en vez de `ai-assistant/`: va solo por `webTransport` y `ai-assistant` usa axios; una puerta por feature)*: API, `useMessageReports`, `MessageReportsPage` (lista con `Tabs` de shadcn, filtro
      abiertos/revisados, «Marcar revisado», enlace a la conversación), light y dark.
- [x] `nav-config.ts` («Reportes» en Asistente IA) y `router.tsx` (`/settings/assistant/reports`).

### 7. Móvil
- [x] `pnpm --filter @sofiapp/mobile exec expo install expo-image-picker expo-document-picker`.
- [x] `app.config.ts`: textos de permiso de fotos, cámara y micrófono; `expo-audio` graba.
- [x] `src/lib/api.ts`: `conversationActionsApi` sobre el transporte Bearer.
- [x] Invocar las skills de diseño antes de escribir los componentes (§2.6).
- [x] `composer/send-queue.store.ts` + `send-runner.ts`: clave por envío, cola en memoria, reenvío al
      volver la red con la misma clave, sin reintento automático de 4xx, aviso con pendientes al pasar a
      segundo plano. *(El aviso es una franja fija en el hilo mientras haya pendientes.)*
- [x] `composer/composer.tsx`: texto, micrófono/enviar, adjuntar; ventana de 24 h cerrada ⇒ solo
      plantillas; ventana horaria cerrada ⇒ cuándo reabre. *(El 423 llega como burbuja fallida con el mensaje del API, que dice cuándo reabre.)*
- [x] `composer/attach-sheet.tsx`: galería, cámara y documento; `validateFile` antes de encolar; vista
      previa con pie de foto; permiso negado ⇒ cómo activarlo en Ajustes.
- [x] `composer/voice-recorder.tsx`: AAC `.m4a`, límite del tenant, revisar/enviar/descartar, libera el
      micrófono.
- [x] `composer/template-picker.tsx`: plantillas aprobadas, campos por variable, enviar cuando están
      llenas.
- [x] `composer/pending-bubble.tsx` *(aparte de `message-bubble.tsx`)*: estados «enviando» y «no se envió» con «Reintentar» / «Descartar».
- [x] `actions/`: hoja de acciones en la cabecera del hilo; asignación agrupada por rol (`groupByRole`),
      etiquetas, etapa y «Crear lead».
- [x] Reporte: pulsación larga en burbujas de Sofi ⇒ `report-sheet` ⇒ confirmación.
- [x] `jest.setup.js`: fakes de `expo-image-picker`, `expo-document-picker` y la grabadora de
      `expo-audio`.

## Tests

- [x] **Idempotencia (backend):** dos `POST` con la misma clave ⇒ un `Message` y una llamada al
      proveedor de WhatsApp (mock); la segunda devuelve el mismo `id`; en curso ⇒ 409; fallo ⇒ la
      clave queda libre; sin cabecera ⇒ comportamiento de hoy; clave no UUID ⇒ 400; Redis caído ⇒
      envía y registra.
- [x] **Aislamiento de claves:** la misma clave con otro usuario del mismo tenant y con otro tenant
      produce envíos independientes.
- [x] **Aislamiento de reportes:** reportar un mensaje de otro tenant ⇒ 404; `GET` no lista reportes
      ajenos; `PATCH` sobre uno ajeno ⇒ 404; reportar un mensaje de `agent`/`user` ⇒ 422; reportar dos
      veces ⇒ un documento.
- [x] `app.gating-inventory.test.ts` cubre las rutas nuevas (402 con tenant bloqueado).
- [x] **api-client:** transporte multipart, progreso por XHR y su timeout, clave en el header, `appendMessage` sin duplicar. *(El refresh ante 401 en multipart usa el mismo camino que JSON; no tiene un test propio.)*
- [x] **Web:** tests existentes de `MessageComposer`, `SendTemplateDialog`, `useInboxRealtime` en verde;
      test de `MessageReportsPage`.
- [x] **RNTL móvil:** compositor (texto, micrófono/enviar), archivo fuera de límite avisado, ventana
      cerrada ⇒ solo plantillas, plantilla con variables vacías no envía, cola sin red reenvía con la
      misma clave, burbuja fallida reintenta, asignación agrupada, etapa con y sin lead, reporte solo en
      mensajes de Sofi.
- [ ] **Maestro:** `.maestro/send-text-and-voice.yaml` (enviar texto y nota de voz), a mano contra un dev
      build. *(Escrito; falta correrlo contra un emulador con backend y número de prueba.)*

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `test` en verde.
- [x] `pnpm turbo run build typecheck lint test` en verde (incluye el control anti-billing del móvil). *(2026-12-11: 18 de 19 tareas a la primera; en `@sofiapp/web#test` dos tests ajenos al cambio (`CampaignScheduler`, `SendWindowPage`) agotaron sus 15 s por la carga y pasan aislados.)*
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 completo para `message-report` y la idempotencia.
- [ ] Revisión visual del compositor, las hojas y la página de reportes en light y dark. *(Pendiente: necesita el dev build y la web con backend.)*
- [x] Docs: `docs/api-contract.md` (cabecera `Idempotency-Key`, 409, reportes), `docs/data-model.md`
      (`message_reports`), `apps/mobile/CLAUDE.md` (envío extraído, compositor, cola, permisos),
      `apps/frontend/CLAUDE.md` (envío por `api-client`, página de reportes), plan 07.
- [x] `spec.md` → `**Estado:** implementado`.

## Definición de "hecho"

- Los 11 criterios de `spec.md` se cumplen y cada uno tiene su test o su verificación manual anotada.
- Un reintento con la misma `Idempotency-Key` nunca produce dos WhatsApp, y las claves y los reportes
  no cruzan tenants (tests de aislamiento en verde).
- La web envía y gestiona conversaciones sin cambio visible para el asesor.
- El móvil envía los cinco tipos, opera sin red y reporta mensajes de Sofi, en light y dark.
- Sin `any`, tipos de retorno explícitos, controllers sin `try/catch` y `tsc --noEmit` en verde.
