# MOB-15 — Tasks

> Checklist de `plan.md`. Se marca a medida que avanza `/sdd-implement`. Se trabaja solo en
> `feat/MOB-15` y no se toca `feat/MOB-14`.

## Implementación

### 1. Backend: `moveTo` (D1), con el patrón de 6 archivos

- [x] `estado.validation.ts`: `deleteEstadoSchema.query.moveTo` como `objectId` opcional.
- [x] `estado.service.ts`: `deleteEstado(tenantId, actorId, id, moveTo?)`.
  - Valida el destino scoped (`404` si no existe; `400` si es la misma etapa o está archivada).
  - Mueve los leads con `updateManyScoped`.
  - Registra `lead.estado` por lead, en lotes de 100.
  - No atribuye conversión ni publica eventos.
  - Luego borra la etapa.
- [x] `estado.controller.ts`: pasa `req.user!.id` y `req.query.moveTo`. Sin `try/catch`.
- [x] Rutas sin cambios. Comprobar que `DELETE /:id` sigue con `authorizeRolEmpresa`.

### 2. Paquetes compartidos

- [x] `@sofiapp/shared/catalog` (tipos, cuerpos de petición y constantes), más el export en
  `package.json`. `inbox` toma de aquí `StageDTO` y `TagDTO`.
- [x] `@sofiapp/core/catalog`: `orderLike`, `moveUp`, `moveDown`, `deleteBlockFromError`,
  `canDeleteStage`, `CATALOG_COLOR_PRESETS`, `tagColors` y `contrastRatio`, más el export en `index.ts`.
- [x] `@sofiapp/api-client`: `catalog.api.ts`, `catalog.keys.ts` y `catalog.hooks.ts` (reordenamiento
  optimista con reversión e `invalidateCatalog`), más los exports en `index.ts`.

### 3. Web

- [x] `inbox-client.ts`: `catalogApi`.
- [x] `features/estados`: `api.ts` y `types.ts` sobre `catalogApi` y `shared`; `bloqueo.ts` delega en
  `core`; `useDeleteEstado` acepta `moveTo`.
- [x] `EliminarEtapaDialog`: selector de etapa destino («Mover N leads a…»), sin perder «Archivar».
  Invocar antes las skills de diseño.
- [x] `features/tags`: `api.ts` y `types.ts`; `tag-color.ts` reexporta de `core`; `TagColorPicker` toma
  los colores de `core`. Sin cambio visual.

### 4. Móvil

Antes de cada componente se invocan `emil-design-eng`, `impeccable:impeccable` y
`frontend-design:frontend-design`.

- [x] `src/lib/api.ts`: `catalogApi`. `src/catalog/hooks.ts`: `catalogHooks` y `useCatalogGuard`.
- [x] `src/catalog/color-picker.tsx` y `tag-chip.tsx` (con `tagColors` en claro y oscuro).
- [x] `src/stages/`:
  - lista con «Subir» y «Bajar»;
  - hoja de acciones;
  - formulario;
  - hoja de eliminar con destino;
  - avisos;
  - modo sin conexión.
- [x] `src/tags/`: lista con chip e insignia «Semáforo», formulario, eliminar con confirmación, avisos
  y modo sin conexión.
- [x] `app/(app)/stages.tsx` y `app/(app)/tags.tsx` reemplazan `ComingSoon` y aplican la guarda de rol.

### 5. Docs

- [x] `docs/api-contract.md` (`DELETE /api/estados/:id?moveTo`) y `docs/domain.md` (reasignar al
  eliminar una etapa).
- [x] `apps/mobile/CLAUDE.md` (resumen de MOB-15 y Maestro) y `docs/plans/07-app-movil.md` («Lo que
  decidió la spec»).

## Tests

### Aislamiento multi-tenant (obligatorio)

- [x] `tag.isolation.test.ts` (nuevo): B no lista, edita ni borra etiquetas de A, y el `$pull` al
  borrar en B no toca contactos de A.
- [x] `estado.isolation.test.ts`: un `moveTo` con una etapa de A desde B da `404` sin mover leads, y
  reasignar en A no mueve leads de B.

### Backend (casos)

- [x] Con `moveTo`, todos los leads pasan al destino, se registra un `lead.estado` por lead y la etapa
  se borra.
- [x] La reasignación no atribuye conversión, aunque el destino tenga `esConversion`.
- [x] Un destino archivado o igual da `400`. Sin `moveTo` y con leads sigue el `409 en_uso`. La etapa
  de entrada sigue con `409`.

### Paquetes y web

- [x] `core`: `orderLike`, `moveUp` y `moveDown` (extremos), `deleteBlockFromError` y `tagColors` (AA en
  claro y oscuro).
- [x] `api-client`: rutas, `uso`, `moveTo`, invalidaciones, y reordenamiento optimista con reversión.
- [x] Web: `EstadosPage` (aparece el destino y elimina con `moveTo`; «Archivar» se conserva) y
  `TagsPage` en verde.

### Móvil (RNTL)

- [x] Crear etapa y etiqueta (formulario, aviso e invalidación).
- [x] Editar etapa (nombre, color, activa) y etiqueta.
- [x] Eliminar una etapa vacía (confirmación) y una con leads (elegir destino → `remove(id, { moveTo })`).
- [x] La etapa de entrada no se puede eliminar.
- [x] Subir y bajar: envía el orden completo, con extremos deshabilitados y reversión si falla.
- [x] Eliminar etiqueta (confirmación).
- [x] Visibilidad por rol (`moreEntriesFor` y la guarda de pantalla).
- [x] Sin conexión: acciones deshabilitadas y aviso visible.

### E2E (Maestro)

- [x] `stages-and-tags.yaml`: crear una etapa, subirla, crear una etiqueta y eliminar las dos.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `test` en verde.
- [x] `pnpm turbo run build typecheck lint test` en verde.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 revisado (`moveTo` validado scoped antes de escribir).
- [ ] Revisión visual en claro y oscuro de las dos pantallas y sus hojas en el emulador.
- [x] `feat/MOB-14` sigue en `ec19b4d`, sin cambios.

## Notas de la implementación

Lo que cambió respecto del plan, sin cambiar el alcance:

- **Pedido en la revisión (2026-12-16): eliminar un lead desde el Embudo.** Cada tarjeta tiene una
  papelera junto a «Mover a…» que abre la misma hoja del detalle (motivo y confirmación,
  `DeleteLeadSheet`) y llama a `DELETE /api/leads/:id`. Al terminar se avisa con «Lead eliminado» y el
  tablero se refresca desde la API. Sin conexión queda deshabilitada. Sin cambios de backend. Tests en
  `leads.test.tsx` (elimina, error del API, sin conexión).
- **Pedido en la revisión (2026-12-16): etapas desde el Embudo y rediseño del tablero.**
  - En la vista Embudo, el + de la cabecera crea una etapa; en Lista sigue creando un lead.
  - El lápiz junto a «Filtros» (o mantener pulsado un banner) abre Editar, Archivar o Reactivar y
    Eliminar de la etapa, con la misma reasignación de leads que Más › Etapas. La lógica vive en
    `src/stages/stage-panels.tsx` (`useStagePanels`), que usan las dos pantallas. Solo para
    `SETTINGS_ROLES`.
  - Banners con barra lateral del color de la etapa y el total con su unidad («2 leads»); una línea
    «Etapa N de M» reemplaza el aviso de deslizar y el encabezado repetido de cada página.
  - Tarjetas con una barra de acciones con texto («Pendientes», «Mover») y la papelera aparte, en gris.
  - Tests en `leads.test.tsx`: crear, editar y eliminar con reasignación desde el tablero, y el + oculto
    sin permiso.
- **Pedido en la revisión (2026-12-16): página dorada «Pendientes» al inicio del Embudo.**
  - No es una etapa con leads: es la primera página del tablero, con un banner ámbar (`#CA8A04`, el
    «Ámbar» de la paleta de etapas) y el número de recordatorios abiertos (en rojo los vencidos).
  - Lista en orden cronológico los recordatorios abiertos de las notas de los leads (vencidos,
    pendientes y pospuestos del Organizador): «Vencidos» primero y luego un grupo por día («Hoy»,
    «Mañana», «Viernes, 18 de diciembre»), con la hora, el lead y la nota. Cada uno abre su pendiente.
  - Solo para quien puede ver el Organizador (`useCanUseOrganizer`); sin ese permiso el tablero abre en
    la primera etapa. Sin cambios de backend: cada pendiente del Organizador es una nota de un contacto.
  - `src/pipeline/agenda.ts` (agrupación, con tests) y `src/pipeline/agenda-page.tsx` (página y banner).
- `deleteEstado(tenantId, id, reassign?)`: el actor y `moveTo` van en un tercer argumento opcional
  (`{ moveTo, actorId }`), para no romper a quien ya lo llamaba. El actor es `req.user!.sub`.
- `deleteBlockFromError` vive en `@sofiapp/api-client`, no en `core`: lee un `ApiError`, como
  `userDependenciesFromError`.
- `@sofiapp/shared/catalog` reexporta `StageDTO` y `TagDTO` de `inbox` (no al revés), sin duplicarlos.
- En el móvil, el chip es `CatalogChip`, dentro de `src/catalog/color-picker.tsx`. La guarda es
  `useCanConfigure`: sin rol, la pantalla lo explica (como Usuarios y Campañas) en vez de redirigir.
- `impeccable:impeccable` no está instalada en este entorno; se aplicaron `frontend-design` y, en la
  web, `emil-design-eng` (en el móvil manda `apps/mobile/CLAUDE.md` §2.6).
- Resultados: backend 3513 tests (4 omitidos); `pnpm turbo run build typecheck lint test` de
  `shared`, `core`, `api-client`, web y móvil, 16 de 16 tareas (móvil 370 tests, 46 suites).

## Definición de "hecho"

- Los 8 criterios de `spec.md` están cumplidos y verificados.
- Todas las casillas están marcadas.
- `spec.md` tiene `**Estado:** implementado`.
- No hay commits ni push sin autorización.
