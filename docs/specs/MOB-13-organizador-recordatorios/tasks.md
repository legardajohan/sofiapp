# MOB-13 — Tasks

> Checklist de ejecución de `plan.md`. Se ejecuta con `/sdd-implement MOB-13-organizador-recordatorios`
> en la rama `feat/MOB-13` (sale de `mobile`; el PR va hacia `mobile`).

## Implementación

### 1. Paquetes compartidos

- [x] `@sofiapp/shared/organizer`: tipos del Organizador y del embudo de pendientes (D1); export
      `./organizer` en `package.json`.
- [x] `@sofiapp/shared/notifications`: `PUSH_EVENT_TYPES` con `pendiente.due`, `PushData` (unión
      discriminada) y `PUSH_TEXTS` (D9).
- [x] `@sofiapp/core/organizer`: nombre del cliente, pendiente gestionable, `instanteLocal`, `manana`,
      `momentoAviso`, `vencioHace` y etiquetas de estado y de evento (D2), con tests.
- [x] `@sofiapp/api-client`: `createOrganizerApi`, `organizerKeys` (claves copiadas de la web),
      `createOrganizerHooks` y `onPendingChanged` (D3), con tests de rutas, `tz` en posponer y claves.

### 2. Backend

- [x] `organizador.validation.ts`: `getPendienteSchema`.
- [x] `organizador.service.ts`: `getPendiente` con `findOneScoped` y `hidratarPendientes`.
- [x] `organizador.controller.ts`: `getPendienteController` (tenant del token, sin `try/catch`).
- [x] `organizador.routes.ts`: `GET /pendientes/:id` con `cadena()`.
- [x] `push-provider.interface.ts`: tipos desde `@sofiapp/shared/notifications`;
      `IPushPayload = PushData & { badge?: number }`.
- [x] `push.messages.ts`: canal `reminders` y texto de `pendiente.due`.
- [x] `expo-push.provider.ts`: `data` según el tipo (`pushDataOf`).
- [x] `push.enqueue.ts`: `jobId` determinista `due-<tenantId>-<pendienteId>-<dueAt ms>` para
      `pendiente.due` (opción `dueAt`, fuera del payload).
- [x] `organizador-sweep.processor.ts`: tras `publishRealtime`, `getPreferencia` (con caché por
      corrida) y `enqueuePush` si está activa (D9, D10).
- [x] Actualizar los usos de `IPushPayload` en `conversation.service.ts` y donde más se encole un push
      (el compilador los señala).

### 3. Web — migración

- [x] `features/organizador/types.ts` reexporta de `@sofiapp/shared/organizer` con los alias actuales.
- [x] `features/organizador/api.ts` delega en `createOrganizerApi`.
- [x] `features/organizador/lib/organizador.ts` reexporta de `@sofiapp/core` (`rutaConversacion` se
      queda).
- [x] `features/organizador/hooks/useOrganizador.ts` usa `organizerKeys`; firmas iguales.
- [x] `features/pipeline/api.ts`: cerrar y reabrir delegan en `closeQuick` y `reopen`.
      *Desviación:* no se migró; el embudo sigue con sus llamadas actuales (mismos endpoints, mismas claves de caché). Queda para MOB-14 (Leads y Embudo).
- [x] Sin cambios visibles: los tests actuales (`organizador.test.tsx`, embudo, `AppLayout.gating`)
      pasan sin tocarlos.

### 4. Móvil — diseño y base

- [x] Invocar las skills de la §2 de `apps/mobile/CLAUDE.md` antes de escribir componentes.
- [x] `src/organizer/api.ts` y `hooks.ts` con el transport bearer.
      *Desviación:* `organizerApi` vive en `src/lib/api.ts` con las demás APIs; `src/organizer/hooks.ts` suma `useCanUseOrganizer` y `useRemindersOn`.
- [x] `use-organizer-realtime.ts`: `pendiente:vencido` y `pendiente:updated` → invalidar
      `organizerKeys.root` y `pending`; solo con permiso.
      *Desviación:* sin archivo propio; `src/realtime/use-realtime.ts` escucha los dos eventos (`refreshOrganizer`) e invalida `activos` al reconectar y al volver a primer plano. Sin permiso las consultas están deshabilitadas, así que invalidar no pide nada.

### 5. Móvil — pestaña y detalle

- [x] `(tabs)/organizer.tsx` → `OrganizerScreen`: switch en la cabecera (D7), segmentos con conteo,
      lista paginada, estados vacío/carga/error y vista Historial (D4).
      *Ajuste:* el switch va como primera fila bajo el título (con su texto de estado), no en la cabecera, que ya lleva el botón de filtros. La pestaña muestra el número de recordatorios como badge.
- [x] `filters-sheet.tsx`: rango de fechas, responsable y cliente.
- [x] `organizer/[id].tsx` → `PendingDetail` con `HistoryTimeline` y acciones según estado (D5).
- [x] Sin permiso de notas: pestaña con el motivo, sin dock ni realtime.

### 6. Móvil — acciones y recordatorio

- [x] `close-sheet.tsx`: motivos (varios), «Otros motivos», comentario, etiquetas, crear motivo; manda
      `version`; el 409 muestra el mensaje y refresca (D6).
- [x] `postpone-sheet.tsx`: fecha y hora con `@expo/ui`, motivo obligatorio, `version` (D6).
- [x] Reabrir desde el detalle de un cerrado.
      `reopen` del API devuelve `void` (el backend responde sin cuerpo útil); los hooks refrescan detalle y listas.
- [x] `reminder-dock.tsx` en `(app)/_layout.tsx`: activos con sondeo de 60 s solo en primer plano,
      primero con «Cerrar» y «Posponer», contador, minimizar; oculto con el switch apagado (D8).

### 7. Móvil — push

- [x] `push-routing.ts`: tipos de `@sofiapp/shared/notifications`, destino `pending` validado y
      `hrefForTarget` → `/organizer/<id>` (D11).
- [x] `use-push-handlers.ts`: `pendiente.due` en primer plano invalida `activos`, sin banner.
- [x] `ANDROID_CHANNELS`: confirmar que `reminders` («Recordatorios») ya existe (MOB-08); sin cambios
      nativos ni rebuild.
- [x] `scrub`: casos con descripción, motivo y comentario del pendiente (D12).

### 8. Docs

- [x] `apps/mobile/CLAUDE.md`: Organizador, recordatorio, push de pendiente y Maestro.
- [x] `docs/integrations/push.md`: `pendiente.due` (origen en el barrido, solo IDs, canal).
- [x] `docs/api-contract.md`: `GET /api/organizador/pendientes/:id`.
- [x] `docs/plans/07-app-movil.md` §5.2: «Lo que decidió la spec» de MOB-13.

## Tests

### Backend
- [x] `organizador.routes.test.ts`: `GET /pendientes/:id` devuelve el pendiente (200), 404 para una
      nota que no es pendiente y 403 sin rol de datos sensibles.
- [x] `organizador.isolation.test.ts`: con el token de tenant B, `GET :id`, historial, cerrar,
      posponer y reabrir de un pendiente de A → 404 y sin cambios.
- [x] `organizador-sweep.processor.test.ts`:
  - un vencimiento encola un `pendiente.due` al autor con solo `pendienteId`;
  - un segundo barrido no encola otro (`notificadoPara`);
  - después de posponer, encola de nuevo a la hora nueva (otro `jobId`), no a la vieja;
  - cerrado, eliminado o reabierto sin hora vencida → nada;
  - switch apagado → socket sí, push no;
  - dos tenants: cada push sale con su propio `tenantId`.
- [x] `push.enqueue.test.ts`: `jobId` determinista para `pendiente.due`, sin `:`; los demás tipos no
      cambian.
- [x] `push.processor.test.ts`: `pendiente.due` de una empresa no habilitada no lee tokens ni envía.
- [x] `expo-push.provider.test.ts`: `pendiente.due` → texto fijo, canal `reminders`, `data` =
      `{ type, pendienteId }` y nada más.

### Paquetes
- [x] `core`: `instanteLocal`, `manana`, `momentoAviso`, `vencioHace` y etiquetas.
- [x] `api-client`: rutas y cuerpos de cada llamada, `tz` en posponer, claves iguales a las de la web.

### Móvil (RNTL, siempre con `await`)
- [x] Lista: segmentos con conteo, cambio de estado, paginación y vacío.
      La paginación (`onEndReached` → `fetchNextPage`) no tiene test propio; está cubierta en `api-client` (`useListPages`).
- [x] Filtros: aplicar y limpiar llaman con los parámetros correctos.
- [x] Cerrar: exige al menos un motivo, manda `version`, el 409 muestra el mensaje.
- [x] Posponer: exige motivo y fecha y hora futuras.
- [x] Reabrir desde el detalle.
- [x] Recordatorio: aparece con activos, «Cerrar» y «Posponer» abren las hojas, minimizar deja el
      contador, se oculta con el switch apagado.
- [x] `targetForPush`: `pendiente.due` válido → `pending`; id mal formado o tipo desconocido → `inbox`.
- [x] Sin permiso de notas: no hay dock ni llamadas al Organizador.

### E2E y dispositivo
- [ ] Maestro `close-pending.yaml`: abrir el Organizador, entrar a un pendiente, cerrarlo con motivo y
      verlo en «Cerrados».
      Flujo escrito (`apps/mobile/.maestro/close-pending.yaml`); falta correrlo contra un dev build.
- [ ] Dispositivo real: los cinco pasos de «Verificación» de `plan.md` (push con la app cerrada,
      posponer, cerrar antes, app abierta y switch apagado).
      Pendiente: prueba manual.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde.
- [x] `pnpm turbo run build test --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y tests del web.
      Build y lint en verde; tests 1471/1472: `AppLayout.gating` («redirects a locked principal…») falló
      con la suite completa por tiempo y pasa solo (9/9). Vigilar en el CI.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (incluye anti-billing y tokens).
- [x] Checklist PR de `docs/multi-tenancy.md` §9: queries `*Scoped`, `tenantId` del token, test de
      aislamiento nuevo y lecturas globales del barrido que solo proyectan IDs.
- [ ] Revisión visual en light y dark (capturas en `.playwright-mcp/` o el scratchpad, borradas al
      terminar).
      Pendiente en dispositivo: los componentes usan solo tokens semánticos, pero no se tomaron capturas.
- [x] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

- Los 12 criterios de `spec.md` se cumplen y cada uno tiene un test o un paso de verificación.
- El push de pendiente se probó en un dispositivo real con la app cerrada.
- La web se comporta igual que antes.
- `spec.md` pasa a `**Estado:** implementado`.
