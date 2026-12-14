# MOB-13 — Organizador y recordatorios de pendientes (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 12 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027 (D6, D7, D8 y la «Enmienda 2»). Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token,
> regla 8), `apps/mobile/CLAUDE.md` (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción, §8
> observabilidad, push) y `apps/backend/CLAUDE.md` (patrón de 6 archivos, cadena de middlewares).

**Estado:** implementado

## Historia

Como asesor quiero ver y gestionar mis pendientes y recibir un aviso cuando vencen, aunque la app esté
cerrada, para no olvidar ningún seguimiento.

## Objetivo

Hoy la pestaña Organizador del móvil es provisional (`ComingSoon`). La web ya tiene el Organizador
completo (HU-PDF-01 y HU-PDF-02): lista por estado con filtros y conteos, la pila de recordatorios
vencidos (`RecordatoriosStack`), el historial de cada pendiente y el feed de actividad, cerrar con
motivo, posponer, reabrir y el switch «Activar Organizador y recordatorios». El worker ya tiene un
barrido (`organizador-sweep`, cada 60 s) que detecta los vencimientos, deja el evento `vencido` en el
historial y avisa al autor por socket (`pendiente:vencido`).

MOB-13 lleva todo eso al móvil y suma lo único que la web no necesita: un **push** cuando vence un
pendiente, para avisar con la app cerrada.

| Pieza web | Endpoint | Roles |
|---|---|---|
| `OrganizadorSwitch` | `GET/PUT /api/organizador/preferencias` | `admin` + `ROLES_DATOS_SENSIBLES` |
| `OrganizadorTable`, `OrganizadorFilters` | `GET /api/organizador/pendientes`, `GET /api/organizador/conteos` | ídem |
| `RecordatoriosStack` | `GET /api/organizador/activos` | ídem |
| `HistorialPendienteSheet`, `ActividadFeed` | `GET /api/organizador/pendientes/:id/historial`, `GET /api/organizador/historial` | ídem |
| `CerrarPendienteDialog`, `PosponerPendienteDialog` | `POST /api/organizador/pendientes/:id/cerrar` y `/posponer`, `GET/POST /api/organizador/motivos-cierre` | ídem |
| Reabrir (embudo) | `POST /api/pendientes/:id/reabrir` | ídem |
| **Nuevo** | `GET /api/organizador/pendientes/:id` | ídem |

## Decisiones

- **D1 — Contratos a `@sofiapp/shared/organizer` (subruta nueva).** Pasan de
  `apps/frontend/src/features/organizador/types.ts`: estados, `MotivoKey`, el pendiente, los eventos,
  los motivos, los activos, los conteos, los filtros y los cuerpos de cerrar y posponer. Los nombres
  nuevos van en inglés (regla 8); los **campos** legados del backend (`programadoDia`, `vecesPospuesto`,
  `motivoKeys`…) se quedan. La web los reexporta con sus alias actuales: no se renombra nada en la web.
- **D2 — Lógica pura a `@sofiapp/core`.** Lo que hoy vive en `features/organizador/lib/organizador.ts`
  (nombre del cliente, armado del «pendiente gestionable», instante local, «mañana», «avisa en…»,
  «venció hace…») y las etiquetas de estado y de tipo de evento. La web y el móvil hablan igual.
- **D3 — `@sofiapp/api-client`.** `createOrganizerApi(transport)` con todas las llamadas de la tabla
  (más reabrir) y `createOrganizerHooks` con sus hooks y `organizerKeys`. Las claves son las que la web
  ya usa (`['organizador']`, `['pendientes']`): las notas de MOB-12 ya las invalidan. La web migra a
  esas funciones sin cambios visibles.
- **D4 — Pestaña Organizador.** Segmentos por estado con su conteo (Pendientes, Vencidos, Pospuestos,
  Cerrados) y una vista «Historial» (feed de actividad). Los filtros (rango de fechas, responsable y
  cliente) van en una hoja. La lista es paginada. Sin permiso de notas (`canSeeSensitiveData` falso), la
  pestaña muestra el motivo y no hay recordatorios.
- **D5 — Detalle del pendiente** a pantalla completa (`/organizer/[id]`). Muestra cliente, descripción,
  programación, responsable, estado y la línea de tiempo del historial. Ofrece «Cerrar» y «Posponer» si
  está abierto, «Reabrir» si está cerrado, y «Abrir conversación». Lo lee con el endpoint nuevo
  `GET /organizador/pendientes/:id`, para abrirlo desde un push aunque no esté en la página cargada.
- **D6 — Hojas de cerrar y posponer.** Cerrar: motivos predefinidos y de la empresa (varios), «Otros
  motivos» con texto, comentario y etiquetas. Posponer: fecha y hora con el `DateTimePicker` de
  `@expo/ui` (ya en el dev build desde MOB-10) y un motivo. Ambas mandan `version`. Si otro usuario o
  pestaña ya gestionó el pendiente, se muestra el mensaje del 409 («Este pendiente ya fue gestionado.»)
  y se refresca.
- **D7 — Switch del Organizador** en la cabecera de la pestaña, optimista y con reversión, igual que
  la web. Apagado: no hay recordatorios en la app ni pushes de pendientes. La lista sigue visible.
- **D8 — Recordatorio en la app.** Equivalente móvil de `RecordatoriosStack`, montado una vez en el
  layout `(app)`. La fuente de verdad es `GET /organizador/activos`, con sondeo cada 60 s en primer
  plano. Los eventos `pendiente:vencido` y `pendiente:updated` del socket solo invalidan la caché.
  Muestra el primer recordatorio con «Cerrar» y «Posponer» y el contador del resto. Se puede minimizar,
  pero no descartar: un recordatorio solo se va gestionándolo.
- **D9 — Push `pendiente.due` desde el barrido.** El barrido encola el push justo después de emitir
  `pendiente:vencido`, para el mismo destinatario (el autor de la nota). **Esto reemplaza el «job
  retrasado agendado al crear o posponer» del texto de la historia**, por estas razones:
  - El barrido ya decide qué está vencido con una escritura condicional que evita duplicados
    (`notificadoPara`), y solo avisa lo abierto y vigente. Posponer cambia `recordatorioAt`, y el aviso
    sale a la hora nueva sin tocar nada. Cerrar, reabrir o eliminar antes de vencer no dejan nada
    agendado que cancelar.
  - Un job retrasado exigiría agendar y cancelar desde 6 o 7 lugares (crear, editar y borrar la nota,
    posponer, cerrar, reabrir y el relleno de legados) y competiría con el barrido.
  - El costo es la precisión: el push llega hasta `ORGANIZADOR_SWEEP_INTERVAL_MS` (60 s) después del
    aviso, igual que el socket de la web hoy.

  El job lleva un **id determinista** por nota e instante. Si un reintento del barrido encolara dos
  veces el mismo vencimiento, se envía uno solo.
- **D10 — Contenido y gates del push.** Texto fijo «Tienes un pendiente por atender», canal Android
  `reminders` («Recordatorios», ya reservado en MOB-08) y como `data` solo `{ type, pendienteId }`.
  Nunca el texto de la nota, el nombre del contacto ni el motivo (ADR 0027 D8, Ley 1581). No se envía
  si:
  - la empresa no está habilitada (el worker de push ya lo verifica, ADR 0025);
  - el autor apagó el switch del Organizador.
- **D11 — Deep link.** `targetForPush` (lista blanca de MOB-08) reconoce `pendiente.due` con un
  `pendienteId` bien formado y abre `/organizer/<id>`. Si la sesión no permite abrirlo, sigue la regla de
  MOB-08 (el destino espera a la sesión). Con la app abierta no hay banner de sistema: el recordatorio
  de D8 ya lo muestra.
- **D12 — Cero datos del contacto en logs y Sentry.** El móvil no escribe en consola ni manda a
  Sentry la descripción, el motivo ni el comentario. Los errores se muestran con `apiErrorMessage`.
  Se suman casos al `scrub` de MOB-08.

## Alcance

**Incluye**
- Paquetes: `@sofiapp/shared/organizer`, los tipos de push en `@sofiapp/shared/notifications`, la
  lógica de `@sofiapp/core` (D2) y el Organizador en `@sofiapp/api-client` (D3).
- Backend: `GET /api/organizador/pendientes/:id`, el evento de push `pendiente.due` y el encolado
  desde el barrido con sus gates.
- Web: `organizador/api.ts`, `types.ts`, `lib/organizador.ts`, `hooks/useOrganizador.ts` y el
  cerrar/reabrir de `pipeline/api.ts` delegan en los paquetes, sin cambios visibles.
- Móvil: pestaña, filtros, detalle con historial, hojas de cerrar y posponer, switch, recordatorio
  global, deep link del push y E2E de Maestro.

**Fuera**
- Crear un pendiente desde el Organizador: se crea como nota en la ficha (MOB-12), igual que en la web.
- La columna «Pendientes» del embudo y el PDF de pendientes (MOB-14 o la web).
- Gestionar el catálogo de motivos fuera de la hoja de cerrar (crear uno nuevo sí, desde la hoja).
- Notificaciones locales programadas en el teléfono: el aviso es del servidor, con la app cerrada.
- Cambiar la precisión del barrido (sigue en 60 s).

## Criterios de aceptación

1. La pestaña Organizador lista los pendientes por estado con sus conteos, filtra por rango de fechas,
   responsable y cliente, y muestra el historial (feed de actividad). Los recordatorios activos se ven
   en la app (criterio 4).
2. Un pendiente se cierra con motivo, se pospone a otra fecha y hora (con motivo) y se reabre. Cada
   acción queda en su historial, visible en el detalle.
3. El usuario activa o desactiva el Organizador desde la app, igual que en la web. El cambio se ve en
   los dos lados.
4. Con la app abierta, un pendiente que vence aparece como recordatorio con «Cerrar» y «Posponer», en
   menos de un minuto, por socket y por sondeo (si se pierde el socket, el sondeo lo trae).
5. Con la app cerrada llega un push con el texto fijo «Tienes un pendiente por atender», por el canal
   «Recordatorios» y sin datos del contacto. Al tocarlo se abre el detalle del pendiente.
6. Posponer hace que el aviso llegue a la nueva hora. Si se cierra, se elimina o se reabre antes de
   vencer, no llega push. Un vencimiento produce como máximo un push.
7. Una empresa no habilitada no recibe pushes de pendientes. Un usuario con el Organizador apagado
   tampoco.
8. Cada usuario solo ve los pendientes que la web le muestra según su rol (gate
   `ROLES_DATOS_SENSIBLES`), siempre del tenant del token.
9. La web pasa build, lint y tests sin cambios visibles tras la extracción. `shared`, `core` y
   `api-client` pasan sus tests.
10. Ningún dato del pendiente se escribe en logs ni se envía a Sentry (tests del `scrub`).
11. Todo queda prolijo en light y dark, con tokens y componentes existentes.
12. **Aislamiento multi-tenant:** con el token de otra empresa, `GET /organizador/pendientes/:id`, el
    historial, cerrar, posponer y reabrir responden 404 y no cambian nada. El push de un pendiente solo
    lee tokens y preferencias del tenant de la nota. Tests nuevos y los existentes de `organizador`,
    `pendiente` y `push` en verde; `pnpm --filter @sofiapp/api typecheck` en verde.

## Dependencias

- **MOB-12** (fusionado en `mobile`, PR #78): notas con «Marcar como pendiente», `contactKeys.pending`
  y `contactKeys.organizer`.
- MOB-10: pestaña provisional del Organizador y `@expo/ui` en el dev build.
- MOB-08: push, canales de Android (`reminders` reservado), `targetForPush` y el destino pendiente.
- HU-PDF-01 y HU-PDF-02 (backend y web del Organizador, y el barrido).
