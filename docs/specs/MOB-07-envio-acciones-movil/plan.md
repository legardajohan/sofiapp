# MOB-07 — Plan técnico

> El CÓMO de `spec.md`. Toca cinco áreas:
> - **Backend:** idempotencia de envíos y el feature nuevo `message-report`.
> - **Paquetes compartidos:** cuerpos y límites de media en `shared/inbox`, validación de archivos en
>   `core`, transporte multipart, API y hooks de envío y acciones en `api-client`.
> - **Web:** se migra a lo compartido sin cambio visible, y gana la página de reportes.
> - **App móvil:** compositor, cola, plantillas, acciones y reporte.
> - **Documentación.**
>
> Los nombres nuevos van en inglés y los textos de UI y los `message` de `AppError`, en español (regla
> 8). Los campos legados de los DTO y cuerpos (`texto`, `asignadoA`, `tagIds`, `estado`, `clienteId`,
> `parametros`, `nombre`, `telefono`) se mantienen tal cual: renombrarlos es otra spec.

## Archivos a crear / tocar

```
apps/backend/src/
├── services/idempotency/
│   ├── idempotency.service.ts                 # NUEVO — withIdempotency (Redis, falla abierta)
│   └── idempotency.service.test.ts            # NUEVO — repetición, en curso, fallo libera, aislamiento, Redis caído
├── features/conversation/
│   ├── conversation.controller.ts             # TOCAR — lee Idempotency-Key en reply / media / audio
│   ├── conversation.service.ts                # TOCAR — replyMessage / replyMediaMessage / replyAudioMessage reciben { userId, idempotencyKey }
│   ├── conversation.validation.ts             # TOCAR — reply/tags/assign componen los esquemas de shared
│   └── conversation.idempotency.test.ts       # NUEVO — HTTP: doble envío = un Message y un envío a Meta
├── features/message/
│   ├── message.service.ts                     # TOCAR — sendTemplateMessage (sale del controller)
│   ├── message.controller.ts                  # TOCAR — delgado; lee Idempotency-Key; reportMessageController
│   ├── message.routes.ts                      # TOCAR — POST /:id/report
│   └── message.validation.ts                  # TOCAR — sendTemplateSchema compone el de shared
├── features/message-report/                   # NUEVO — patrón de 6 archivos
│   ├── message-report.types.ts
│   ├── message-report.model.ts
│   ├── message-report.validation.ts
│   ├── message-report.service.ts
│   ├── message-report.controller.ts
│   ├── message-report.routes.ts
│   └── message-report.isolation.test.ts
├── features/media/media.types.ts              # TOCAR — LIMITES_MEDIA lee los límites de shared
└── app.ts                                     # TOCAR — app.use('/api/message-reports', …)

packages/
├── shared/src/inbox/
│   ├── inbox.schemas.ts                       # TOCAR — replyBody, tagsBody, assignBody, templateSendBody, messageReportBody
│   ├── media-limits.ts                        # NUEVO — ACCEPTED_MIMES, MEDIA_LIMITS (bytes), AUDIO_MIMES
│   ├── inbox.types.ts                         # TOCAR — MessageReportDTO, TemplateDTO mínimo, StageDTO, LeadRefDTO
│   └── index.ts                               # TOCAR
├── core/src/
│   ├── file-validation.ts                     # NUEVO — classifyFile, validateFile ({ type, size }) con mensajes en español
│   └── file-validation.test.ts                # NUEVO
└── api-client/src/
    ├── transport.ts                           # TOCAR — HttpRequest.headers, body FormData, onUploadProgress
    ├── bearer.transport.ts                    # TOCAR — multipart por XMLHttpRequest cuando hay FormData
    ├── cookie-csrf.transport.ts               # TOCAR — idem (navegador)
    ├── conversation-actions.api.ts            # NUEVO — createConversationActionsApi
    ├── conversation-actions.hooks.ts          # NUEVO — mutaciones con estado optimista
    ├── upload-file.ts                         # NUEVO — UploadFile = Blob | { uri, name, type }
    ├── conversation-actions.test.ts           # NUEVO
    └── index.ts                               # TOCAR

apps/frontend/src/
├── api/inbox-client.ts                        # TOCAR — conversationActionsApi / hooks
├── features/inbox/api.ts                      # TOCAR — envío y acciones delegan en api-client
├── features/inbox/hooks/{useThread,useAssign,useConversationTags}.ts   # TOCAR
├── features/inbox/components/SendTemplateDialog.tsx                     # TOCAR — llamada vía api-client
├── features/inbox/lib/media.ts                # TOCAR — límites desde shared, validación desde core
├── features/ai-assistant/
│   ├── api.ts, types.ts                       # TOCAR — listMessageReports, markReviewed
│   ├── hooks/useMessageReports.ts             # NUEVO
│   └── pages/MessageReportsPage.tsx (+ test)  # NUEVO
├── components/layout/nav-config.ts            # TOCAR — «Reportes» bajo Asistente IA
└── router.tsx                                 # TOCAR — /settings/assistant/reports

apps/mobile/
├── package.json                               # TOCAR — expo-image-picker, expo-document-picker
├── app.config.ts (+ test)                     # TOCAR — permisos con texto; expo-audio graba
├── jest.setup.js                              # TOCAR — fakes de los pickers y de la grabadora
├── src/inbox/composer/
│   ├── composer.tsx                           # NUEVO — campo, adjuntar, micrófono/enviar
│   ├── attach-sheet.tsx                       # NUEVO — Fotos y videos · Cámara · Documento
│   ├── voice-recorder.tsx                     # NUEVO — grabación AAC, límite del tenant
│   ├── template-picker.tsx                    # NUEVO — plantillas aprobadas + variables
│   ├── send-queue.store.ts                    # NUEVO — cola en memoria (Zustand)
│   ├── use-send.ts                            # NUEVO — encola, envía, reintenta con la misma clave
│   └── *.test.tsx                             # NUEVO
├── src/inbox/actions/
│   ├── conversation-actions-sheet.tsx         # NUEVO — menú de la cabecera del hilo
│   ├── assign-sheet.tsx                       # NUEVO — agrupado por rol (groupByRole)
│   ├── tags-sheet.tsx                         # NUEVO
│   ├── stage-sheet.tsx                        # NUEVO — etapas activas + «Crear lead»
│   ├── report-sheet.tsx                       # NUEVO — Ofensivo / Incorrecto + comentario
│   └── *.test.tsx                             # NUEVO
├── src/inbox/thread-screen.tsx                # TOCAR — composer, cabecera con acciones, banners
├── src/inbox/message-bubble.tsx               # TOCAR — estado «enviando»/fallido; pulsación larga en Sofi
├── src/lib/api.ts                             # TOCAR — conversationActionsApi
└── .maestro/send-text-and-voice.yaml          # NUEVO

docs/
├── api-contract.md                            # TOCAR — Idempotency-Key, 409, reportes
├── data-model.md                              # TOCAR — colección message_reports
├── plans/07-app-movil.md                      # TOCAR — estado de MOB-07
apps/mobile/CLAUDE.md, apps/frontend/CLAUDE.md # TOCAR — envío extraído, compositor, cola
```

## Contratos

### Backend — idempotencia (`services/idempotency/idempotency.service.ts`)

```ts
export interface IdempotencyScope { tenantId: string; userId: string; key: string }

/**
 * Runs `send` once per (tenant, user, key). A finished repeat returns the stored message id;
 * a repeat while the first one is running is a 409; a failed send frees the key.
 */
export async function withIdempotency(
  scope: IdempotencyScope | null,         // null: no header, runs as today
  send: () => Promise<IMessageResponse>,
  replay: (messageId: string) => Promise<IMessageResponse>,
): Promise<IMessageResponse>;
```

- Clave Redis `idem:send:{tenantId}:{userId}:{sha256(key)}`. El `tenantId` y el `userId` salen del
  token (`req.user`), nunca del cliente; la clave del cliente solo es el último tramo.
- `SET … 'pending' NX EX 86400` para reservarla. Al terminar, `SET … '{"messageId":…}' XX EX 86400`.
- Si la clave ya existe con `messageId`, `replay` relee el mensaje con `findByIdScoped(Message,
  tenantId, messageId)` y devuelve el mismo DTO. Si está `pending`, `AppError('Este envío ya está en
  curso. Espera un momento.', 409)`. Si `send` lanza, `DEL` y se relanza el error.
- **Falla abierta:** si Redis falla o tarda, se ejecuta `send` sin reserva y se registra
  `logger.warn({ event: 'idempotency.unavailable' })`, sin clave ni datos personales. El cliente Redis
  es perezoso, con `maxRetriesPerRequest: 1` y `enableOfflineQueue: false` (patrón de
  `features/billing/billing-status-poll.throttle.ts`).
- Cabecera `Idempotency-Key`: opcional; si viene, `z.string().uuid()` (400 si no lo es). El controller
  la lee con `req.get('Idempotency-Key')` y la pasa al service con `req.user!.id`. No entra en
  `validate` porque la cadena solo valida `{ body, params, query }`.
- Endpoints: `POST /api/conversations/:id/messages`, `.../messages/media`, `.../messages/audio` y
  `POST /api/messages/template`. En los multipart, multer ya leyó el archivo antes de comprobar la
  clave: una repetición desperdicia la subida, pero no duplica el WhatsApp.
- `sendTemplateController` hoy llama a `sendOutbound` directamente. Pasa a un
  `sendTemplateMessage(tenantId, userId, dto, idempotencyKey)` en el service, para que el controller
  quede delgado (regla 3).

### Backend — `message-report`

```ts
// message-report.types.ts
export const MESSAGE_REPORT_REASONS = ['offensive', 'incorrect'] as const;
export const MESSAGE_REPORT_STATUSES = ['open', 'reviewed'] as const;
export interface IMessageReport {
  tenantId: Types.ObjectId; messageId: Types.ObjectId; clienteId: Types.ObjectId;
  reportedBy: Types.ObjectId; reason: MessageReportReason; comment?: string;
  status: MessageReportStatus; reviewedBy?: Types.ObjectId; reviewedAt?: Date;
}
```

- Colección `message_reports`. Índices: `{ tenantId: 1, status: 1, createdAt: -1 }` (lista) y único
  `{ tenantId: 1, messageId: 1, reportedBy: 1 }` (un reporte por usuario y mensaje).
- Rutas, todas con la cadena completa (`authenticateJWT → requireTenant → requireCurrentSubscription →
  authorize(['admin']) → validate → asyncHandler`):

| Método | Ruta | Cuerpo / query | Respuesta |
|---|---|---|---|
| `POST` | `/api/messages/:id/report` | `{ reason, comment? }` (`comment` ≤ 500) | 201 `MessageReportDTO`; 200 si ya existía |
| `GET` | `/api/message-reports` | `?status=open\|reviewed&page&limit` | `Paginated<MessageReportDTO>` |
| `PATCH` | `/api/message-reports/:id` | `{ status: 'reviewed' }` | `MessageReportDTO` |

- Reglas del service: el mensaje se busca con `findByIdScoped(Message, tenantId, id)` (otro tenant o
  inexistente ⇒ 404, nunca 403). Si `sender !== 'bot'` ⇒ `AppError('Solo se pueden reportar
  mensajes del asistente.', 422)`. El duplicado se resuelve con `findOneScoped` + `createScoped` y el
  índice único como red de seguridad (E11000 ⇒ devolver el existente).
- `MessageReportDTO` lleva el texto del mensaje, el nombre del contacto, quién reportó y el
  `clienteId` para abrir la conversación desde la web. Los nombres se resuelven en lote
  (`findUsersByIds`, patrón existente).
- `GET` y `PATCH` los ven los tres roles de empresa (ADR 0018: configuración del asistente es de los
  tres). Se conserva la constante de roles por si se restringe.

### `@sofiapp/shared/inbox`

- `media-limits.ts`: `ACCEPTED_MIMES` (`image`, `video`, `document`) y `MEDIA_LIMITS` en bytes
  (imagen 5 MB, video 16 MB, documento 16 MB), con los valores de hoy. El backend construye
  `LIMITES_MEDIA` a partir de aquí y la web deja de duplicarlos.
- Esquemas de cuerpo (los backend los componen en su `*.validation.ts`): `replyBodySchema`
  (`{ texto }`), `tagsBodySchema` (`{ tagIds }` ≤ 20), `assignBodySchema` (`{ asignadoA | null }`),
  `templateSendBodySchema` (`{ clienteId, templateId, parametros, imagenHeaderUploadId? }`),
  `messageReportBodySchema` y `idempotencyKeySchema` (UUID).
- Tipos: `MessageReportDTO`, `ApprovedTemplateDTO` (nombre, idioma, cuerpo con `{{n}}`, cantidad de
  variables, si tiene imagen), `StageDTO` (`key`, `nombre`, `color`, `orden`), `LeadDTO` mínimo.

### `@sofiapp/core`

- `classifyFile({ type }) → 'image' | 'video' | 'document' | null` y `validateFile({ type, size }) →
  { ok: true; kind } | { ok: false; reason }`, con los mensajes de hoy de la web («El video pesa
  18 MB y el máximo es 16 MB», etc.). Genérico sobre `{ type: string; size: number }`, sirve a `File`
  y a los assets de Expo.

### `@sofiapp/api-client`

- `HttpRequest` gana `headers?: Record<string, string>` y `onUploadProgress?: (percent: number) =>
  void`. `body` admite `FormData`: el transporte no fija `Content-Type` (lo pone la plataforma con el
  `boundary`). Con `FormData` y progreso, ambos transportes usan `XMLHttpRequest` (en el navegador y
  en React Native reporta `upload.onprogress`), con la misma lógica de 401/refresh y 402.
- `UploadFile = Blob | { uri: string; name: string; type: string }` (forma de React Native).
- `createConversationActionsApi(transport)`:
  `sendText(id, texto, key?)`, `sendMedia(id, file, caption, key?, onProgress?)`,
  `sendAudio(id, file, durationSeconds, key?, onProgress?)`, `sendTemplate(body, key?)`,
  `assign(id, asignadoA)`, `setTags(id, tagIds)`, `listApprovedTemplates()`, `listStages()`,
  `createLead({ nombre, telefono, clienteId })`, `updateLeadStage(leadId, estado)`,
  `reportMessage(messageId, body)`, `getAudioConfig()`. Rutas sin `/api` y sin `tenantId` (regla 2).
- `createConversationActionsHooks(api)`: `useSendMessage(conversationId)` inserta un mensaje local en
  `['thread', id]` (`InfiniteData`, última página) con `status: 'sending'` y `clientKey`, y lo
  reemplaza por el del servidor al confirmar. `applyInboxEvent('message:new')` ignora un id que ya
  está. Error ⇒ `status: 'failed'` con el motivo. Más `useAssign`, `useSetTags`, `useUpdateLeadStage`,
  `useCreateLead`, `useReportMessage`, `useApprovedTemplates`, `useStages`, que invalidan
  `['conversations']` y el overview como hace la web hoy.

### Web

- `features/inbox/api.ts`, `useThread.ts`, `useAssign.ts`, `useConversationTags.ts` y
  `SendTemplateDialog.tsx` delegan en `conversationActionsApi` por `src/api/inbox-client.ts`
  (`CookieCsrfTransport`). Se mantienen la barra de progreso (`onUploadProgress`), los toasts de
  `avisarErrorDeEnvio` (422 ventana, 423 horario, cuota) y la subida previa de la imagen de cabecera
  (`uploadHeaderImage` sigue en axios: es de plantillas, no de la bandeja). La web no manda
  `Idempotency-Key`.
- Página `MessageReportsPage` en `/settings/assistant/reports` («Asistente IA › Reportes»): tabla
  shadcn con fecha, motivo, comentario, extracto del mensaje, contacto (enlace a la bandeja) y
  quién reportó; filtro «Abiertos / Revisados»; acción «Marcar revisado». Light y dark, skills de
  diseño (regla 7).

### Móvil

- `app.config.ts`: plugin `expo-image-picker` con `photosPermission` y `cameraPermission` en español
  («SofiApp usa tus fotos para enviarlas a tus contactos por WhatsApp.»); `expo-audio` con
  `microphonePermission` («…para grabar notas de voz para tus contactos.») y
  `recordAudioAndroid: true`. `expo-document-picker` no pide permiso.
- **Compositor** (`composer.tsx`): campo multilínea; botón principal micrófono con el campo vacío y
  enviar con texto (como la web); botón adjuntar abre `attach-sheet`. Con `ventana24hAbierta ===
  false` se reemplaza por el aviso de ventana cerrada y el botón «Enviar plantilla»; con la ventana
  horaria cerrada (423) se muestra cuándo reabre.
- **Adjuntos**: `expo-image-picker` (galería y cámara, imágenes y videos) y `expo-document-picker`
  (los mimes de `ACCEPTED_MIMES.document`). Antes de encolar, `validateFile`; fuera de límite ⇒ aviso
  y no se sube. Vista previa con pie de foto opcional.
- **Nota de voz** (`voice-recorder.tsx`): `useAudioRecorder` con el preset AAC (`.m4a`,
  `audio/mp4`), corta al límite de `getAudioConfig()`, mantener para grabar no; tocar para empezar,
  revisar y enviar o descartar. Libera el micrófono al salir del hilo.
- **Plantillas** (`template-picker.tsx`): lista `listApprovedTemplates()`, vista del cuerpo con los
  `{{n}}` y un campo por variable; «Enviar» deshabilitado hasta llenarlas.
- **Cola** (`send-queue.store.ts` + `use-send.ts`): cada envío nace con `clientKey = randomUUID()`
  (`expo-crypto`), que es su `Idempotency-Key`. Si `onlineManager.isOnline()` es `false` o la petición
  falla por red (`ApiError.status === 0`), queda en la cola; al volver la red (`onlineManager`) se
  reenvían en orden con su misma clave. Los errores del servidor (4xx) no se reintentan solos. Con
  pendientes, al pasar a segundo plano se avisa con un banner («Tienes N mensajes sin enviar. Si
  cierras la app se perderán.»).
- **Acciones** (`conversation-actions-sheet.tsx` desde la cabecera del hilo):
  - Asignación: «Asignarme», lista agrupada con `groupByRole` de `@sofiapp/core` (principal marcado)
    y «Sin asignar».
  - Etiquetas: lista con casillas sobre `useTags()`.
  - Etapa: radio con `listStages()` (solo activas); si `leadId` es `null`, «Crear lead» con nombre y
    teléfono de la conversación y luego la etapa.
- **Reporte**: pulsación larga en una burbuja con `sender === 'bot'` ⇒ «Reportar mensaje» ⇒
  `report-sheet` con «Ofensivo», «Incorrecto» y comentario opcional ⇒ confirmación.
- Componentes de `react-native-reusables` (hoja, radio, checkbox, botón), tokens, light y dark,
  44×44 y `accessibilityLabel` (§2).

## Notas

- **Por qué la clave no reemplaza a la cola:** la cola decide *cuándo* reintentar; la clave garantiza
  que reintentar es seguro. Un timeout después de que Meta aceptara el mensaje se reintenta con la
  misma clave y el backend responde el mensaje ya creado.
- **TTL de 24 h**: cubre de sobra una cola en memoria (la app abierta) y coincide con la ventana de
  conversación.
- **Multi-tenant (regla 1 y 2):** todas las lecturas y escrituras de `message-report` van por el
  repositorio scoped; `tenantId` y `userId` siempre de `req.user`. El índice único de reportes empieza
  por `tenantId`.
- **Cero billing (D6):** nada de esta spec toca `/api/billing`; el control de CI del móvil lo vigila.
- **Retrocompatibilidad (D10):** todos los cambios del API son aditivos (cabecera opcional y
  endpoints nuevos).
- **Riesgo:** `XMLHttpRequest` en React Native con `FormData` de `{ uri }` es el camino estándar; si
  algún archivo grande falla en Android, la alternativa es `expo-file-system` `uploadAsync` detrás de
  la misma firma.

## Verificación

- `pnpm --filter @sofiapp/api typecheck · test` (idempotencia, aislamiento de claves y de reportes).
- `pnpm --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client test lint`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test`.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`.
- Todo el monorepo: `pnpm turbo run build typecheck lint test`.
- Maestro a mano contra un dev build: `.maestro/send-text-and-voice.yaml`.
- Revisión visual del compositor y las hojas en light y dark.
