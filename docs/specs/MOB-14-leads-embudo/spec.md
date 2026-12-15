# MOB-14 — Leads y Embudo (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 13 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027. Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, reglas 7 y 8),
> `apps/mobile/CLAUDE.md` (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción) y
> `apps/backend/CLAUDE.md`.

**Estado:** creado

## Historia

Como asesor quiero consultar y gestionar mis leads y moverlos por las etapas del embudo desde el
celular, para avanzar las ventas sin estar en el computador.

## Objetivo

Hoy la pestaña **Leads** (`app/(app)/(tabs)/leads.tsx`) y el **Embudo** (`app/(app)/pipeline.tsx`, desde
«Más») son provisionales (`ComingSoon`, MOB-10). La web tiene `apps/frontend/src/features/leads`
(tabla, filtros, detalle en hoja, crear, borrar con motivo, etapa y semáforo) y
`apps/frontend/src/features/pipeline` (Kanban, mover de etapa, tiempo real).

| Uso | Endpoint | Cambia en MOB-14 |
|---|---|---|
| Lista paginada y filtrable | `GET /api/leads?page&limit&estado&asesor&semaforo&etiqueta&desde&hasta` | **+ `q`** (D3) |
| Detalle | `GET /api/leads/:id` | — |
| Crear (desde una conversación) | `POST /api/leads` | — |
| Cambiar etapa | `PATCH /api/leads/:id/stage` (publica `lead:stage-changed`) | — |
| Cambiar semáforo | `PATCH /api/leads/:id/status` | — |
| Historial de semáforo | `GET /api/leads/:id/historial` | — |
| Eliminar con motivo | `DELETE /api/leads/:id?motivo=` | — |
| Embudo | `GET /api/pipeline?limit&asesor&semaforo&desde&hasta` | — |
| Catálogos | `GET /api/estados`, `GET /api/semaforos`, `GET /api/tags`, usuarios | — |
| Selector de conversación | `GET /api/conversations` | **+ `q`** (D3) |

Todas las rutas de leads y pipeline van con `authenticateJWT` + `requireTenant` +
`requireCurrentSubscription` + `authorize(['admin'])`; `tenantId` sale del token.

**Lo que se comprobó antes de decidir:** `GET /api/pipeline` **no** devuelve las columnas completas.
Trae la primera página por etapa activa (`limit` 20, máx. 50) y el `total` real, con orden
`createdAt: -1`. `GET /api/leads?estado=<key>&page=N` usa el mismo filtro (`buildLeadFilter`) y el
mismo orden. Por eso la condición de la historia («si `/pipeline` devuelve las columnas completas,
agregar paginación por etapa en el backend») **no se cumple** y el backend del embudo no cambia (D5).

## Decisiones

- **D1 — Contratos a `@sofiapp/shared/leads` (subruta nueva).** Pasan de
  `apps/frontend/src/features/{leads,pipeline}/types.ts` los DTOs de lectura (`LeadDTO`,
  `LeadListItemDTO`, `HistorialSemaforoDTO`, `TrafficLightDTO`, `PipelineDTO`, `PipelineColumnDTO`),
  los filtros (`LeadsFilters` con `q`, `PipelineFilters`), `DELETE_REASONS` y el esquema Zod de la
  query de lista (`leadListQuerySchema`), que también compone el backend. Se reutilizan de
  `@sofiapp/shared/inbox` `StageDTO`, `CreateLeadBody`, `LeadSummaryDTO`, `TagDTO` y `Paginated`, sin
  duplicarlos. Los campos legados en español (`estado`, `semaforo`, `etiquetas`, `campanas`…) se quedan
  (regla 8). La web reexporta con sus nombres actuales.
- **D2 — Lógica pura a `@sofiapp/core` (`leads`).** Etiquetas de los motivos de borrado
  (`DELETE_REASON_LABEL`), cuenta de filtros activos y limpieza de filtros vacíos (`activeLeadFilters`),
  «quedan más en esta etapa» (`stageHasMore(total, loaded)`) y el movimiento optimista de una tarjeta
  entre columnas (`moveCardBetweenColumns`), que la web y el móvil usan igual.
- **D3 — Búsqueda por texto (`q`) en el backend.** `GET /api/leads` y `GET /api/conversations`
  aceptan `q` (texto de 1 a 80 caracteres, recortado). Busca **por nombre o teléfono** sin distinguir
  mayúsculas, con la entrada **escapada** como literal: nunca se interpreta como expresión regular del
  usuario. Si `q` trae dígitos, el teléfono se compara solo con ellos. La consulta sigue pasando por
  `findScoped`/`countScoped`, así que **nunca cruza tenants**. La web de Leads gana el campo
  «Buscar por nombre o teléfono» en sus filtros; la bandeja web no cambia.
- **D4 — `@sofiapp/api-client`.** Incluye `createLeadsApi(transport)` (lista, detalle, crear,
  etapa, semáforo, historial, borrar, embudo y catálogos de semáforos), `leadsKeys` (conserva las
  raíces `['leads']` y `['pipeline']` de la web, así el tiempo real invalida lo mismo en las dos apps),
  `createLeadsHooks` y `applyLeadEvent(queryClient, 'lead:stage-changed')`. La web delega
  `features/leads/api.ts` y la parte de leads de `features/pipeline/api.ts` (los pendientes y el PDF se
  quedan) sin cambiar lo que se ve, salvo la búsqueda de D3.
- **D5 — Embudo paginado por etapa sin backend nuevo.** La primera página de cada etapa sale de
  `GET /api/pipeline`. «Cargar más» en una etapa pide `GET /api/leads?estado=<key>&page=N` con los
  mismos filtros. La lista de la etapa se arma con `useInfiniteQuery`, cuya página 1 se siembra con
  la columna del embudo. El contador de la etapa es siempre el `total` del backend.
- **D6 — Navegación.** La pestaña Leads tiene en la cabecera un segmento «Lista | Embudo».
  `/leads/[id]` es el detalle (pantalla apilada), `/leads/new` la creación y `/pipeline` (entrada de
  «Más») abre el mismo Embudo. Tocar una notificación o un lead de la bandeja sigue abriendo la
  conversación como hoy.
- **D7 — Lista.**
  - FlashList con paginación infinita (20 por página, se piden más antes de llegar al final) y
    deslizar hacia abajo para refrescar.
  - Campo de búsqueda con espera de 300 ms; enviar vacío limpia `q`.
  - «Filtros» abre una `Sheet` con etapa, asesor (grupos y personas, como la web), semáforo, etiqueta
    y rango de fechas (`DayField` de `@expo/ui`, como en MOB-12, MOB-13 y MOB-17; un rango invertido
    se señala y no se envía). El botón muestra cuántos filtros hay activos, y «Limpiar» los quita todos.
  - Cada fila muestra el nombre, el teléfono, el punto de etapa con su color, el semáforo, el
    responsable y la última actividad relativa.
- **D8 — Detalle.** Muestra la cabecera (nombre, teléfono, correo, responsable y fecha de creación).
  Debajo van **Etapa** y **Semáforo**, que se editan con una `Sheet` de opciones cada uno, con la
  actual marcada y sin clasificar permitido en el semáforo. Siguen **Etiquetas** (las del contacto,
  incluidas las de campaña), **Campañas** recibidas, el **Historial de semáforo** paginado (quién, de
  qué a qué y cuándo) y el botón principal **«Abrir conversación»** hacia
  `/conversations/[conversacionId]`. Al final, **«Eliminar lead»**: una hoja pide el motivo, que es
  obligatorio y sale de `DELETE_REASONS`, y un diálogo de confirmación en rojo antes de borrar. Al
  borrar, vuelve a la lista y la invalida.
- **D9 — Crear.** «Nuevo lead» (botón en la cabecera de la lista) abre un selector de conversaciones
  con búsqueda (`q`, D3) y paginación. Las conversaciones que ya tienen lead se ven deshabilitadas, con
  la marca «Ya es lead». Al elegir una se abre el formulario con **nombre, teléfono y correo
  prellenados** del contacto y validados con el esquema de `@sofiapp/shared/inbox`. Al guardar se llama
  a `POST /api/leads` y se abre el detalle del lead nuevo. Un `409` (teléfono duplicado o conversación
  ya convertida) se explica con el mensaje del backend. «Crear lead» desde el hilo (MOB-07) sigue igual.
- **D10 — Embudo.** Es una FlashList **horizontal paginada** (`pagingEnabled`, `snapToInterval` al
  ancho de pantalla) con una etapa activa por página, en el orden del catálogo.
  - **Cabecera de etapa:** barra con su color, nombre, el contador `total` con cifras tabulares y
    los puntos de página. Si la etapa es de salida (`esSalida`), se marca así.
  - Dentro de la página va la lista vertical de tarjetas de la etapa (D5) con sus cuatro estados.
  - **Tocar** una tarjeta abre el detalle. **«Mover a…»** (botón de la tarjeta o pulsación larga)
    abre una `Sheet` con las etapas activas y la actual marcada.
  - Al elegir una, el movimiento es **optimista**: la tarjeta pasa a la otra etapa, los contadores
    cambian (`moveCardBetweenColumns`) y una vibración ligera lo confirma. Si el backend falla, se
    revierte y se muestra el error.
  - Los filtros del embudo son los del backend: asesor, semáforo y fechas. No hay `estado` ni `q`,
    porque `/pipeline` los rechaza con `.strict()`.
  - Sin arrastrar y soltar: «Mover a…» es la forma accesible y la que ya usa el hilo.
- **D11 — Tiempo real.** `PATCH /leads/:id/stage` ya publica `lead:stage-changed` y la web ya invalida
  `['pipeline']` y `['leads']`: **un movimiento desde el móvil se ve en la web sin cambios de
  backend**. El móvil escucha el mismo evento en `useRealtime` con `applyLeadEvent`, que también usa la
  web. Al reconectar y al volver a primer plano invalida leads y pipeline.
- **D12 — Sin conexión.** Con `useIsOnline()` (`onlineManager` ↔ NetInfo):
  - La lista, el detalle y el embudo muestran lo último cargado, porque la caché de TanStack Query se
    conserva en memoria. `OfflineBanner` avisa arriba.
  - Crear, cambiar etapa o semáforo, mover y eliminar quedan **deshabilitados**, con el texto «Sin
    conexión: podrás hacer cambios cuando vuelva la red». Las mutaciones no se encolan, a diferencia de
    los envíos de MOB-07.
- **D13 — Errores y acceso.** Los errores pasan por `mobileErrorMessage`. Un lead que no existe o es
  de otra empresa devuelve `404`, y el detalle lo muestra como «Este lead ya no existe» con «Volver».
  El móvil nunca manda `tenantId`.
- **D14 — Diseño.** Antes de escribir cada componente se invocan `emil-design-eng`,
  `impeccable:impeccable` y `frontend-design:frontend-design` (regla 7 y §2 de `apps/mobile/CLAUDE.md`).
  Se usan los componentes de `src/components/ui` (`Button`, `Input`, `Card`, `AlertDialog`,
  `RadioGroup`, `Text`) y `Sheet`, con colores de `useThemeColors()` y tokens semánticos, prolijos en
  light y dark, con áreas táctiles de 44 pt o más y etiquetas de accesibilidad.

- **D15 — Notas con recordatorio en el lead (ampliación del 2026-12-15).** El detalle del lead tiene
  la sección «Notas», la misma de la ficha del contacto (MOB-12 D10) sobre `lead.contacto.id`: una
  nota puede quedar **pendiente** con día, hora y aviso previo (a la hora, 5 o 10 min antes). Es
  opcional. **El backend no cambia**: reutiliza `POST/GET /api/clientes/:clienteId/notas`, con su
  mismo gate de roles (`canSeeSensitiveData`), y el recordatorio sale por los caminos que ya existen:
  recordatorios activos (`GET /api/organizador/activos`), aviso en la app y push `pendiente.due`
  (MOB-13). Sin conexión, la nota no se puede guardar (D12).
- **D16 — Recordatorios en la campana del móvil.** Como en la web (HU-PDF-02), la campana suma las
  notificaciones sin leer y los recordatorios activos, y la pantalla de notificaciones los lista
  arriba, en «Recordatorios». Cada uno abre su pendiente en el Organizador (`/organizer/[id]`). Solo
  con permiso y con los recordatorios activados (`useRemindersOn`). Reutiliza la consulta de
  `organizerHooks.useActive`, que ya usa el aviso de la app, así que no agrega peticiones.

- **D17 — Confirmación «Lead creado».** Al crear un lead, desde la pestaña Leads o desde el hilo de la
  bandeja, aparece arriba un aviso «Lead creado» con «<nombre> entró al embudo.». Se va solo a los 4 s
  y se puede cerrar antes con la X. Es un componente propio (`src/components/toast.tsx`, con el estilo
  del aviso de push de MOB-08), no navega y se anuncia al lector de pantalla.

## Alcance

**Incluye**

- `q` en `GET /api/leads` y `GET /api/conversations`, con tests de aislamiento y de comportamiento.
- Subruta `@sofiapp/shared/leads`, módulo `leads` de `@sofiapp/core` y API, claves, hooks y evento en
  `@sofiapp/api-client`, con tests.
- Migración de la web sin cambio visible, más el campo de búsqueda en Leads.
- En el móvil: lista con búsqueda y filtros, detalle, creación desde una conversación, etapa,
  semáforo, eliminación, embudo deslizable con «Mover a…», tiempo real y modo sin conexión.
- Notas del lead con recordatorio opcional (día, hora y aviso) y recordatorios en la campana del
  móvil (D15, D16).
- Tests RNTL, flujo Maestro y docs.

**Fuera**

- Editar nombre, teléfono o correo del lead: el backend no lo admite y la web tampoco lo ofrece.
- Crear un lead sin conversación (formulario o importación): HU-CRM-01 lo deja fuera.
- CRUD de etapas y etiquetas: es **MOB-15**.
- Arrastrar y soltar en el embudo, la columna «Pendientes» y el PDF de pendientes (HU-PDF-01/02).
- Encolar cambios sin conexión.
- Búsqueda por texto en la bandeja web.

## Criterios de aceptación

1. **Lista:** se busca por nombre o teléfono (`q`) y se filtra por etapa, asesor, semáforo, etiqueta y
   fechas, como en la web, con paginación infinita fluida y deslizar para refrescar.
2. **Detalle:** muestra etiquetas, historial de semáforo, campañas y el botón «Abrir conversación»,
   que lleva al hilo.
3. **Gestión:** el usuario crea un lead desde una conversación (con datos prellenados), cambia la
   etapa y el semáforo, y elimina con motivo obligatorio y confirmación. Cada acción refresca la lista,
   el detalle y el embudo. Al crear un lead, desde Leads o desde el hilo, aparece «Lead creado», que se
   cierra solo o con la X (D17).
4. **Embudo:** una etapa por pantalla con su contador real; se desliza entre etapas y cada etapa carga
   más leads al llegar al final.
5. **«Mover a…»:** cambia la etapa del lead (optimista, con reversión si falla), y la web abierta lo
   refleja en tiempo real por `lead:stage-changed`. Un movimiento hecho en la web también se ve en el
   móvil.
6. **Sin conexión:** la lista, el detalle y el embudo muestran lo último cargado; las acciones se
   deshabilitan con el aviso.
7. **Calidad visual:** cada pantalla tiene sus cuatro estados (cargando, error con «Reintentar», vacío
   con texto propio y contenido) y queda prolija en light y dark con los tokens.
8. **Web y paquetes:** la web se ve y se comporta igual, salvo el campo de búsqueda. Build, lint y
   tests de la web en verde. `shared`, `core` y `api-client` con tests en verde.
9. **Aislamiento multi-tenant:**
   - Un lead de otra empresa responde `404` en `GET`, `PATCH /stage`, `PATCH /status`, `DELETE` y en
     el historial.
   - `q` nunca devuelve leads ni conversaciones de otro tenant (tests nuevos en
     `lead.isolation.test.ts` y `conversation.isolation.test.ts`).
   - `pipeline.isolation.test.ts` en verde y `pnpm --filter @sofiapp/api typecheck` en verde.

10. **Notas y recordatorios (D15, D16):** en el detalle del lead se crea una nota y, si se marca como
    pendiente, se elige día, hora y aviso. El recordatorio aparece en la campana del móvil (contador y
    lista «Recordatorios», que abre el pendiente) y en la de la web. Sin conexión no se puede guardar.
    Quien no tiene permiso para leer notas no ve la sección.

## Dependencias

- **MOB-10** (pestañas, «Más» y pantallas provisionales): hecho.
- Reutiliza de MOB-07 `StageDTO`, `LeadSummaryDTO`, `CreateLeadBody`, `listStages` y `createLead`. De
  MOB-12 y MOB-13 toma `DayField`, y de MOB-03 los grupos de usuarios (`groupOptions`, `membersOf`).
- **MOB-15** depende de esta spec.
