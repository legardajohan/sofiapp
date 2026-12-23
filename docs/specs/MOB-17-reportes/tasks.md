# MOB-17 — Tasks

> Checklist de ejecución de `plan.md`. Se ejecuta con `/sdd-implement MOB-17-reportes` en la rama
> `feat/MOB-17` (sale de `mobile`; el PR va hacia `mobile`).

## Implementación

### 1. Paquetes compartidos

- [x] `@sofiapp/shared/reports`: DTOs, params, `GRANULARITIES`, `TOP_OPTIONS` (D1); export
      `./reports` en `package.json`.
- [x] `@sofiapp/core/reports`: periodo, formatos, productividad (orden, filtro, totales, secciones,
      roles con cifras), series de tiempo activo, filas del ranking, promedios (D2).
- [x] `@sofiapp/api-client`: `createReportsApi` (con `tz` de la zona del dispositivo solo en actividad y
      horas pico), `reportsKeys`, `createReportsHooks` (D3).

### 2. Web (sin cambio visible)

- [x] `reportsApi` en `src/api/inbox-client.ts`; `src/api/reports.ts` delega con las mismas firmas.
- [x] `types/` reexporta de `@sofiapp/shared/reports` con los nombres actuales.
- [x] `lib/duracion-format.ts` y `lib/peak-hours-format.ts` reexportan de core. *Ajuste:* las páginas
      siguen pasando `tz: ZONA_DEL_VISOR` (los tests de `PeakHoursPage` lo comprueban); el `reportsApi`
      de la web no inyecta zona.
- [x] Hooks con `reportsKeys`; componentes con las funciones de core (`AdvisorTable`,
      `AdvisorBarsChart`, `AdvisorActivityChart`, `TopProductsChart`, KPI strips).
- [x] `use-period-params.ts` usa `rangeForPreset`/`civilDay`.
- [x] Los tests actuales de reportes pasan sin tocarlos.

### 3. Móvil

- [x] Invocar las skills de la §2 de `apps/mobile/CLAUDE.md` antes de escribir componentes.
- [x] `npx expo install react-native-gifted-charts`; simularlo en `jest.setup.js`.
- [x] `src/lib/api.ts` (`reportsApi`) y `src/reports/hooks.ts` (`reportsHooks`, `useCanSeeReports`,
      personas activas e inactivas).
- [x] Rutas: `reports.tsx` → `reports/{index,advisors,handoff-rate,top-products,peak-hours}.tsx` y sus
      `Stack.Screen`.
- [x] `period.store.ts` y `period-filter.tsx` (D5): presets de la web, personalizado con `DayField`,
      invertido señalado y no enviado.
- [x] `role-filter.tsx` (D7): grupos y personas, «Toda la empresa».
- [x] Comunes: `report-screen.tsx` (cuatro estados, pull to refresh, 403), `kpi-grid.tsx`,
      `chart-values.tsx` (D9), `chips.tsx` (en lugar de `segmented.tsx`), `hbars.tsx`, `chart-colors.ts`.
- [x] `reports-index.tsx`: los cuatro reportes con su descripción.
- [x] Productividad (D7): KPIs, barras (comparar/tasa, rol), tiempo activo (granularidad, rol y
      persona), tarjetas ordenables por secciones con «Sin asesor asignado» y total; tres filtros.
- [x] Escalamiento, Productos y Horas pico (D8).
- [x] Revisar §3: ningún texto de dinero, planes ni cupos.

### 4. Medición

- [x] Medir los cinco endpoints con 30 y 366 días y llenar la tabla de `plan.md` (peor caso sintético;
      confirmar con un tenant real queda pendiente).
- [x] Solo si alguno supera ~100 KB: `compression` en `apps/backend/src/app.ts` (y volver a medir).
      `advisor-activity` por día supera el umbral: compresión solo en `/api/reports`, con test.

### 5. Docs

- [x] `apps/mobile/CLAUDE.md`: estado, sección «Reportes (MOB-17)» y Maestro.
- [x] `docs/plans/07-app-movil.md` §5.2: «Lo que decidió la spec» de MOB-17.

## Tests

### Backend

- [x] Sin cambios de lógica (solo la compresión del montaje): `reports.isolation`, `reports.handoff.isolation`, `reports.top-products.isolation`,
      `reports.peak-hours.isolation` y `reports.activity.isolation` en verde.

### Paquetes

- [x] `core`: `rangeForPreset` (7d, 30d, mes, personalizado), rango invertido, duraciones, franjas y
      días, orden de filas, `rowInFilter` por rol, equipo y persona, totales, secciones, series con
      «Otros» y persona elegida, filas del ranking.
- [x] `api-client`: ruta y query de cada llamada, `tz` solo donde corresponde, claves.

### Móvil (RNTL)

- [x] Cada reporte: con datos, vacío (textos de la web) y error con «Reintentar».
- [x] Periodo: cambiar el preset cambia la query; el periodo se conserva al abrir otro reporte; un
      rango invertido no se envía.
- [x] Productividad: los tres filtros mandan o aplican lo suyo; el orden de las tarjetas cambia;
      «Sin asesor asignado» y total.
- [x] Productos: top 5/10/20 y los avisos; Horas pico muestra la zona.
- [x] Cada gráfico tiene sus valores en texto con etiqueta para el lector.
- [x] Acceso: un `403` muestra el mensaje; «Más» muestra Reportes según `REPORTS_ROLES`.

### E2E

- [x] Maestro `reports.yaml`: Más → Reportes → cada reporte → cambiar periodo → Productividad con un
      filtro de rol y un orden de tarjetas.

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `pnpm --filter @sofiapp/api test` en verde.
- [x] `pnpm turbo run build test lint --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y tests de la web.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (incluye anti-billing y tokens).
- [x] Checklist PR de `docs/multi-tenancy.md` §9 (sin backend nuevo: confirmar que el móvil no manda
      `tenantId`).
- [ ] Comparación manual de cifras contra la web en los cuatro reportes (mismo periodo, zona y filtros),
      anotada aquí. *Pendiente: requiere dev build y un tenant con datos.*
- [ ] Revisión visual en light y dark (capturas en `.playwright-mcp/` o el scratchpad, borradas al
      terminar). *Pendiente: requiere dev build en un emulador.*
- [x] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

- Los 11 criterios de `spec.md` se cumplen y cada uno tiene un test o un paso de verificación.
- La web se comporta igual que antes.
- `spec.md` pasa a `**Estado:** implementado`.
