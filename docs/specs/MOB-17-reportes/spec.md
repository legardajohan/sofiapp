# MOB-17 — Reportes: productividad, escalamiento, productos y horas pico (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 16 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027. Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, regla 8), `apps/mobile/CLAUDE.md`
> (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción) y `apps/backend/CLAUDE.md`.

**Estado:** implementado

## Historia

Como coordinador quiero consultar los reportes del equipo desde el celular, para seguir la
productividad y la demanda en cualquier momento.

## Objetivo

Hoy `/reports` en el móvil es provisional (`ComingSoon`, MOB-10), con su entrada en «Más» ya filtrada
por `REPORTS_ROLES`. La web tiene cuatro páginas con Recharts en `apps/frontend/src/features/reports/`:

| Página web | Endpoint | Zona |
|---|---|---|
| `AdvisorReportPage` (KPIs, barras, tiempo activo, tabla) | `GET /api/reports/by-advisor?desde&hasta&grupo` y `GET /api/reports/advisor-activity?desde&hasta&tz&granularidad&grupo` | `tz` solo en la actividad |
| `HandoffRatePage` (KPIs, dona, motivos) | `GET /api/reports/handoff-rate?desde&hasta` | — |
| `TopProductsPage` (KPIs, ranking) | `GET /api/reports/top-products?desde&hasta&top` | — |
| `PeakHoursPage` (KPIs, por hora, por día) | `GET /api/reports/peak-hours?desde&hasta&tz` | `tz` |

Todos con `authorize(['admin'])` + `authorizeRolEmpresa(ROLES_REPORTES)` y
`requireCurrentSubscription`. **El backend no cambia** (salvo, si la medición de D10 lo pide, la
compresión de respuestas).

MOB-17 lleva los cuatro reportes al celular con `react-native-gifted-charts`, extrayendo antes los
tipos, la lógica y la API a los paquetes compartidos, con la web migrada sin cambio visible.

## Decisiones

- **D1 — Contratos a `@sofiapp/shared/reports` (subruta nueva).** Pasan de
  `apps/frontend/src/features/reports/types/` los tipos de respuesta (reporte por asesor y su fila,
  actividad, escalamiento y sus motivos, productos y su fila, horas pico y su volumen) y los parámetros
  de cada consulta, más `GRANULARITIES` (`dia`, `semana`, `mes`) y `TOP_OPTIONS` (5, 10, 20). Los
  campos legados en español se quedan (regla 8). La web reexporta con sus nombres actuales. Los
  `I*Response` del backend no se tocan.
- **D2 — Lógica pura a `@sofiapp/core` (`reports`).** Lo que hoy calculan los componentes y hooks de
  la web:
  - **periodo:** presets, etiquetas y `rangeForPreset(preset, today)` (de `use-period-params.ts`), y
    si un rango personalizado está invertido;
  - **formatos:** duraciones (`duracion-format.ts`), horas, franjas y días (`peak-hours-format.ts`) y
    el rango legible;
  - **productividad:** orden de filas, pertenencia al filtro «rol + persona» (con
    `@sofiapp/shared/groups`, la misma regla que el backend), totales de las filas visibles, secciones
    por rol y roles con cifras para la gráfica;
  - **tiempo activo:** las series (cinco colores y «Otros»; el color sigue a la persona);
  - **productos:** las filas del ranking con «Resto de productos» y «Otros temas»;
  - **escalamiento y horas pico:** transferencias repetidas, promedio diario y la parte de la hora pico.
- **D3 — `@sofiapp/api-client`.** `createReportsApi(transport, { timeZone })` con una función por
  endpoint; `tz` sale de la zona del dispositivo y va solo en actividad y horas pico. `reportsKeys`
  conserva las claves de la web. `createReportsHooks` mantiene el dato anterior al cambiar de periodo,
  60 s de `staleTime` y no reintenta un 403. La web delega `src/api/reports.ts` en `reportsApi`.
- **D4 — Navegación.** `/reports` pasa a ser un índice con los cuatro reportes. Cada uno abre su
  pantalla apilada con los slugs de la web: `/reports/advisors`, `/reports/handoff-rate`,
  `/reports/top-products` y `/reports/peak-hours`.
- **D5 — Periodo compartido, como la web.** 7 días, 30 días (por defecto), «Este mes» y personalizado,
  con los mismos cálculos que la web. El periodo vive en un store y lo comparten los cuatro reportes
  al pasar de uno a otro. «Personalizado» usa dos campos de día con el selector nativo de `@expo/ui`
  (el de MOB-12 y MOB-13); un rango invertido se señala y no se envía. Cada reporte muestra el rango
  que devolvió el backend.
- **D6 — Zona del teléfono, como la web.** La web manda la zona del navegador; el móvil manda la del
  teléfono. Horas pico dice «Horas en tu zona: <zona>» con la que usó el backend.
- **D7 — Productividad.**
  - KPIs del periodo.
  - Barras por persona: «Comparar» (atendidas y ventas) y «Tasa de cierre», con el selector de rol de
    la web (nunca asesores contra administradores por defecto).
  - Tiempo activo: barras apiladas por día, semana o mes.
  - Detalle en **tarjetas** (una por persona) en secciones por rol, con orden elegible (campo y
    sentido) y la tarjeta «Sin asesor asignado» y el total, como la tabla de la web.
  - **Tres filtros «rol + persona» independientes, como la web:** indicadores y barras (va al backend
    como `grupo`), tiempo activo (el rol va al backend; la persona se resalta en la gráfica) y detalle
    (filtro local sobre el reporte de toda la empresa). Cada uno abre una hoja con los grupos y
    personas de `groupOptions`/`membersOf`, con activos e inactivos.
- **D8 — Escalamiento, productos y horas pico.**
  - **Escalamiento:** KPIs, la proporción (dona: resueltas por Sofi y transferidas) y los motivos en
    barras horizontales con `HANDOFF_REASON_LABEL`.
  - **Productos:** KPIs, top 5, 10 o 20, ranking en barras horizontales con «Resto» y «Otros temas» en
    tinta neutra, el aviso de productos retirados y, sin catálogo, el aviso en texto (sin enlace: la
    base de conocimiento se configura en la web).
  - **Horas pico:** KPIs y barras por hora (24) y por día.
- **D9 — Gráficos accesibles y con tokens.** Cada gráfico se oculta al lector de pantalla y va
  acompañado de sus **valores en texto** (una fila por dato, con cifras tabulares y una etiqueta
  completa para el lector). Los colores salen de `useThemeColors()` (`chart1`…`chart5`,
  `mutedForeground`, `border`); light y dark.
- **D10 — Estados, frescura, acceso y tamaño.**
  - Cada reporte tiene los cuatro estados (cargando, error con «Reintentar», vacío con los textos de la
    web y contenido) y se actualiza deslizando hacia abajo.
  - Solo `REPORTS_ROLES` (hoy, los tres roles de empresa). Sin rol, o ante un `403`: «Los reportes no
    están disponibles para tu rol». Los errores pasan por `mobileErrorMessage`.
  - Se mide el tamaño de cada respuesta con 30 y con 366 días. El backend hoy no comprime: si alguna
    supera ~100 KB, se agrega compresión en `app.ts` en esta spec; si no, solo se documenta.

## Alcance

**Incluye**

- Subruta `@sofiapp/shared/reports`, módulo `reports` de `@sofiapp/core` y API, claves y hooks en
  `@sofiapp/api-client`, con tests.
- Migración de la web, sin cambio visible.
- Índice y cuatro pantallas de reportes en el móvil, filtro de periodo compartido, filtros «rol +
  persona», gráficos con valores en texto.
- Medición de tamaños de respuesta.
- Tests RNTL, flujo Maestro y docs.

**Fuera**

- Exportar o compartir reportes, y el reporte global del superadmin.
- Cambios de definiciones o cálculos del backend.
- «Hoy» como periodo (la web no lo tiene; se decidió igualar los botones de la web).
- La zona del tenant (se usa la del teléfono, como la web usa la del navegador).

## Criterios de aceptación

1. **Productividad:** KPIs, barras por persona (comparar y tasa de cierre, por rol), tiempo activo por
   día, semana o mes, y detalle en tarjetas ordenables, con los tres filtros «rol + persona» de la web.
2. **Escalamiento:** KPIs, la proporción y los motivos.
3. **Productos:** ranking en barras horizontales con top 5, 10 o 20 y los avisos de la web (sin
   catálogo, sin consultas, sin clasificar, retirados).
4. **Horas pico:** KPIs y distribución por hora y por día, con la zona usada.
5. Los cuatro comparten el periodo (7 días, 30 días, este mes, personalizado) y la zona del teléfono.
   Para el mismo periodo, zona y filtros, las cifras coinciden con las de la web (comparación manual
   documentada en `tasks.md`).
6. Cada gráfico muestra sus valores en texto, legibles con lector de pantalla.
7. Solo ven Reportes los roles de `REPORTS_ROLES`; un `403` muestra el mensaje de acceso. Los datos son
   del tenant del token: el móvil nunca manda `tenantId`.
8. Cada reporte tiene los cuatro estados y queda prolijo en light y dark con colores de los tokens.
9. La web se ve y se comporta igual: build, lint y tests en verde. `core` y `api-client` con tests.
10. El tamaño de las respuestas queda medido y documentado (y comprimido si supera el umbral).
11. **Aislamiento multi-tenant:** los tests de aislamiento de reportes del backend
    (`reports*.isolation.test.ts`) y `pnpm --filter @sofiapp/api typecheck` en verde.

## Dependencias

- **MOB-10** (navegación por pestañas y «Más» por rol): hecho.
- Reutiliza de MOB-12 y MOB-13 el campo de día con el selector de `@expo/ui`, y de MOB-03 los grupos de
  usuarios (`groupOptions`, `membersOf`, `groupForBackend`).
