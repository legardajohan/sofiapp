# MOB-15 — Plan técnico

> Este archivo es el CÓMO de `spec.md`. Las decisiones D1–D5 están allí y aquí no se repiten. El
> código va en inglés y los textos de interfaz en español (regla 8).

## 1. Archivos a crear o tocar

```
apps/backend/src/features/estado/
├── estado.validation.ts          # deleteEstadoSchema.query: { moveTo?: objectId } (D1)
├── estado.controller.ts          # pasa actorId (req.user!.id) y moveTo
├── estado.service.ts             # deleteEstado(tenantId, actorId, id, moveTo?) + reassignLeads
├── estado.crud.test.ts           # casos de reasignación
└── estado.isolation.test.ts      # + moveTo entre tenants (D5)
apps/backend/src/features/tag/
└── tag.isolation.test.ts         # NUEVO (D5)

packages/shared/
├── package.json                  # export "./catalog"
└── src/catalog/{index,catalog.types}.ts

packages/core/src/
├── catalog.ts                    # orderLike, moveUp/moveDown, deleteBlockFromError,
│                                 # canDeleteStage, CATALOG_COLOR_PRESETS, tagColors, contrastRatio
├── catalog.test.ts               # incluye los tests portados de tag-color
└── index.ts

packages/api-client/src/
├── catalog.api.ts · catalog.keys.ts · catalog.hooks.ts · catalog.test.ts
└── index.ts

apps/frontend/src/
├── api/inbox-client.ts           # catalogApi
├── features/estados/
│   ├── api.ts · types.ts         # sobre catalogApi y los tipos de shared
│   ├── hooks/useEstados.ts       # useDeleteEstado({ id, moveTo? })
│   ├── lib/bloqueo.ts            # delega en deleteBlockFromError de core
│   ├── components/EliminarEtapaDialog.tsx   # + selector de etapa destino (D1)
│   └── pages/EstadosPage.test.tsx
└── features/tags/
    ├── api.ts · types.ts · hooks/useTags.ts
    ├── lib/tag-color.ts          # reexporta tagColors/contrastRatio de core
    └── components/TagColorPicker.tsx        # presets desde core

apps/mobile/
├── app/(app)/stages.tsx · app/(app)/tags.tsx   # reemplazan ComingSoon
├── src/lib/api.ts                # catalogApi
├── src/catalog/
│   ├── hooks.ts                  # catalogHooks, useCanConfigure, useCatalogGuard
│   ├── color-picker.tsx          # presets + vista previa tagColors (D4)
│   ├── tag-chip.tsx
│   └── __fakes__/catalog-fixtures.ts
├── src/stages/
│   ├── stages-screen.tsx · stage-row.tsx
│   ├── stage-form-sheet.tsx · stage-actions-sheet.tsx · delete-stage-sheet.tsx
│   └── stages.test.tsx
├── src/tags/
│   ├── tags-screen.tsx · tag-row.tsx · tag-form-sheet.tsx · delete-tag-sheet.tsx
│   └── tags.test.tsx
└── .maestro/stages-and-tags.yaml

docs/api-contract.md · docs/domain.md · apps/mobile/CLAUDE.md · docs/plans/07-app-movil.md
```

## 2. Contratos

### 2.1 Backend: `moveTo` (D1)

```ts
// estado.validation.ts
export const deleteEstadoSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: z.object({ moveTo: objectId.optional() }),
});
```

`deleteEstado(tenantId, actorId, estadoId, moveTo?)`:

1. Busca la etapa con `findByIdScoped(Estado, tenantId, estadoId)`; si no existe, responde `404`. Si
   es la etapa de entrada, responde `409 { motivo: 'entrada' }`, como hoy.
2. Cuenta los leads con `contarLeadsConEstado(tenantId, etapa.key)`.
   - Si hay leads y no llega `moveTo`, responde `409 { motivo: 'en_uso', enUso, key }`, como hoy.
   - Si hay leads y llega `moveTo`:
     - Busca el destino con `findByIdScoped(Estado, tenantId, moveTo)`. Si no existe, `404`
       («Etapa de destino no encontrada.»). Si es la misma etapa o está archivada, `400`.
     - Lee los ids de los leads con `findScoped(Lead, tenantId, { estado: etapa.key })`,
       proyectando solo `_id`.
     - Mueve todos con
       `updateManyScoped(Lead, tenantId, { estado: etapa.key }, { $set: { estado: destino.key } })`.
     - Registra un `recordAuditEvent(tenantId, { actorId, accion: 'lead.estado', entidad: 'lead',
       entidadId, antes: { estado: etapa.key }, despues: { estado: destino.key } })` por lead, con
       `Promise.all` en lotes de 100.
     - **No** llama a `atribuirConversion` ni a `publishRealtime` (D1 y D2).
   - Si no hay leads, `moveTo` se ignora: no hay nada que mover.
3. Borra la etapa con `findOneAndDeleteScoped(Estado, tenantId, { _id })`.

Todo pasa por el repositorio scoped y el `tenantId` sale del token. La etapa destino se valida en el
tenant antes de escribir nada, así que un id ajeno no llega a mover ningún lead.

### 2.2 `@sofiapp/shared/catalog` (D3)

```ts
export interface StageDTO { id; key; label; color; orden; activo; esDefecto; esSalida; esConversion; leads?: number }
export interface CreateStageBody { label: string; color?: string }
export interface UpdateStageBody { label?; color?; orden?; activo?; esSalida?; esConversion? }
export interface ReorderStagesBody { ids: string[] }
export type DeleteStageReason = 'en_uso' | 'entrada';
export interface DeleteStageBlock { reason: DeleteStageReason; inUse: number }
export interface TagDTO { id; nombre; color; semaforo: TrafficLightSlug | null; origen?; campaignId? }
export interface CreateTagBody { nombre: string; color: string }
export interface UpdateTagBody { nombre?: string; color?: string }
export const TAG_NAME_MAX = 60;
export const ENTRY_STAGE_KEY = 'nuevo';
export const DEFAULT_STAGE_COLOR = '#475569';
```

- `StageDTO` y `TagDTO` de `@sofiapp/shared/inbox` se definen a partir de estos, ya sea con
  reexportación o con `Pick`, así no hay dos copias.
- Los campos del API que ya están en español (`label`, `orden`, `activo`, `nombre`…) se conservan
  tal cual, porque son legado del contrato. Todo nombre nuevo va en inglés.

### 2.3 `@sofiapp/core` — `catalog` (D3)

- `orderLike(stages, ids)`: el `ordenarComo` de la web, puro.
- `moveUp(stages, id)` y `moveDown(stages, id)`: devuelven los ids en el nuevo orden, o `null` si la
  etapa está en un extremo.
- `deleteBlockFromError(error)`: lee el `409` desde un `ApiError` del transporte compartido.
- `canDeleteStage(stage)`: devuelve `false` si es la etapa de entrada.
- `CATALOG_COLOR_PRESETS`: los 8 colores, con su nombre (los mismos de la web).
- `tagColors(hex, theme)` y `contrastRatio`: se mueven desde `apps/frontend/src/features/tags/lib/tag-color.ts`.

### 2.4 `@sofiapp/api-client` (D3)

```ts
createCatalogApi(transport): {
  stages: { list(opts?: { withUsage?: boolean }); create(body); update(id, body); reorder(ids); remove(id, opts?: { moveTo?: string }) };
  tags:   { create(body); update(id, body); remove(id) };   // la lectura sigue en inboxApi.listTags
}
catalogKeys = { stages: ['estados'], stagesWithUsage: ['estados', 'uso'], tags: ['tags'] }
createCatalogHooks(api) → useStagesWithUsage, useCreateStage, useUpdateStage, useReorderStages
  (optimista sobre stagesWithUsage, con reversión), useDeleteStage, useCreateTag, useUpdateTag, useDeleteTag
invalidateCatalog(qc) → ['estados'], ['pipeline'], ['leads'], ['tags'], ['lead']
```

La web conserva sus `toast` en sus propios wrappers y el móvil usa `showToast`. Los hooks
compartidos no muestran avisos.

### 2.5 Móvil (D4)

- **Guarda de rol.** `useCatalogGuard()` usa `canConfigure(session.user)`; si da `false`, hace
  `router.replace('/more')`. La entrada de «Más» ya filtra con `moreEntriesFor`.
- **`stages-screen`:**
  - FlashList con las activas en orden y las archivadas al final, atenuadas.
  - Cada fila lleva «Subir» y «Bajar» con `accessibilityLabel` «Subir {etapa}» y «Bajar {etapa}»,
    y un objetivo táctil de 44 px.
  - «Nueva etapa» va en la cabecera.
- **`stage-actions-sheet`:** Editar, Archivar o Reactivar, y Eliminar. Si `canDeleteStage` da
  `false`, muestra el motivo en lugar de «Eliminar».
- **`delete-stage-sheet`:**
  - Sin leads: confirmación en rojo.
  - Con leads: «Mover N leads a…» con un `RadioGroup` de las etapas activas, excepto la propia. El
    botón «Mover y eliminar» queda deshabilitado hasta que se elige un destino.
  - Si el `409` llega igual (por una carrera), la hoja cambia al modo con destino.
- **`tag-form-sheet` y `stage-form-sheet`:** `Input`, `ColorPicker` y `Switch`. Validan nombre
  obligatorio y longitud máxima.
- **Sin conexión:** `onlineManager` y `OfflineBanner`; las acciones quedan deshabilitadas.
- **Avisos** (`showToast`): «Etapa creada», «Etapa actualizada», «Etapa archivada», «Etapa
  reactivada», «Etapa eliminada», «Leads movidos a {destino} y etapa eliminada», «Etiqueta creada»,
  «Etiqueta actualizada» y «Etiqueta eliminada».

## 3. Notas

- **Rama apilada.** `feat/MOB-15` se adelantó por fast-forward hasta `ec19b4d` (MOB-14). Ningún
  commit de MOB-15 toca `feat/MOB-14`. Cuando MOB-14 se fusione en `mobile`, MOB-15 se actualizará
  de forma controlada y con autorización.
- **Conflictos esperables en ese merge:** solo exportaciones de índice (`api-client`, `core`,
  `shared/package.json`), como pasó en MOB-14.
- **Auditoría por lead.** Una etapa con miles de leads genera miles de eventos. Se escriben en lotes
  de 100. Si algún día pesa, se puede pasar a `insertMany` en el servicio de auditoría con su propia
  spec.
- **Etiquetas de semáforo.** Ya hoy se renombran y recolorean sin perder su `slug`, y se pueden
  borrar. El móvil solo las marca con la insignia «Semáforo».

## 4. Verificación

- `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` (incluye
  `estado.isolation` y `tag.isolation`).
- `pnpm turbo run test --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint`, y los tests de la web.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`.
- Revisión visual en claro y oscuro en el emulador, y Maestro `stages-and-tags.yaml`.
