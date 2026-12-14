# MOB-16 — Tasks

> Checklist de ejecución de `plan.md`. Se ejecuta con `/sdd-implement MOB-16-campanas-seguimiento`
> en la rama `feat/MOB-16` (sale de `mobile`; el PR va hacia `mobile`).

## Implementación

### 1. Paquetes compartidos

- [x] `@sofiapp/shared/campaigns`: tipos de lectura, métricas y `CampaignProgressEvent` (D1); export
      `./campaigns` en `package.json`.
- [x] `@sofiapp/core/campaigns`: etiquetas, `formatRate`, `percentage`, `hasResults`, `liveResults`,
      `isBeforeMeasurement`, `SCHEDULE_MIN_LEAD_MS`, `campaignActions` y `campaignProgress` (D2), con
      tests.
- [x] `@sofiapp/api-client`: `createCampaignsApi`, `campaignsKeys`, `createCampaignsHooks`,
      `applyCampaignProgress` y `scheduleWindowFromError` (D3), con tests de rutas, `zona`, multipart
      de `reschedule`, claves y aplicación del evento.

### 2. Web — migración

- [x] `types.ts` reexporta de `@sofiapp/shared/campaigns` con los alias actuales.
- [x] `api.ts`: lectura, métricas, acciones y `rescheduleCampaign` delegan en `campaignsApi`.
- [x] `lib/metricas.ts`, `lib/pacing.ts` y `lib/programacion.ts` reexportan de `@sofiapp/core` lo que
      se movió.
- [x] `hooks/useCampaigns.ts` usa `campaignsKeys`; `useCampaignRealtime` usa `applyCampaignProgress`.
- [x] Sin cambios visibles: los tests actuales de campañas pasan sin tocarlos.

### 3. Móvil — base

- [x] Invocar las skills de la §2 de `apps/mobile/CLAUDE.md` antes de escribir componentes.
- [x] `src/lib/api.ts` (`campaignsApi`) y `src/campaigns/hooks.ts` (`campaignsHooks`,
      `useCanSeeCampaigns`).
- [x] Rutas: `campaigns.tsx` → `campaigns/index.tsx`, `campaigns/[id].tsx` y sus `Stack.Screen`.
- [x] `use-realtime.ts`: `campaign:progress` → `applyCampaignProgress`; invalidar `['campaigns']` al
      reconectar y en primer plano (D8).

### 4. Móvil — pantallas

- [x] `campaigns-screen.tsx`: filtro por estado, FlashList paginada, cuatro estados y el mensaje sin
      permiso (D4, D10).
- [x] `campaign-row.tsx`, `status-badge.tsx` («Esperando horario») y `progress-bar.tsx`.
- [x] `campaign-detail.tsx`: cabecera, acciones según `campaignActions`, `audience-summary.tsx`,
      progreso, `metrics-section.tsx` y `daily-activity.tsx` (D5).
- [x] `confirm-action.tsx`: `AlertDialog` de pausar, reanudar y cancelar con los textos de la web; el
      `409` se explica y refresca (D6).
- [x] `reschedule-sheet.tsx`: selector de `@expo/ui`, antelación mínima, aviso del `422` con «Usar
      <apertura>» (D7).
- [x] Revisar D9: sin presupuesto, costos, planes ni cupos en ninguna pantalla.

### 5. Docs

- [x] `apps/mobile/CLAUDE.md`: estado, sección «Campañas (MOB-16)» y Maestro.
- [x] `docs/plans/07-app-movil.md` §5.2: «Lo que decidió la spec» de MOB-16.

## Tests

### Backend
- [x] Sin cambios: `campaign.isolation`, `campaign.metrics.isolation` y `campaign.schedule.isolation`
      en verde.

### Paquetes
- [x] `core`: `campaignActions` por cada estado, `campaignProgress`, `formatRate` y `hasResults`.
- [x] `api-client`: rutas y método de cada llamada, `zona` en métricas, `FormData` de `reschedule`,
      claves iguales a las de la web, `applyCampaignProgress` y `scheduleWindowFromError`.

### Móvil (RNTL, siempre con `await`)
- [x] Lista: filas con estado y progreso, filtro por estado, paginación, vacío y error con reintento.
- [x] Detalle: métricas con tasas, audiencia y actividad diaria; sin métricas en un borrador.
- [x] Pausar, reanudar y cancelar: piden confirmación, llaman al API y cambian el estado; solo se
      ofrecen las que aplican; un `409` se explica.
- [x] Reprogramar: manda `programadaPara`; con un `422` aparece el aviso y «Usar…» rellena la hora;
      con menos de 2 min no se envía.
- [x] `campaign:progress` mueve la barra de la lista y del detalle.
- [x] Acceso: un `403` muestra el mensaje; «Más» muestra Campañas solo con `SETTINGS_ROLES`.
- [x] Ningún texto de dinero, presupuesto o cupo en lista y detalle.

### E2E
- [x] Maestro `campaign-control.yaml`: Más → Campañas → abrir una programada → reprogramar → cancelar
      con confirmación.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde.
- [x] `pnpm turbo run build test lint --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y tests del web.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (incluye anti-billing y tokens).
- [x] Checklist PR de `docs/multi-tenancy.md` §9 (sin backend nuevo: confirmar que el móvil no manda
      `tenantId` y que los tests de aislamiento existentes pasan).
- [ ] Revisión visual en light y dark (capturas en `.playwright-mcp/` o el scratchpad, borradas al
      terminar).
- [x] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

- Los 10 criterios de `spec.md` se cumplen y cada uno tiene un test o un paso de verificación.
- La web se comporta igual que antes.
- `spec.md` pasa a `**Estado:** implementado`.
