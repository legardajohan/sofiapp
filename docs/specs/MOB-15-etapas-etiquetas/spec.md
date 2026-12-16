# MOB-15 — Etapas del embudo y Etiquetas (spec)

> **Spec-Driven Development.** Este archivo dice el QUÉ y el porqué. El CÓMO va en `plan.md` y la
> ejecución en `tasks.md`. Es el orden 14 de la segunda ola de `docs/plans/07-app-movil.md` y aplica
> el ADR 0027. Mandan:
> - el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, reglas 7 y 8);
> - `apps/mobile/CLAUDE.md` (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción);
> - `apps/backend/CLAUDE.md`.
>
> Rama apilada sobre MOB-14: `feat/MOB-15` sale de `feat/MOB-14` (`ec19b4d`) y no la modifica.

**Estado:** implementado

## Historia

Como administrador quiero crear, editar y ordenar las etapas del embudo y las etiquetas desde el
celular, para ajustar el proceso comercial donde esté.

## Objetivo

Hoy **Etapas** (`app/(app)/stages.tsx`) y **Etiquetas** (`app/(app)/tags.tsx`) son pantallas
provisionales (`ComingSoon`, MOB-10), aunque ya tienen su entrada en «Más»
(`src/navigation/mobile-nav-config.ts`, con `SETTINGS_ROLES`). La web las gestiona en
`apps/frontend/src/features/estados` y `apps/frontend/src/features/tags`.

| Uso | Endpoint | Cambia en MOB-15 |
|---|---|---|
| Lista de etapas (con número de leads) | `GET /api/estados?uso=true` | — |
| Crear etapa | `POST /api/estados` | — |
| Editar etapa (nombre, color, activa, salida, conversión) | `PATCH /api/estados/:id` | — |
| Ordenar el embudo (lista completa) | `PATCH /api/estados/orden` | — |
| Eliminar etapa | `DELETE /api/estados/:id` | **+ `?moveTo=<id>`** (D1) |
| Lista de etiquetas | `GET /api/tags` | — |
| Crear, editar y eliminar etiqueta | `POST /api/tags`, `PATCH` y `DELETE /api/tags/:id` | — |

Todas las rutas usan `authenticateJWT`, `requireTenant`, `requireCurrentSubscription` y
`authorize(['admin'])`. Las de escritura suman `authorizeRolEmpresa(ROLES_CONFIGURACION)`. El
`tenantId` sale del token.

**Lo que se comprobó antes de decidir:**
- `deleteEstado` no reasigna. Responde `409`:
  - con `{ motivo: 'entrada' }` para la etapa `nuevo`;
  - con `{ motivo: 'en_uso', enUso }` si la etapa tiene leads.
  La web ofrece entonces «Archivar etapa».
- El aislamiento de etapas ya tiene `estado.isolation.test.ts`. El de etiquetas no tiene archivo
  propio: solo hay un caso entre tenants en `tag.service.test.ts`.
- Al cambiar la etapa de un lead (`updateLeadEstado`) se registra la auditoría `lead.estado`, que
  alimenta su historial de etapa. También se atribuye la conversión de campañas y se publica
  `lead:stage-changed`.

## Decisiones

- **D1 · Reasignar al eliminar** (se decidió contigo).
  - `DELETE /api/estados/:id` acepta `?moveTo=<id de etapa>`. La etapa de destino tiene que:
    - ser del tenant; si no, responde `404`, como si no existiera;
    - estar activa y ser distinta de la que se borra; si no, responde `400`.
  - Con `moveTo`, todos los leads de la etapa pasan al destino en una sola escritura scoped. Cada
    lead recibe un evento de auditoría `lead.estado` (`antes` y `después`), así su historial cuenta
    la verdad. Después se borra la etapa.
  - **No se atribuye conversión de campañas**: es limpieza administrativa, no una venta.
  - Sin `moveTo` y con leads, el `409 en_uso` sigue igual, así la web actual no se rompe.
  - La etapa `nuevo` sigue sin poder eliminarse.
  - La web gana el mismo selector de destino en su diálogo y conserva «Archivar» como alternativa.
- **D2 · El cambio se ve al refrescar** (se decidió contigo).
  - No se crea un evento nuevo de tiempo real.
  - En el mismo celular, cada cambio invalida etapas, Embudo, leads y etiquetas, así que el Embudo
    se actualiza al instante.
  - En la web se ve al recargar o al volver a la pestaña (`staleTime` de 60 s y refetch al enfocar).
  - La reasignación masiva no publica `lead:stage-changed` por cada lead.
- **D3 · Extracción a los paquetes compartidos.**
  - **`@sofiapp/shared/catalog`**: los tipos de etapa y etiqueta completos y sus cuerpos de petición,
    el bloqueo de borrado, el tope del nombre de etiqueta, la clave de la etapa de entrada y el
    color por defecto.
  - **`@sofiapp/core` (`catalog`)**: reordenar, subir y bajar, leer el bloqueo de un error, la
    paleta de colores y `tagColors` con `contrastRatio`, que se mueven desde la web.
  - **`@sofiapp/api-client`**: `createCatalogApi`, `catalogKeys` (conserva las claves de la web) y
    `createCatalogHooks`, con reordenamiento optimista y reversión si falla.
  - **Web:** migra sus `api.ts` y hooks sin cambio visual, salvo el destino de D1.
- **D4 · Pantallas del móvil.**
  - **Etapas:**
    - Lista con color, nombre, número de leads y estado activo o archivado.
    - «Subir» y «Bajar» en cada fila, deshabilitados en los extremos.
    - Al tocar una fila se abre una hoja de acciones: Editar, Archivar o Reactivar, Eliminar.
    - Formulario en hoja inferior: nombre, color y «Activa». «Etapa de salida» y «Cuenta como
      venta» se muestran solo al editar, como en la web.
    - Eliminar pide confirmación en rojo y, si hay leads, la etapa de destino.
  - **Etiquetas:**
    - Lista con chip de color y la marca «Semáforo» en las de sistema.
    - Crear, editar y eliminar en hojas inferiores, con confirmación.
  - **Selector de color:** los 8 colores compartidos con la web, con vista previa legible en claro y
    oscuro. No hay hex libre en el móvil.
  - **Sin conexión:** se ve lo último cargado y las acciones quedan deshabilitadas con aviso, igual
    que en MOB-14.
  - **Confirmaciones:** se reutiliza el aviso de MOB-14 D17. Reordenar no muestra aviso.
- **D5 · Aislamiento entre empresas.**
  - Nuevo `tag.isolation.test.ts`.
  - `estado.isolation.test.ts` gana los casos de `moveTo`: una etapa destino de otra empresa da
    `404` y no toca leads, y reasignar en una empresa no mueve los leads de otra.
- **Diseño:** antes de escribir cada componente se invocan `emil-design-eng`,
  `impeccable:impeccable` y `frontend-design:frontend-design`, y se usan los componentes de
  `src/components/ui`, `Sheet` y los tokens.

## Alcance

**Incluye:**
- El parámetro `moveTo` en el backend, con sus tests de casos y de aislamiento, y el test de
  aislamiento de etiquetas.
- La extracción a `shared`, `core` y `api-client`, y la migración de la web.
- El selector de destino en el diálogo web de eliminar etapa.
- Las pantallas móviles de Etapas y Etiquetas, el selector de color y los modos sin conexión y por
  rol.
- RNTL, tests de paquetes y de la web, y un flujo de Maestro.

**Fuera de alcance:**
- Arrastrar para reordenar en el móvil.
- Color en hex libre en el móvil.
- Eventos de tiempo real del catálogo.
- Cambiar las reglas de las etiquetas de campaña o de semáforo.
- Editar la clave (`key`) de una etapa.

## Criterios de aceptación

1. **Etapas.** Se crean, se editan (nombre, color, activa) y se eliminan.
   - Si la etapa tiene leads, se elige la etapa de destino y los leads se mueven con su historial,
     sin contar conversión.
   - La etapa `nuevo` no se puede eliminar y la pantalla explica por qué.
2. **Orden.** «Subir» y «Bajar» guardan el orden completo del embudo de forma optimista y lo
   revierten si falla. El Embudo del móvil lo refleja al instante y la web al refrescar.
3. **Etiquetas.** Se crean, editan y eliminan con nombre y color, y al eliminar se quitan de los
   contactos. Las etiquetas de semáforo conservan su función aunque se renombren.
4. **Visibilidad por rol.** Solo `SETTINGS_ROLES` (de `@sofiapp/core`) ve las entradas de «Más» y
   las pantallas; otro rol vuelve a «Más». La API es la que decide.
5. **Sin conexión.** Se ve lo último cargado y crear, editar, ordenar y eliminar quedan
   deshabilitados con aviso.
6. **Claro y oscuro.** Las dos pantallas y las hojas quedan prolijas en los dos temas, con los cuatro
   estados (cargando, error, vacío y contenido) y colores con contraste AA (`tagColors`).
7. **Web y paquetes.** El diálogo de eliminar etapa ofrece la etapa de destino y conserva
   «Archivar». `@sofiapp/web` pasa build, lint y tests. `shared`, `core` y `api-client` tienen tests
   en verde.
8. **Aislamiento multi-tenant.** Un tenant no lista, edita, ordena ni elimina etapas o etiquetas de
   otro, y `moveTo` nunca toca leads ni etapas ajenas: `tag.isolation.test.ts` (nuevo) y
   `estado.isolation.test.ts` en verde. `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`)
   pasa y la suite del backend queda en verde.

## Dependencias

- **MOB-14**, por la subruta `@sofiapp/shared/leads`, las claves `['leads']` y `['pipeline']`, el
  Embudo y el aviso de D17. La rama es apilada.
- MOB-10, por «Más» y la configuración de navegación por rol.
