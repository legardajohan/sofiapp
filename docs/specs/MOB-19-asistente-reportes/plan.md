# MOB-19 — Plan técnico

> El CÓMO de `spec.md`. La ejecución va en `tasks.md`.

## Archivos a crear / tocar

### Paquetes compartidos

- `packages/api-client/src/message-reports.api.ts`, `message-reports.keys.ts`,
  `message-reports.hooks.ts` y `message-reports.test.ts`; exportar desde `src/index.ts`.
- `packages/core/src/message-reports.ts` y `message-reports.test.ts`; exportar desde `src/index.ts`.
- `@sofiapp/shared`: sin cambios (`MessageReportDTO`, `MessageReportStatusDTO`, `Paginated` en
  `@sofiapp/shared/inbox`).

### Backend

- Sin cambios. Se corren `tests/isolation/message-report.isolation.test.ts` y el typecheck.

### Web (sin cambio visible)

- `apps/frontend/src/api/inbox-client.ts`: `export const messageReportsApi = createMessageReportsApi(webTransport)`.
- `apps/frontend/src/features/message-reports/api.ts`: `listMessageReports` y `reviewMessageReport`
  delegan con sus firmas actuales; `MESSAGE_REPORTS_PAGE_SIZE` se reexporta del `api-client`.
- `apps/frontend/src/features/message-reports/hooks/useMessageReports.ts`: claves de
  `messageReportsKeys`; mismos toasts.
- `apps/frontend/src/features/message-reports/pages/MessageReportsPage.tsx`: `REASON_LABEL`,
  `formatDate` y la línea de autoría salen de `@sofiapp/core`. El test no se toca.

### Móvil

- `apps/mobile/src/lib/api.ts`: `messageReportsApi`.
- `apps/mobile/src/assistant-reports/`:
  - `hooks.ts`: `messageReportsHooks` y `useCanSeeAssistantReports`.
  - `assistant-reports-screen.tsx`: pestañas, FlashList infinita y cuatro estados.
  - `report-card.tsx`: tarjeta con «Abrir conversación» y «Marcar como revisado».
  - `__fakes__/report-fixtures.ts` y `assistant-reports.test.tsx`.
- `apps/mobile/app/(app)/assistant-reports.tsx`: monta la pantalla en lugar de `ComingSoon`. El
  título de su `Stack.Screen` pasa a «Reportes de respuestas».
- `apps/mobile/.maestro/assistant-reports.yaml`.

### Docs

- `apps/mobile/CLAUDE.md`: estado, sección «Asistente IA › Reportes (MOB-19)» y Maestro.
- `apps/frontend/CLAUDE.md`: la línea de MOB-07 dice que la API va por `@sofiapp/api-client`.
- `docs/plans/07-app-movil.md`: «Lo que decidió la spec» de MOB-19.

## Contratos

### `@sofiapp/api-client`

```ts
export const MESSAGE_REPORTS_PAGE_SIZE = 20;

export interface MessageReportsApi {
  /** GET /message-reports?status&page&limit — newest first. */
  list(status: MessageReportStatusDTO, page: number, limit?: number): Promise<Paginated<MessageReportDTO>>;
  /** PATCH /message-reports/:id { status: 'reviewed' } — the API records who (token) and when. */
  review(id: string): Promise<MessageReportDTO>;
}

export const messageReportsKeys = {
  root: ['message-reports'],
  list: (status, page) => ['message-reports', status, page],     // web: paged table (current key)
  pages: (status) => ['message-reports', 'pages', status],        // mobile: endless list
};

export interface MessageReportsHooks {
  useList(status, page): UseQueryResult<Paginated<MessageReportDTO>>;            // keepPreviousData
  useListPages(status, enabled?): UseInfiniteQueryResult<InfiniteData<Paginated<MessageReportDTO>>>;
  useReview(): UseMutationResult<MessageReportDTO, Error, string>;              // invalidates root
}
```

Los reintentos son los de MOB-16: ante 403 o 404 no se reintenta. La página siguiente se calcula con
`page * limit < total`.

### `@sofiapp/core` (`message-reports`)

```ts
export const MESSAGE_REPORT_REASON_LABEL: Record<MessageReportReasonDTO, string>; // Ofensivo, Incorrecto
export function formatReportDate(iso: string): string;  // Intl es-CO, dateStyle medium + timeStyle short
export function reportAuthorLine(r: Pick<MessageReportDTO, 'status' | 'reportedBy' | 'reviewedBy' | 'reviewedAt'>): string;
// open → «Reportado por Ana»; reviewed → «Revisado por Juan el 3 dic 2026, 10:15 a. m.»;
// without a name → «alguien del equipo».
```

### Endpoints (sin cambios)

| Método y ruta | Middlewares |
|---|---|
| `GET /api/message-reports` | `authenticateJWT → requireTenant → requireCurrentSubscription → authorize(['admin']) → validate → asyncHandler` |
| `PATCH /api/message-reports/:id` | igual |

## Notas

- **Pestañas:** cada estado tiene su propia lista infinita y su caché; al cambiar de pestaña no se
  vuelve a pedir la otra si sigue fresca.
- **Revisar:**
  - `useReview` invalida `['message-reports']`, así que Pendientes y Revisados se rehacen.
  - No hay escritura optimista: el reporte desaparece de Pendientes cuando el API confirma, y el
    botón muestra «Marcando…» mientras tanto.
  - Las dos listas comparten la raíz, así que el número de cada pestaña no se muestra (evita una
    petición extra).
- **Abrir conversación:** el hilo ya maneja un 404 o un error. No se valida antes si el asesor puede
  ver ese contacto.
- **Tokens del motivo:** los mismos de la web: `bg-destructive-subtle text-destructive` para ofensivo y
  `bg-warning-subtle text-warning-foreground` para incorrecto (ya están en `global.css`). Se comprueban
  en light y dark.
- **Fechas:** `formatReportDate` usa `Intl` con `es-CO`. Hermes trae `Intl`; en Jest se compara con la
  misma función, no con un texto fijo.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` (aislamiento de reportes).
- `pnpm turbo run build test lint --filter @sofiapp/core --filter @sofiapp/api-client`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y los tests de la web.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`.
- Manual en dev build: reportar una respuesta desde un hilo, verla en Pendientes, abrir la
  conversación, marcarla como revisada y verla en Revisados; light y dark.
