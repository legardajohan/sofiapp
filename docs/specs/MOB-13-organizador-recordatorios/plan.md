# MOB-13 — Plan técnico

> El CÓMO de `spec.md`. Las decisiones D1–D12 se citan por número.

## Archivos a crear / tocar

### Paquetes compartidos

- `packages/shared/src/organizer/organizer.types.ts` y `index.ts` (nuevo, D1); `packages/shared/package.json`
  (export `./organizer`).
- `packages/shared/src/notifications/push.types.ts` (nuevo, D9): `PUSH_EVENT_TYPES`, `PushEventType`,
  `PushData` y `PUSH_TEXTS`; se exporta desde `notifications/index.ts`.
- `packages/core/src/organizer.ts` y `organizer.test.ts` (nuevo, D2); `packages/core/src/index.ts`.
- `packages/api-client/src/organizer.api.ts`, `organizer.hooks.ts`, `organizer.keys.ts` y
  `organizer.test.ts` (nuevos, D3); `index.ts`.

### Backend

- `apps/backend/src/features/organizador/organizador.validation.ts`: `getPendienteSchema`
  (`params.id` ObjectId).
- `organizador.service.ts`: `getPendiente(tenantId, notaId)`, que reutiliza `hidratarPendientes`.
- `organizador.controller.ts`: `getPendienteController`.
- `organizador.routes.ts`: `router.get('/pendientes/:id', ...cadena(getPendienteSchema,
  getPendienteController))`, declarado **antes** de `/pendientes/:id/historial`. No choca con él, pero
  así queda junto a la lista.
- `organizador.routes.test.ts` y `organizador.isolation.test.ts`: casos del GET nuevo.
- `apps/backend/src/integrations/push/push-provider.interface.ts`: importa los tipos de
  `@sofiapp/shared/notifications`; `IPushPayload` pasa a unión discriminada (contrato abajo).
- `push.messages.ts`: `PUSH_CHANNEL_OF['pendiente.due'] = 'reminders'`; `PUSH_MESSAGES` sale de
  `PUSH_TEXTS`.
- `expo-push.provider.ts`: `data` según el tipo (`conversationId` o `pendienteId`), con
  `pushDataOf(payload)`.
- `apps/backend/src/services/push/push.enqueue.ts`: deduplicación con id determinista para
  `pendiente.due`.
- `apps/backend/src/workers/organizador-sweep.processor.ts`: en `avisarVencidos`, tras
  `publishRealtime`, `enqueuePush` si la preferencia del autor está activa (D10).
- Tests: `organizador-sweep.processor.test.ts`, `push.processor.test.ts`,
  `expo-push.provider.test.ts` y `push.enqueue.test.ts`.

### Web (migración, sin cambiar comportamiento)

- `apps/frontend/src/features/organizador/types.ts`: reexporta de `@sofiapp/shared/organizer` con los
  alias actuales.
- `api.ts`: delega en `createOrganizerApi(transport)` con el transport de `apiClient`.
- `lib/organizador.ts`: reexporta de `@sofiapp/core` (`rutaConversacion` se queda en la web: es una
  ruta de la web).
- `hooks/useOrganizador.ts`: usa `organizerKeys`; los hooks siguen con la misma firma.
- `apps/frontend/src/features/pipeline/api.ts`: cerrar y reabrir de `/pendientes/:id` delegan en
  `organizer.closeQuick` y `organizer.reopen`.

### Móvil

- `apps/mobile/app/(app)/(tabs)/organizer.tsx`: reemplaza el provisional y monta `OrganizerScreen`.
- `apps/mobile/app/(app)/organizer/[id].tsx` (nuevo): detalle.
- `apps/mobile/app/(app)/_layout.tsx`: monta `<ReminderDock />` y `useOrganizerRealtime()`.
- `apps/mobile/src/organizer/` (nuevo):
  - `api.ts` y `hooks.ts`: instancias de api-client con el transport bearer.
  - `organizer-screen.tsx`: cabecera con el switch, segmentos con conteo, lista y vista Historial.
  - `state-segments.tsx`, `filters-sheet.tsx` y `pending-row.tsx`.
  - `pending-detail.tsx` y `history-timeline.tsx`.
  - `close-sheet.tsx` y `postpone-sheet.tsx` (D6).
  - `organizer-switch.tsx` (D7).
  - `reminder-dock.tsx` (D8).
  - `use-organizer-realtime.ts`: `pendiente:vencido` y `pendiente:updated` → invalidar.
  - Tests `*.test.tsx` de cada pantalla y hoja.
- `apps/mobile/src/notifications/push-routing.ts`: tipos desde `@sofiapp/shared/notifications` y
  destino `pending`; `hrefForTarget` → `/organizer/<id>`.
- `use-push-handlers.ts`: `pendiente.due` en primer plano invalida `activos`, sin banner.
- `apps/mobile/src/realtime/`: registra los dos eventos de pendiente si el socket filtra por nombre.
- `apps/mobile/src/observability/`: casos del `scrub` (D12).
- `apps/mobile/.maestro/close-pending.yaml` (nuevo).

### Docs

- `apps/mobile/CLAUDE.md`: sección Organizador (pantallas, recordatorio, gates) y `pendiente.due` en la
  sección de push; Maestro con `close-pending.yaml`.
- `docs/integrations/push.md`: evento `pendiente.due`, canal `reminders`, datos que salen (solo IDs) y
  su origen en el barrido.
- `docs/api-contract.md`: `GET /api/organizador/pendientes/:id`.
- `docs/plans/07-app-movil.md` §5.2: «Lo que decidió la spec» de MOB-13 (push desde el barrido).

## Contratos

### `@sofiapp/shared/organizer`

```ts
export const ORGANIZER_STATES = ['pendiente', 'vencido', 'pospuesto', 'cerrado'] as const;
export type OrganizerState = (typeof ORGANIZER_STATES)[number];
export type CloseReasonKey = 'contactado' | 'gestion-realizada' | /* …las 9 del backend */ 'sin-seguimiento';
export type PendingEventType = 'programado' | 'reprogramado' | 'vencido' | 'pospuesto' | 'cerrado' | 'reabierto';

export interface UserRefDTO { id: string; nombre: string | null }
export interface OrganizerItemDTO {            // = IOrganizadorPendienteResponse
  id: string; clienteId: string; cliente: { nombre: string | null; telefono: string };
  descripcion: string; programadoDia: string; programadoHora: string | null;
  recordatorioAt: string | null; avisoAt: string | null; avisoAntesMin: number;
  estado: OrganizerState; vecesPospuesto: number; responsable: UserRefDTO;
  cerradoAt: string | null; cerradoPor: UserRefDTO | null; version: string | null;
}
export interface PendingEventDTO { /* = IPendienteEventoResponse */ }
export interface CloseReasonsDTO { predefinidos: { key: CloseReasonKey; nombre: string }[]; personalizados: { id: string; nombre: string }[] }
export interface ActiveRemindersDTO { items: OrganizerItemDTO[]; total: number }
export type OrganizerCountsDTO = Record<OrganizerState, number>;
export interface OrganizerFilters { desde?: string; hasta?: string; clienteId?: string; responsableId?: string }
export interface ClosePendingBody { motivoKeys: CloseReasonKey[]; motivoIds: string[]; otro?: { texto: string }; comentario?: string; tagIds: string[]; version: string | null }
export interface PostponePendingBody { motivo: string; nuevoDia: string; nuevaHora: string; tagIds: string[]; version: string | null }
export interface OrganizerPreferenceDTO { activo: boolean }
```

El backend no importa estos tipos (sus respuestas siguen tipadas en `organizador.types.ts`). Un test
de tipos en `organizer.test.ts` del api-client fija la forma con un fixture.

### `@sofiapp/shared/notifications` (push)

```ts
export const PUSH_EVENT_TYPES = ['message.new', 'conversation.assigned', 'conversation.handoff', 'pendiente.due'] as const;
export type PushEventType = (typeof PUSH_EVENT_TYPES)[number];
export type ConversationPushType = Exclude<PushEventType, 'pendiente.due'>;
/** The only data a push carries: its type and one id (ADR 0027 D8). */
export type PushData =
  | { type: ConversationPushType; conversationId: string }
  | { type: 'pendiente.due'; pendienteId: string };
export const PUSH_TEXTS: Readonly<Record<PushEventType, string>> = {
  'message.new': 'Tienes un mensaje nuevo',
  'conversation.assigned': 'Te asignaron una conversación',
  'conversation.handoff': 'Sofi te transfirió una conversación',
  'pendiente.due': 'Tienes un pendiente por atender',
};
```

En el backend, `IPushPayload = PushData & { badge?: number }`. El `badge` sigue igual: conversaciones
asignadas sin leer, también en el push de pendiente.

### `@sofiapp/api-client`

```ts
export interface OrganizerApi {
  getPreference(): Promise<OrganizerPreferenceDTO>;
  setPreference(activo: boolean): Promise<OrganizerPreferenceDTO>;
  list(state: OrganizerState, filters: OrganizerFilters, page: number, limit?: number): Promise<Paginated<OrganizerItemDTO>>;
  counts(filters: OrganizerFilters): Promise<OrganizerCountsDTO>;
  active(): Promise<ActiveRemindersDTO>;
  get(id: string): Promise<OrganizerItemDTO>;                       // nuevo endpoint
  history(id: string): Promise<PendingEventDTO[]>;
  activity(filters: Pick<OrganizerFilters, 'clienteId' | 'responsableId'>, page: number, limit?: number): Promise<Paginated<PendingEventDTO>>;
  close(id: string, body: ClosePendingBody): Promise<OrganizerItemDTO>;
  postpone(id: string, body: PostponePendingBody): Promise<OrganizerItemDTO>;   // agrega `tz` (D3 de MOB-12)
  closeQuick(id: string): Promise<PendingDTO>;                      // POST /pendientes/:id/cerrar (embudo)
  reopen(id: string): Promise<PendingDTO>;                          // POST /pendientes/:id/reabrir
  listCloseReasons(): Promise<CloseReasonsDTO>;
  createCloseReason(nombre: string): Promise<{ id: string; nombre: string }>;
}
export const organizerKeys = {
  root: ['organizador'] as const,
  preference: ['organizador', 'preferencia'] as const,   // la que usa la web hoy (PREFERENCIA_KEY)
  list: (state, filters, page) => ['organizador', 'lista', state, filters, page] as const,
  counts: (filters) => ['organizador', 'conteos', filters] as const,
  active: ['organizador', 'activos'] as const,
  detail: (id: string) => ['organizador', 'detalle', id] as const,
  history: (id: string) => ['organizador', 'historial', id] as const,
  activity: (filters, page) => ['organizador', 'actividad', filters, page] as const,
  reasons: ['organizador', 'motivos'] as const,
  pending: ['pendientes'] as const,
};
```

Las claves exactas se copian de `useOrganizador.ts`: si una cambia, la web deja de refrescar sin
avisar (misma regla que `contactKeys`). `PendingDTO` es el tipo del embudo
(`features/pipeline/types.ts`) y pasa también a `@sofiapp/shared/organizer`.

`createOrganizerHooks` agrupa los hooks de lectura y las mutaciones. Al gestionar un pendiente, la
invalidación de la web (`ORGANIZADOR_KEY`, `PENDIENTES_KEY`, `['contact-notas', clienteId]`,
`['conversations']`) va en `onPendingChanged(qc, clienteId)`. `useActive` acepta `refetchInterval` y
`enabled`: el móvil lo apaga en segundo plano (`AppState`).

### Backend

| Método | Ruta | Middlewares | Respuesta |
|---|---|---|---|
| GET | `/api/organizador/pendientes/:id` | `authenticateJWT, requireTenant, requireCurrentSubscription, authorize(['admin']), authorizeRolEmpresa(ROLES_DATOS_SENSIBLES), validate(getPendienteSchema)` | `200 IOrganizadorPendienteResponse` · `404 'Pendiente no encontrado.'` |

```ts
// organizador.service.ts
export async function getPendiente(tenantId: TenantId, notaId: string, now = new Date()): Promise<IOrganizadorPendienteResponse> {
  const nota = await findOneScoped(ContactNote, tenantId, { _id: oid(notaId), pendiente: true }).lean<IContactNoteLean | null>();
  if (!nota) throw new AppError('Pendiente no encontrado.', 404);
  const [item] = await hidratarPendientes(tenantId, [nota], now);
  return item!;
}
```

**Barrido (D9, D10).** En `avisarVencidos`, la proyección del `findOneAndUpdateScoped` ya trae
`autorId` y `recordatorioAt`. Tras `publishRealtime`:

```ts
const { activo } = await getPreferencia(tenantId, String(nota.autorId));   // scoped, sin doc ⇒ true
if (activo) {
  enqueuePush(String(tenantId), String(nota.autorId), { type: 'pendiente.due', pendienteId: String(nota._id) });
}
```

El socket se sigue emitiendo con el switch apagado: la web ya lo ignora, y así no cambia su
comportamiento. La preferencia se cachea por `tenantId:autorId` dentro de una misma corrida del
barrido.

**Id determinista (`push.enqueue.ts`).** Para `pendiente.due`, `jobId: due-<tenantId>-<pendienteId>-<recordatorioAt ms>`.
El instante viaja aparte del payload: `enqueuePush(tenantId, userId, payload, { dueAt })`, porque el
push no debe llevarlo. BullMQ ignora un `add` con un `jobId` que ya existe. Posponer cambia
`recordatorioAt` y, con él, el id, así que el siguiente vencimiento produce su propio push. Sin `:` en
el id (BullMQ lo usa como separador).

**Gates en el worker.** `processPushSendJob` ya hace `isTenantEnabled(tenantId)` antes de leer tokens,
y `listUserTokens` es scoped por el `tenantId` del job: no hace falta código nuevo para el criterio 7
(empresa) ni para el aislamiento del push. Solo se agregan tests con un payload `pendiente.due`.

**Jobs BullMQ.** Ninguna cola nueva: el barrido sigue en `flow-runtime` y el push en `push`. Opciones de
envío: las mismas `PUSH_JOB_OPTS`.

### Móvil

- **Rutas:** `(tabs)/organizer` (lista) y `organizer/[id]` (detalle). `hrefForTarget({ kind: 'pending',
  pendienteId })` → `/organizer/${pendienteId}`.
- **`targetForPush`:** `type === 'pendiente.due'` y `pendienteId` que pasa `OBJECT_ID` → `pending`.
  Cualquier otra cosa → `inbox`, como hoy.
- **Primer plano:** `handleForegroundNotification` con un `pending` → `queryClient.invalidateQueries(organizerKeys.active)` y nada más.
- **Fechas:** el día civil y la hora se arman como en la web (`instanteLocal`, `manana` de `core`). La
  zona viaja con `deviceTimeZone()`.
- **Permiso:** `canSeeSensitiveData(user)` de `@sofiapp/core` decide si se muestran la pestaña, el
  dock y el realtime, igual que `usePuedeUsarOrganizador` de la web. El 403 no se reintenta.

## Notas

- **Por qué no un job retrasado (D9).** El barrido ya es la fuente de verdad de «qué venció»
  (`organizador-sweep.processor.ts`: escritura condicional sobre `notificadoPara`, más el evento
  `vencido` con índice único). Un segundo mecanismo duplicaría avisos o los dejaría huérfanos al
  borrar la nota. Si algún día se necesita precisión al segundo, se baja
  `ORGANIZADOR_SWEEP_INTERVAL_MS`, no se agrega otro disparador.
- **Worker caído.** Si el barrido no corre, no hay push. Al volver, el barrido avisa los vencidos que
  quedaron (un push por cada uno, como máximo `ORGANIZADOR_SWEEP_BATCH`). Es el mismo comportamiento
  del socket hoy.
- **Destinatario.** El push va al autor de la nota (`autorId`), igual que `activos` y el socket. Un
  coordinador ve en la lista los pendientes de su gente, pero solo recibe los avisos propios.
- **Anti-billing (§3 de `apps/mobile/CLAUDE.md`).** El 402 de `requireCurrentSubscription` se muestra
  con la pantalla de acceso no disponible de MOB-05, sin hablar de planes. El push no menciona pagos.
- **Diseño.** Antes de escribir cada componente se invocan las skills de la §2 de
  `apps/mobile/CLAUDE.md`. Se usan los componentes existentes (`TabScreen`, `Sheet`, `list-states`,
  y los de `components/ui`: `Button`, `Card`, `Switch`, `AlertDialog`) y los tokens. El dock no tapa la barra de pestañas y respeta el safe area.
- **Accesibilidad.** Los segmentos anuncian el conteo, el dock anuncia «N recordatorios pendientes» y
  cada acción tiene `accessibilityLabel`.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test`
- `pnpm turbo run build test --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` · `pnpm --filter @sofiapp/web test`
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`
- **Dispositivo real (dev build):**
  1. Crear desde la ficha una nota pendiente a 2 minutos, cerrar la app y esperar el push «Tienes un
     pendiente por atender» (canal «Recordatorios», sin datos del contacto). Tocarlo debe abrir el
     detalle.
  2. Repetir y posponer antes de que venza: el push llega a la hora nueva, no a la vieja.
  3. Repetir y cerrar antes de que venza: no llega nada.
  4. Con la app abierta: aparece el recordatorio con «Cerrar» y «Posponer», sin banner de sistema.
  5. Apagar el switch: no hay dock ni push.
- **Maestro:** `apps/mobile/.maestro/close-pending.yaml` contra el dev build y un usuario de prueba.
