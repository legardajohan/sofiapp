# MOB-14 — Tasks

> Checklist de ejecución de `plan.md`. Se ejecuta con `/sdd-implement MOB-14-leads-embudo` en la rama
> `feat/MOB-14` (sale de `mobile`; el PR va hacia `mobile`).

## Implementación

### 1. Backend — búsqueda `q` (D3), patrón de 6 archivos

Rutas y controllers **no cambian**: `validate` ya pasa la query al controller, y este al service.

- [x] `utils/escape-regex.util.ts` + test (`.*`, `(`, `\`, texto normal).
- [x] **types:** `ListLeadsQuery.q?: string`, y lo mismo en la query de conversaciones si su tipo
      no se infiere del esquema.
- [x] **validation:** `listLeadsSchema` con `q` (`trim`, 1–80). *Decisión:* el backend y `shared` usan
      el mismo Zod 3, así que el esquema pasó a `@sofiapp/shared/leads` (`leadListQuerySchema`) y
      `lead.validation.ts` lo compone. La regla de búsqueda vive en `utils/search-filter.util.ts`
      (`searchClauses`), compartida por leads y conversaciones.
- [x] **validation:** `conversationListQuerySchema` (`@sofiapp/shared/inbox`) suma `q`.
- [x] **service:** `buildLeadFilter` hace un `$or` de nombre con la regex escapada y del teléfono
      por sus dígitos (3 o más), siempre por `findScoped`/`countScoped`.
- [x] **service:** `buildFiltro` de conversation aplica la misma regla sobre `Cliente`.
- [x] Confirmar que `/pipeline` sigue rechazando `q` (`.strict()`) y no tocarlo.
- [x] `app.ts`: sin montajes nuevos.

### 2. Paquetes compartidos

- [x] `@sofiapp/shared/leads`: tipos de plan §2.2, `DELETE_REASONS`; export `./leads` en
      `package.json`.
- [x] `@sofiapp/core/leads`: `DELETE_REASON_LABEL`, `activeLeadFilters`, `countActiveFilters`,
      `stageHasMore`, `moveCardBetweenColumns`; export en `index.ts`.
- [x] `@sofiapp/api-client` (ahora depende de `@sofiapp/core`): `createLeadsApi`, `leadsKeys` (mismos valores que la web),
      `createLeadsHooks` (con `useMoveLeadStage` optimista y `useStageLeads` sembrada desde
      `/pipeline`, `staleTime` de 60 s para no volver a pedir la semilla), `applyLeadEvent`,
      `invalidateLeads` y `refreshPipeline` (en `leads.hooks.ts`; no hizo falta `leads.realtime.ts`);
      `inboxApi.listConversations` con `q`; exports.

### 3. Web (sin cambio visible, salvo la búsqueda)

- [x] `leadsApi` en `src/api/inbox-client.ts`; `features/leads/api.ts` y la parte de leads de
      `features/pipeline/api.ts` delegan en él con las mismas firmas.
- [x] `types.ts` de leads y pipeline reexportan de `@sofiapp/shared/leads` con los nombres actuales.
- [x] Hooks con `leadsKeys`; `usePipelineRealtime` con `applyLeadEvent`.
- [x] `LeadsFilters`: campo «Buscar por nombre o teléfono» (`q`, debounce 300 ms), persistido en la
      URL por `LeadsPage`. Invocar antes `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design` (regla 7); usar `Input` de shadcn/ui; light y dark.
- [x] Los tests actuales de leads y pipeline pasan sin tocarlos (salvo el caso nuevo de búsqueda).

### 4. Móvil

- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` antes de
      escribir componentes (§2 de `apps/mobile/CLAUDE.md`). *Ajuste:* `impeccable:impeccable` no está
      instalada en el entorno; se aplicaron las otras dos.
- [x] `src/lib/api.ts` (`leadsApi`) y `src/leads/hooks.ts` (`leadsHooks`, `useLeadFilters`).
- [x] Rutas: `(tabs)/leads.tsx` con el segmento «Lista | Embudo», `leads/[id].tsx`, `leads/new.tsx`
      y `pipeline.tsx`, con sus `Stack.Screen`. Quitar los dos `ComingSoon`.
- [x] **Lista** (D7): `search-field`, `leads-list` (FlashList infinita, pull to refresh, cuatro
      estados), `lead-row`, `filters-sheet` (etapa, asesor con grupos/personas, semáforo, etiqueta,
      `DayField` desde/hasta, invertido señalado, contador, «Limpiar»).
- [x] **Detalle** (D8): cabecera, `stage-sheet`, `traffic-light-sheet`, `lead-tags`,
      `lead-campaigns`, `traffic-light-history` (paginado), «Abrir conversación», `delete-lead-sheet`
      (motivo + `AlertDialog` destructivo) → volver e invalidar; 404 → «Este lead ya no existe».
- [x] **Crear** (D9): `conversation-picker` (búsqueda `q`, paginación, «Ya es lead» deshabilitado) →
      `lead-form` (prellenado y validado) → `POST` → detalle; `409` explicado.
- [x] **Embudo** (D10): `pipeline-screen` (FlashList horizontal paginada, puntos), `stage-page`
      (cabecera con color, nombre, `total`, `esSalida`; lista vertical infinita), `pipeline-card`,
      «Mover a…» con `choice-sheet` (optimista, aviso al lector de pantalla, reversión con error);
      filtros asesor, semáforo y fechas. *Ajuste:* sin vibración, porque `expo-haptics` no está
      instalado y agregarlo exige recompilar (plan §2.5 lo dejaba opcional).
- [x] **Sin conexión** (D12): `offline-guard` (`useCanMutate`), acciones deshabilitadas con aviso,
      `OfflineBanner` en lista y embudo.
- [x] **Tiempo real** (D11): `lead:stage-changed` → `applyLeadEvent` en `use-realtime.ts`; invalidar
      leads y pipeline al reconectar y al volver a primer plano.
- [ ] Revisión visual en light y dark de cada pantalla y hoja en un dev build (pendiente: no hubo
      emulador en la sesión de implementación; todo usa tokens semánticos y `useThemeColors()`).

### 4b. Notas y recordatorios (D15, D16)

- [ ] `note-editor` / `notes-card`: prop `disabled` (sin conexión no se guarda).
- [ ] `lead-detail`: sección «Notas» del contacto del lead, con el gate `canSeeSensitiveData`.
- [ ] `notification-bell`: suma los recordatorios activos cuando `useRemindersOn()`.
- [ ] `notifications-screen`: sección «Recordatorios» que abre el pendiente en el Organizador.
- [ ] RNTL: crear una nota pendiente con día y hora desde el lead; sin permiso no hay sección; sin
      conexión no se guarda; la campana cuenta los recordatorios; la lista los muestra y abre el
      pendiente.

### 4c. Confirmación «Lead creado» (D17)

- [x] `src/components/toast.tsx` y su montaje en `app/(app)/_layout.tsx`.
- [x] Llamarlo al crear el lead desde Leads (`new-lead-screen`) y desde el hilo (`stage-sheet`).
- [x] RNTL: el aviso muestra título y detalle, se cierra con la X y solo a los 4 s; las dos creaciones
      lo disparan.

### 5. Docs

- [x] `docs/api-contract.md`: `q` en `/leads` y `/conversations`.
- [x] `docs/data-model.md`: nota de búsqueda sin índice nuevo.
- [x] `apps/mobile/CLAUDE.md`: §6 (extracción de leads) y la sección de Leads y Embudo.
- [x] `docs/plans/07-app-movil.md`: «Lo que decidió la spec» de MOB-14.

## Tests

### Aislamiento multi-tenant (obligatorio)

- [x] `lead.isolation.test.ts`: con dos tenants que tienen leads de nombre y teléfono parecidos, `q`
      solo devuelve los del token. Un lead ajeno responde `404` en `GET /:id`, `PATCH /:id/stage`,
      `PATCH /:id/status`, `GET /:id/historial` y `DELETE /:id`, y no se modifica.
- [x] `conversation.isolation.test.ts`: `q` solo devuelve conversaciones del tenant del token.
- [x] `pipeline.isolation.test.ts` en verde, sin cambios.

### Backend (casos)

- [x] `lead.search.test.ts`: por nombre sin importar mayúsculas, por dígitos con formato
      (`+57 300…`), combinado con `estado` y `semaforo`, con caracteres especiales tratados como
      literales, `q` vacío → `400`, `q` de 81 caracteres → `400`, leads de prueba excluidos.
- [x] `conversation.search.test.ts`: por nombre y teléfono, combinado con `filtro`.

### Paquetes y web

- [x] `core/leads.test.ts`: filtros activos y su cuenta, `stageHasMore`, `moveCardBetweenColumns`
      (mueve, ajusta los `total`, misma etapa sin cambios, lead desconocido sin cambios).
- [x] `api-client/leads.test.ts`: rutas, query sin vacíos, `motivo` en la query del `DELETE`,
      `applyLeadEvent` e `invalidateLeads` invalidan lo correcto. La reversión de `useMoveStage` se
      prueba en RNTL (`leads.test.tsx`, «puts the card back…»).
- [x] Web: los tests existentes de leads y pipeline en verde, más el caso de búsqueda en
      `LeadsFilters.test.tsx`.

### Móvil (RNTL)

- [x] **Búsqueda:** escribir llama a la lista con `q` tras la espera; borrar el texto limpia `q`.
- [x] **Filtros:** aplicar una etapa y un semáforo cambia la consulta y el contador; «Limpiar» los
      quita.
- [x] **Crear:** elegir una conversación prellena el formulario; guardar llama a `create` y navega
      al detalle; «Ya es lead» no se puede elegir.
- [x] **Editar:** cambiar la etapa y el semáforo desde el detalle llama a la API y refresca.
- [x] **Eliminar:** sin motivo no se puede confirmar; con motivo y confirmación llama a `remove` y
      vuelve.
- [x] **Mover de etapa:** «Mover a…» mueve la tarjeta enseguida y actualiza los contadores; ante un
      error se revierte y se muestra el mensaje.
- [x] **Sin conexión:** las acciones aparecen deshabilitadas con el aviso y la lista en caché sigue
      visible.
- [x] El detalle con `404` muestra «Este lead ya no existe».

### E2E (Maestro)

- [x] `.maestro/move-lead-stage.yaml`: login, ir a Leads, cambiar a Embudo, deslizar a una etapa, abrir
      «Mover a…» y elegir otra, comprobar que la tarjeta aparece en la etapa destino con su contador.
      (Escrito; se corre a mano contra un dev build, como los demás flujos.)

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` en verde.
- [x] `pnpm --filter @sofiapp/api test` en verde (incluidos los de aislamiento).
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y tests de la web en verde.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` en verde (control anti-billing y
      tokens).
- [x] `pnpm turbo run build typecheck lint test` en verde (lo que corre el CI).
- [ ] Prueba manual de tiempo real en los dos sentidos (móvil ↔ web) y en modo avión (pendiente, con
      dev build; RNTL cubre el modo sin conexión y `applyLeadEvent` tiene test).
- [x] Checklist de PR de `docs/multi-tenancy.md` §9: sin `Model.find/create/findById` directos,
      `tenantId` solo del token, índices con `tenantId` y tests de aislamiento.
- [x] `git status` sin capturas `*.png`/`*.jpg` sueltas.

## Definición de "hecho"

- [x] Los 9 criterios de `spec.md` se cumplen y están verificados.
- [x] Tests de aislamiento en verde y `tsc --noEmit` en verde.
- [ ] La web se ve igual (salvo la búsqueda) y el móvil queda prolijo en light y dark (falta la
      revisión visual en dispositivo).
- [x] Docs actualizadas.
- [x] `spec.md` con `**Estado:** implementado`.
