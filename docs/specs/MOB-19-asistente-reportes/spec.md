# MOB-19 — Asistente IA › Reportes en el móvil (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 18 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027. Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, regla 8), `apps/mobile/CLAUDE.md`
> (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción) y `apps/backend/CLAUDE.md`.

**Estado:** implementado

## Historia

Como administrador quiero revisar desde el celular las respuestas de Sofi que el equipo reportó, para
corregir problemas de la IA a tiempo.

## Objetivo

Hoy `/assistant-reports` en el móvil es provisional (`ComingSoon`, MOB-10). Su entrada de «Más»
(«Asistente IA › Reportes») ya está filtrada por `SETTINGS_ROLES`, los tres roles de empresa, igual
que la web (`RequireConfiguracion`, ADR 0018). Desde MOB-07 el equipo reporta respuestas de Sofi
desde el móvil, y la empresa las revisa en la web (`/settings/assistant/reports`,
`apps/frontend/src/features/message-reports/`). La web ya llama por `webTransport`, pero con funciones
propias, no con `@sofiapp/api-client`.

| Endpoint | Para qué | Middlewares |
|---|---|---|
| `GET /api/message-reports?status&page&limit` | Reportes del tenant, más nuevos primero, paginados (`limit` ≤ 100) | `authenticateJWT → requireTenant → requireCurrentSubscription → authorize(['admin'])` |
| `PATCH /api/message-reports/:id` `{ status: 'reviewed' }` | Marcar como revisado; registra `reviewedBy` (del token) y `reviewedAt` | Igual |

Cada reporte (`MessageReportDTO`, ya en `@sofiapp/shared/inbox`) trae:

- el motivo (`offensive` o `incorrect`) y el comentario;
- el texto del mensaje de Sofi (`null` si ya no existe);
- el contacto (`clienteId` y `contactName`);
- quién reportó, quién revisó y cuándo, y la fecha.

**El backend no cambia.** Su aislamiento ya está probado en `tests/isolation/message-report.isolation.test.ts`:
cada tenant lista solo lo suyo, revisar un reporte ajeno responde 404, y la revisión registra quién y
cuándo.

MOB-19 lleva la pantalla al celular. Extrae la API y las etiquetas a los paquetes compartidos y migra
la web sin cambio visible.

## Decisiones

- **D1 — API a `@sofiapp/api-client`.**
  - `createMessageReportsApi(transport)` tiene dos funciones, `list` y `review`, con
    `MESSAGE_REPORTS_PAGE_SIZE = 20`.
  - `messageReportsKeys`: raíz `['message-reports']`, la que ya usa la web; la página de la web y la
    lista infinita del móvil viven bajo esa raíz.
  - `createMessageReportsHooks`:
    - `useList` es la página de la web;
    - `useListPages` es la lista infinita del móvil;
    - `useReview` invalida la raíz y no muestra toast (cada app avisa a su manera).
  - **La web se migra:**
    - `features/message-reports/api.ts` delega en `messageReportsApi` (`src/api/inbox-client.ts`) con
      las mismas firmas, así que el test de la página no cambia;
    - sus hooks usan `messageReportsKeys` y conservan sus toasts.
  - No hay subruta nueva en `shared`: los tipos ya están en `@sofiapp/shared/inbox`.
- **D2 — Etiquetas a `@sofiapp/core` (`message-reports`).**
  - `MESSAGE_REPORT_REASON_LABEL` («Ofensivo», «Incorrecto»).
  - `reportAuthorLine(report)`: «Reportado por …» o «Revisado por … el …», con «alguien del equipo» si
    no hay nombre.
  - `formatReportDate(iso)`: el formato de fecha y hora de la web.
  - La web importa estas mismas funciones: los dos textos no pueden separarse.
- **D3 — Pantalla** (`/assistant-reports`, con cabecera nativa «Reportes de respuestas»).
  - Dos pestañas, Pendientes (por defecto) y Revisados, con `Chips`. Cada una tiene su lista infinita
    con FlashList y pide la página siguiente al acercarse al final.
  - Pull to refresh y cuatro estados: cargando, error con «Reintentar», vacío con el texto de la web, y
    contenido.
  - Cada tarjeta muestra:
    - el motivo como insignia (ofensivo en tono destructivo, incorrecto en tono de advertencia);
    - el contacto y la fecha;
    - «Sofi respondió» con el texto (como mucho 6 líneas, `selectable`), o «El mensaje ya no está
      disponible.»;
    - el comentario de quien reportó;
    - la línea de autoría de D2.
- **D4 — Acciones.**
  - **«Abrir conversación»** navega a `/conversations/[clienteId]`. Si la persona no puede ver ese
    hilo, la pantalla del hilo ya lo dice (404 o error).
  - **«Marcar como revisado»** (solo en Pendientes) es directo, sin confirmación: es reversible en
    sentido práctico y la web tampoco confirma.
    - Mientras se envía, el botón queda ocupado.
    - Al confirmarse, el reporte sale de Pendientes y aparece en Revisados, con quién y cuándo (se
      invalidan las dos listas).
    - Un fallo se avisa con `mobileErrorMessage`.
- **D5 — Acceso.**
  - `useCanSeeAssistantReports` (`SETTINGS_ROLES`, el mismo filtro de la entrada en «Más»).
  - Sin rol, o ante un 403, se muestra «Los reportes del asistente no están disponibles para tu rol».
  - El móvil nunca envía `tenantId`.

## Alcance

**Incluye**

- `@sofiapp/api-client` (message-reports) y `@sofiapp/core` (`message-reports`), con tests.
- La web migrada sin cambio visible.
- Móvil: pantalla con pestañas, tarjetas, lista infinita, abrir conversación y marcar como revisado.
- Tests RNTL y el flujo de Maestro `assistant-reports.yaml`.

**Fuera**

- Reportar una respuesta (ya existe desde MOB-07).
- Reabrir un reporte revisado, filtrar por motivo o editar la configuración del asistente desde el
  móvil.
- Push al recibir un reporte nuevo.
- Cambios en el backend. Una revisión repetida vuelve a registrar quién la hizo, como hoy en la web.

## Criterios de aceptación

1. La pantalla muestra los reportes en Pendientes y Revisados. Cada uno lleva motivo, mensaje de Sofi
   (o el aviso de que ya no existe), contacto, comentario, quién reportó y fecha.
2. La lista carga más páginas al llegar al final y se refresca al tirar hacia abajo.
3. «Abrir conversación» lleva al hilo del contacto (`/conversations/[clienteId]`).
4. «Marcar como revisado» saca el reporte de Pendientes y lo muestra en Revisados con «Revisado por …
   el …».
5. Los estados vacío (con el texto de cada pestaña) y de error (con «Reintentar») se ven.
6. Solo ven la pantalla los roles de `SETTINGS_ROLES`. Sin rol o ante un 403 aparece el mensaje de
   acceso.
7. La web no cambia: build, lint y el test de `MessageReportsPage` en verde, sin tocarlo.
8. `api-client` y `core` tienen tests.
9. Todo queda prolijo en light y dark con tokens; el lint del móvil (incluido el anti-billing) pasa.
10. **Aislamiento:** los reportes son solo del tenant del token. `message-report.isolation.test.ts` y
    `pnpm --filter @sofiapp/api typecheck` en verde.

## Dependencias

- **MOB-10:** entrada de «Más» por rol.
- **MOB-07:** reportar respuestas desde el móvil (crea los datos).
- **MOB-06:** el hilo `/conversations/[id]`.
- **MOB-17:** `Chips`.
