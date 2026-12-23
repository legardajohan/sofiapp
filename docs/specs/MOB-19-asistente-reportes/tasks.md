# MOB-19 — Tasks

> Checklist de ejecución de `plan.md`. Se ejecuta con `/sdd-implement MOB-19-asistente-reportes` sobre
> la rama `feat/MOB-18` (a pedido: sin rama nueva; el PR va hacia `mobile`).

## Implementación

### 1. Paquetes compartidos

- [x] `@sofiapp/core/message-reports`: `MESSAGE_REPORT_REASON_LABEL`, `formatReportDate`,
      `reportAuthorLine` (D2).
- [x] `@sofiapp/api-client`: `createMessageReportsApi`, `MESSAGE_REPORTS_PAGE_SIZE`,
      `messageReportsKeys` y `createMessageReportsHooks` (D1).

### 2. Web (sin cambio visible)

- [x] `messageReportsApi` en `src/api/inbox-client.ts`; `features/message-reports/api.ts` delega con
      las mismas firmas.
- [x] `useMessageReports.ts` con `messageReportsKeys` (mismos toasts).
- [x] `MessageReportsPage.tsx` toma etiquetas, fecha y autoría de `@sofiapp/core`.
- [x] `MessageReportsPage.test.tsx` pasa sin tocarlo.

### 3. Móvil

- [x] Invocar las skills de la §2 de `apps/mobile/CLAUDE.md` antes de escribir componentes.
- [x] `src/lib/api.ts` (`messageReportsApi`) y `src/assistant-reports/hooks.ts`.
- [x] `report-card.tsx` (D3, D4) y `assistant-reports-screen.tsx` (pestañas, FlashList infinita,
      pull to refresh, cuatro estados, acceso D5).
- [x] La ruta `app/(app)/assistant-reports.tsx` monta la pantalla; el título del `Stack.Screen` es
      «Reportes de respuestas».
- [x] Revisar §3: ningún texto de plan ni pago.

## Tests

### Backend

- [x] Sin cambios: `message-report.isolation.test.ts` en verde (cada tenant lista lo suyo, revisar uno
      ajeno da 404, la revisión registra quién y cuándo).

### Paquetes

- [x] `core`: etiquetas, línea de autoría (abierto, revisado y sin nombre) y fecha.
- [x] `api-client`: ruta, query y cuerpo de `list` y `review`; claves bajo la raíz.

### Móvil (RNTL)

- [x] Pestañas: Pendientes por defecto; Revisados pide `status=reviewed`.
- [x] La tarjeta muestra motivo, contacto, fecha, texto de Sofi (o el aviso de que no existe),
      comentario y autoría.
- [x] «Abrir conversación» navega a `/conversations/[clienteId]`.
- [x] «Marcar como revisado» llama a `review(id)`, el reporte sale de Pendientes y Revisados lo
      muestra con «Revisado por …».
- [x] Un fallo al marcar muestra el aviso y deja el reporte.
- [x] Estados vacío (texto de cada pestaña) y error con «Reintentar».
- [x] Paginación: al llegar al final se pide la página 2.
- [x] Acceso: sin rol o con un 403, el mensaje; no se piden reportes sin rol.

### E2E

- [x] Maestro `assistant-reports.yaml` (escrito; se corre a mano): Más → Asistente IA › Reportes → Pendientes → abrir
      conversación → volver → marcar como revisado → Revisados.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test`.
- [x] `pnpm turbo run build test lint --filter @sofiapp/core --filter @sofiapp/api-client`.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y tests de la web.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`.
- [x] Checklist PR de `docs/multi-tenancy.md` §9 (sin endpoints nuevos: confirmar que el móvil no
      manda `tenantId`).
- [ ] Prueba manual en dev build, en light y dark (pendiente, a mano).
- [x] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

- Los 10 criterios de `spec.md` se cumplen y cada uno tiene un test o un paso de verificación.
- La web se comporta igual que antes.
- `spec.md` pasa a `**Estado:** implementado`.
