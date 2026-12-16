# MOB-14 — Plan técnico

> El CÓMO de `spec.md`. Rama `feat/MOB-14` (sale de `mobile`; el PR va hacia `mobile`). Manda el
> `CLAUDE.md` raíz, `apps/backend/CLAUDE.md` (patrón de 6 archivos), `apps/mobile/CLAUDE.md` y
> `docs/multi-tenancy.md`.

## 1. Archivos a crear / tocar

```
apps/backend/src/
├── utils/
│   └── escape-regex.util.ts            (nuevo)  escapeRegex(text): string — literal seguro
│   └── escape-regex.util.test.ts       (nuevo)
└── features/
    ├── lead/
    │   ├── lead.types.ts               (tocar)  ListLeadsQuery + q?: string
    │   ├── lead.validation.ts          (tocar)  listLeadsSchema.query compone leadListQuerySchema (shared, con q)
    │   ├── lead.service.ts             (tocar)  buildLeadFilter: $or nombre/telefono si q
    │   ├── lead.search.test.ts         (nuevo)  q por nombre, por dígitos, combinado con filtros, regex escapada
    │   └── lead.isolation.test.ts      (tocar)  q no cruza tenants; 404 en /stage, /status, /historial, DELETE
    ├── pipeline/
    │   └── pipeline.isolation.test.ts  (sin cambios; debe seguir en verde)
    └── conversation/
        ├── conversation.types.ts       (tocar)  si ListConversationsQuery no se infiere del schema
        ├── conversation.service.ts     (tocar)  buildFiltro + q (nombre/telefono, escapeRegex)
        ├── conversation.search.test.ts (nuevo)
        └── conversation.isolation.test.ts (tocar) q no cruza tenants

packages/shared/
├── package.json                        (tocar)  export "./leads"
└── src/
    ├── inbox/inbox.schemas.ts          (tocar)  conversationListQuerySchema + q
    └── leads/
        ├── index.ts                    (nuevo)
        ├── leads.types.ts              (nuevo)  LeadDTO, LeadListItemDTO, TrafficLightDTO, HistorialSemaforoDTO,
        │                                         PipelineDTO, PipelineColumnDTO, LeadsFilters, PipelineFilters,
        │                                         DELETE_REASONS, DeleteReason, LeadStageChangedEvent
        └── leads.schemas.ts            (nuevo)  leadListQuerySchema (con q), searchTextSchema

packages/core/src/
├── leads.ts                            (nuevo)  DELETE_REASON_LABEL, activeLeadFilters, countActiveFilters,
│                                                 stageHasMore, moveCardBetweenColumns
├── leads.test.ts                       (nuevo)
└── index.ts                            (tocar)

packages/api-client/src/
├── leads.api.ts                        (nuevo)  createLeadsApi(transport)
├── leads.keys.ts                       (nuevo)  leadsKeys (raíces ['leads'] y ['pipeline'])
├── leads.hooks.ts                      (nuevo)  createLeadsHooks(api)
├── leads.realtime.ts                   (nuevo)  applyLeadEvent(queryClient, event)
├── leads.test.ts                       (nuevo)
├── inbox.api.ts                        (tocar)  listConversations acepta q
└── index.ts                            (tocar)

apps/frontend/src/
├── api/inbox-client.ts                 (tocar)  leadsApi = createLeadsApi(transport)
├── features/leads/
│   ├── types.ts                        (tocar)  reexporta de @sofiapp/shared/leads con los nombres actuales
│   ├── api.ts                          (tocar)  delega en leadsApi con las mismas firmas
│   ├── hooks/*.ts                      (tocar)  claves de leadsKeys (mismos valores)
│   ├── components/LeadsFilters.tsx    (tocar)  campo «Buscar por nombre o teléfono» (q, debounce 300 ms)
│   ├── components/LeadsFilters.test.tsx (tocar) caso de búsqueda
│   └── pages/LeadsPage.tsx             (tocar)  leer/escribir q en la URL
└── features/pipeline/
    ├── types.ts                        (tocar)  reexporta PipelineDTO/Filters
    ├── api.ts                          (tocar)  fetchPipeline/moveLeadStage delegan; pendientes y PDF se quedan
    └── hooks/usePipelineRealtime.ts    (tocar)  usa applyLeadEvent

apps/mobile/
├── app/(app)/
│   ├── (tabs)/leads.tsx                (tocar)  LeadsTab: segmento «Lista | Embudo»
│   ├── leads/[id].tsx                  (nuevo)  LeadDetailScreen
│   ├── leads/new.tsx                   (nuevo)  NewLeadScreen (selector → formulario)
│   ├── pipeline.tsx                    (tocar)  PipelineScreen
│   └── _layout.tsx                     (tocar)  Stack.Screen de leads/[id] y leads/new
├── src/lib/api.ts                      (tocar)  leadsApi
├── src/realtime/use-realtime.ts        (tocar)  socket.on('lead:stage-changed', applyLeadEvent) + invalidar al reconectar
├── src/leads/
│   ├── hooks.ts                        (nuevo)  leadsHooks, useLeadFilters (store Zustand en memoria)
│   ├── leads-tab.tsx                   (nuevo)  segmento y cabecera (Buscar, Filtros, Nuevo)
│   ├── leads-list.tsx                  (nuevo)  FlashList infinita, pull to refresh, cuatro estados
│   ├── lead-row.tsx                    (nuevo)
│   ├── search-field.tsx                (nuevo)
│   ├── filters-sheet.tsx               (nuevo)  etapa, asesor (grupo/persona), semáforo, etiqueta, fechas
│   ├── lead-detail.tsx                 (nuevo)
│   ├── stage-sheet.tsx                 (nuevo)  reutilizable por detalle y «Mover a…»
│   ├── traffic-light-sheet.tsx         (nuevo)
│   ├── traffic-light-history.tsx       (nuevo)
│   ├── lead-tags.tsx · lead-campaigns.tsx (nuevo)
│   ├── delete-lead-sheet.tsx           (nuevo)  motivo + AlertDialog destructivo
│   ├── offline-guard.tsx               (nuevo)  useCanMutate() + aviso
│   ├── new-lead/conversation-picker.tsx (nuevo)
│   ├── new-lead/lead-form.tsx          (nuevo)
│   ├── __fakes__/leads.ts              (nuevo)
│   └── leads.test.tsx                  (nuevo)  RNTL
├── src/pipeline/
│   ├── pipeline-screen.tsx             (nuevo)  FlashList horizontal paginada + puntos
│   ├── stage-page.tsx                  (nuevo)  cabecera de etapa + lista vertical infinita (D5)
│   ├── pipeline-card.tsx               (nuevo)
│   ├── move-to-sheet.tsx               (nuevo)  usa stage-sheet + mutación optimista
│   └── pipeline.test.tsx               (nuevo)  RNTL
├── .maestro/move-lead-stage.yaml       (nuevo)
└── CLAUDE.md                           (tocar)  §6 extracción de leads; sección de Leads y Embudo

docs/
├── api-contract.md                     (tocar)  q en /leads y /conversations
├── data-model.md                       (sin cambio de esquema; nota de búsqueda sin índice nuevo)
└── plans/07-app-movil.md               (tocar)  «Lo que decidió la spec» de MOB-14
```

## 2. Contratos

### 2.1 Backend — `q` (D3)

```ts
// packages/shared/src/leads/leads.schemas.ts
export const searchTextSchema = z.string().trim().min(1).max(80);

export const leadListQuerySchema = z.object({
  page, limit, estado, asesor, semaforo, etiqueta, desde, hasta, // los de hoy, sin cambios
  q: searchTextSchema.optional(),
}).refine(/* rango no invertido, igual que hoy */);
```

`lead.validation.ts` arma `listLeadsSchema = z.object({ body: empty, params: empty, query:
leadListQuerySchema })`. Antes de mover el esquema hay que verificar la versión de Zod de `shared` y del
backend: si siguen distintas (el backend usa `errorMap`/`invalid_type_error`), el esquema se queda en
el backend con `q` y `shared` solo exporta el **tipo** `LeadsFilters`. Se decide al implementar y se
anota en tasks.

```ts
// apps/backend/src/utils/escape-regex.util.ts
export function escapeRegex(text: string): string; // reemplaza [.*+?^${}()|[\]\\]

// lead.service.ts → buildLeadFilter
if (query.q) {
  const digits = query.q.replace(/\D/g, '');
  const or: FilterQuery<ILeadDocument>[] = [{ nombre: { $regex: escapeRegex(query.q), $options: 'i' } }];
  if (digits.length >= 3) or.push({ telefono: { $regex: escapeRegex(digits) } });
  filter.$or = or;
}
```

- Va dentro de `buildLeadFilter`, así que `findScoped`/`countScoped` antepone el `tenantId` y lo
  combina con `filtroLeadsReales()`. **Sin** `Model.find` directo.
- `/pipeline` **no** acepta `q`: su esquema es `.strict()` y no cambia (D10).
- Conversaciones: `buildFiltro(..., q)` aplica la misma regla sobre `Cliente.nombre` / `Cliente.telefono`
  (`telefono` sin cifrar; `correoEnc`/`documentoEnc` no se buscan, por diseño).
- **Índices:** ninguno nuevo. La búsqueda va acotada por `{ tenantId, … }` (índices que ya existen) y
  paginada. Un índice de texto se reconsideraría solo si las métricas lo piden (se anota en
  `docs/data-model.md`).
- Errores: `q` vacío o de más de 80 caracteres → `400` del `validate`; sin `AppError` nuevos.

### 2.2 `@sofiapp/shared/leads` (D1)

Tipos movidos tal cual desde `apps/frontend/src/features/leads/types.ts` y
`features/pipeline/types.ts`, en inglés lo que se define y con los campos legados como están:

```ts
export const DELETE_REASONS = ['duplicado', 'spam', 'prueba', 'sin_respuesta', 'no_interesado'] as const;
export type DeleteReason = (typeof DELETE_REASONS)[number];
export interface LeadsFilters { page?: number; limit?: number; q?: string; estado?: string; asesor?: string;
  semaforo?: string; etiqueta?: string; desde?: string; hasta?: string }
export type PipelineFilters = Omit<LeadsFilters, 'page' | 'q' | 'estado' | 'etiqueta'>;
export interface PipelineColumnDTO { etapa: StageDTO; total: number; leads: LeadListItemDTO[] }
export interface PipelineDTO { columnas: PipelineColumnDTO[]; limit: number }
export interface LeadStageChangedEvent { leadId: string; de: string; a: string; lead: LeadDTO }
```

Sin `tenantId` en ningún DTO de entrada.

### 2.3 `@sofiapp/core` — `leads` (D2)

```ts
export const DELETE_REASON_LABEL: Record<DeleteReason, string>;          // textos de la web
export function activeLeadFilters(f: LeadsFilters): LeadsFilters;        // quita vacíos, page y limit
export function countActiveFilters(f: LeadsFilters): number;             // sin contar q
export function stageHasMore(total: number, loaded: number): boolean;
export function moveCardBetweenColumns(board: PipelineDTO, leadId: string, to: string): PipelineDTO;
```

Puras, sin DOM ni React Native.

### 2.4 `@sofiapp/api-client` (D4, D5, D11)

```ts
export interface LeadsApi {
  list(filters: LeadsFilters): Promise<Paginated<LeadListItemDTO>>;
  get(id: string): Promise<LeadDTO>;
  create(body: CreateLeadBody): Promise<LeadDTO>;
  moveStage(id: string, estado: string): Promise<LeadDTO>;              // PATCH /leads/:id/stage
  setTrafficLight(id: string, semaforo: string | null): Promise<LeadDTO>; // PATCH /leads/:id/status
  trafficLightHistory(id: string, page: number): Promise<Paginated<HistorialSemaforoDTO>>;
  remove(id: string, motivo: DeleteReason): Promise<void>;              // DELETE ?motivo=
  pipeline(filters: PipelineFilters): Promise<PipelineDTO>;
  listTrafficLights(): Promise<TrafficLightDTO[]>;                      // GET /semaforos
}

export const leadsKeys = {
  root: ['leads'] as const,
  list: (f: LeadsFilters) => ['leads', 'list', f] as const,
  detail: (id: string) => ['leads', 'detail', id] as const,
  history: (id: string) => ['leads', 'detail', id, 'traffic-light-history'] as const,
  pipelineRoot: ['pipeline'] as const,
  pipeline: (f: PipelineFilters) => ['pipeline', f] as const,
  stagePage: (estado: string, f: PipelineFilters) => ['pipeline', 'stage', estado, f] as const,
  trafficLights: ['semaforos'] as const,
};
```

- Las claves conservan los **valores** que hoy usa la web (se confirma en la migración leyendo sus
  hooks). Si alguna difiere, gana la de la web y se ajusta aquí.
- `createLeadsHooks(api)` incluye:
  - `useLeadsInfinite`, con `getNextPageParam` desde `page`/`totalPages`;
  - `useLead`, `useTrafficLightHistory` (infinito), `usePipeline` y `useStageLeads(estado, filters,
    seed)` (infinito, con la columna de `/pipeline` como semilla de la página 1);
  - `useCreateLead`, `useSetTrafficLight` y `useDeleteLead`, que invalidan `['leads']` y
    `['pipeline']`;
  - `useMoveLeadStage`, optimista sobre `pipeline(f)` con `moveCardBetweenColumns`, que revierte en
    `onError` e invalida en `onSettled`.
- `applyLeadEvent(qc, event)` invalida `['leads']` y `['pipeline']` y, si está en caché,
  `detail(leadId)`.
- `inboxApi.listConversations` acepta `q`.
- Nada de billing; `react` y `@tanstack/react-query` siguen como `peerDependencies`.

### 2.5 Móvil

- **Rutas:** `(tabs)/leads.tsx` (segmento con `useState`; el valor inicial es «Lista»),
  `leads/[id].tsx`, `leads/new.tsx` y `pipeline.tsx` (abre `PipelineScreen` directo). Los
  `Stack.Screen` se declaran en `app/(app)/_layout.tsx` con título en español.
- **Estado de cliente:** `useLeadFilters` (Zustand en memoria) con los filtros de la lista y del
  embudo (separados: el embudo no tiene `estado` ni `q`).
- **FlashList horizontal:** `horizontal`, `pagingEnabled`, `estimatedItemSize` = ancho de ventana
  (`useWindowDimensions`). El índice visible se lee con `onViewableItemsChanged` para los puntos. Cada
  página tiene su propia FlashList vertical, con `nestedScrollEnabled` en Android.
- **«Mover a…»:** `stage-sheet.tsx` recibe `stages`, `current` y `onSelect`, y lo comparten el
  detalle y el embudo. Tras confirmar: `Haptics.impactAsync(Light)` (`expo-haptics` ya instalado; si
  no, se omite) y un aviso «Movido a <etapa>».
- **Sin conexión:** `useCanMutate()` = `useIsOnline()`. Los botones de acción reciben `disabled` y
  muestran el aviso de D12 en línea. `OfflineBanner` va en la lista y en el embudo.
- **Tiempo real:** en `use-realtime.ts`, `socket.on('lead:stage-changed', (e) => applyLeadEvent(qc,
  e))`. En `connect` (reconexión) y en el regreso a primer plano se suma
  `invalidateQueries(['leads'])` y `(['pipeline'])`.
- **Errores:** `mobileErrorMessage(err)`. En el detalle, un `404` se ve como «Este lead ya no existe».

### 2.6 Notas y recordatorios (D15, D16)

- `src/contacts/notes/note-editor.tsx`: prop opcional `disabled` que deja escribir pero no guardar.
  `notes-card.tsx` la recibe y la pasa (sin conexión, desde el detalle del lead).
- `src/leads/lead-detail.tsx`: `<NotesCard contactId={lead.contacto.id} allowed={canSeeSensitiveData(user)}
  disabled={!canMutate} />` después de «Seguimiento». El 403 ya oculta la tarjeta.
- `src/notifications/notification-bell.tsx`: contador = sin leer + `organizerHooks.useActive` (`total`)
  cuando `useRemindersOn()`; la etiqueta de accesibilidad nombra las dos cifras.
- `src/notifications/notifications-screen.tsx`: `ListHeaderComponent` «Recordatorios» con `PendingRow`
  de los activos → `router.push('/organizer/<id>')`. Si solo hay recordatorios, la lista no se ve vacía.
- Sin cambios de backend, de web ni de paquetes.

### 2.7 Confirmación «Lead creado» (D17)

- `src/components/toast.tsx` (nuevo): store Zustand `useToast` + `showToast(title, description?)` y el
  componente `Toast`, montado en `app/(app)/_layout.tsx` junto al aviso de push. Entra desde arriba en
  240 ms con ease-out (solo fundido con «reducir movimiento»), se va a los 4 s y tiene la X.
- Lo llaman `new-lead-screen.tsx` y `inbox/actions/stage-sheet.tsx` en el `onSuccess` de la creación.

## 3. Notas

- **Sin jobs BullMQ:** no hay trabajo pesado. El evento realtime ya existe y lo publica el service.
- **Sin índices nuevos** (ver 2.1). Todo índice de `leads` y `clientes` empieza por `tenantId`.
- `q` **nunca** se concatena sin escapar en una expresión: lo garantiza `escapeRegex`, que tiene su
  test (`.*`, `(`, `\`).
- La creación reutiliza `POST /api/leads`: el backend ya devuelve `409` si el teléfono o la
  conversación ya tienen lead. El selector marca «Ya es lead» con `ConversationDTO.leadId`, sin
  filtro nuevo en el backend.
- Lo que la spec descarta, explícitamente: editar nombre, teléfono o correo; arrastrar y soltar;
  encolar sin conexión.
- Regla 8: el código nuevo va en inglés. Los textos de UI y los `message` de error, en español. Los
  campos legados (`estado`, `semaforo`, `etiquetas`, `campanas`, `columnas`, `etapa`) solo se usan en el
  borde.

## 4. Verificación

```bash
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test -- lead pipeline conversation escape-regex
pnpm --filter @sofiapp/shared build && pnpm --filter @sofiapp/core test && pnpm --filter @sofiapp/api-client test
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test
pnpm turbo run typecheck lint test --filter @sofiapp/mobile
pnpm turbo run build typecheck lint test     # lo mismo que el CI
maestro test apps/mobile/.maestro/move-lead-stage.yaml
```

Manual:

- Mover un lead en el móvil con la web abierta en `/leads?vista=embudo`: la tarjeta cambia de columna
  sin recargar. Mover en la web y ver el cambio en el móvil.
- Probar en modo avión: la lista sigue visible y las acciones se deshabilitan con aviso.
- Revisar en light y dark las pantallas de lista, filtros, detalle, crear, embudo y «Mover a…».
- Checklist de PR de `docs/multi-tenancy.md` §9.
