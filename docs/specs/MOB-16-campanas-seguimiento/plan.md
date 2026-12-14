# MOB-16 — Plan técnico

> El CÓMO de `spec.md`. Rama `feat/MOB-16` (sale de `mobile`; el PR va hacia `mobile`).

## Archivos a crear / tocar

### Paquetes compartidos

```
packages/shared/src/campaigns/campaigns.types.ts   NUEVO  estados, campaña, detalle, métricas, evento
packages/shared/src/campaigns/index.ts             NUEVO
packages/shared/package.json                       exports["./campaigns"]
packages/core/src/campaigns.ts                     NUEVO  etiquetas, tasas, acciones, progreso
packages/core/src/campaigns.test.ts                NUEVO
packages/core/src/index.ts                         export
packages/api-client/src/campaigns.api.ts           NUEVO  createCampaignsApi
packages/api-client/src/campaigns.keys.ts          NUEVO  campaignsKeys
packages/api-client/src/campaigns.hooks.ts         NUEVO  createCampaignsHooks, applyCampaignProgress
packages/api-client/src/campaigns.test.ts          NUEVO
packages/api-client/src/index.ts                   exports
```

### Backend

Sin cambios. Solo se corren `typecheck` y los tests de aislamiento de `features/campaign/`.

### Web (migración, sin cambiar comportamiento)

```
apps/frontend/src/api/inbox-client.ts                     + campaignsApi = createCampaignsApi(webTransport)
apps/frontend/src/features/campaigns/types.ts             reexporta de @sofiapp/shared/campaigns
apps/frontend/src/features/campaigns/api.ts               fetchCampaigns/Campaign/Metrics, pause/resume/
                                                          cancel y rescheduleCampaign delegan en campaignsApi
apps/frontend/src/features/campaigns/lib/metricas.ts      reexporta de core (formatearTasa, tieneResultados…)
apps/frontend/src/features/campaigns/lib/pacing.ts        ETIQUETA_ESTADO/DESTINATARIO y porcentaje desde core
apps/frontend/src/features/campaigns/lib/programacion.ts  ANTELACION_MINIMA_MS desde core
apps/frontend/src/features/campaigns/hooks/useCampaigns.ts  claves de campaignsKeys; useCampaignRealtime
                                                          usa applyCampaignProgress
```

### Móvil

```
apps/mobile/app/(app)/campaigns.tsx                 BORRAR (pasa a campaigns/index.tsx)
apps/mobile/app/(app)/campaigns/index.tsx           NUEVO  → CampaignsScreen
apps/mobile/app/(app)/campaigns/[id].tsx            NUEVO  → CampaignDetail
apps/mobile/app/(app)/_layout.tsx                   Stack.Screen campaigns/index («Campañas»),
                                                    campaigns/[id] («Campaña»)
apps/mobile/src/lib/api.ts                          + campaignsApi
apps/mobile/src/realtime/use-realtime.ts            campaign:progress → applyCampaignProgress; invalidar al
                                                    reconectar y en primer plano
apps/mobile/src/campaigns/hooks.ts                  campaignsHooks + useCanSeeCampaigns
apps/mobile/src/campaigns/campaigns-screen.tsx      filtro por estado + FlashList + cuatro estados
apps/mobile/src/campaigns/campaign-row.tsx
apps/mobile/src/campaigns/status-badge.tsx          color por estado (tokens), «Esperando horario»
apps/mobile/src/campaigns/progress-bar.tsx          barra accesible (accessibilityValue) + tabular-nums
apps/mobile/src/campaigns/campaign-detail.tsx       cabecera, acciones y secciones (Section/Field de MOB-12)
apps/mobile/src/campaigns/audience-summary.tsx
apps/mobile/src/campaigns/metrics-section.tsx
apps/mobile/src/campaigns/daily-activity.tsx
apps/mobile/src/campaigns/confirm-action.tsx        AlertDialog de pausar/reanudar/cancelar
apps/mobile/src/campaigns/reschedule-sheet.tsx      Sheet + DateTimePicker + aviso de horario
apps/mobile/src/campaigns/__fakes__/campaign-fixtures.ts
apps/mobile/src/campaigns/campaigns.test.tsx        RNTL
apps/mobile/.maestro/campaign-control.yaml          NUEVO
```

### Docs

```
apps/mobile/CLAUDE.md          estado MOB-16, sección «Campañas (MOB-16)», Maestro
docs/plans/07-app-movil.md     §5.2 «Lo que decidió la spec» de MOB-16
```

## Contratos

### `@sofiapp/shared/campaigns`

Se mueven tal cual de la web (los nombres de campos no cambian):

```ts
export const CAMPAIGN_STATES = ['borrador','programada','en_curso','pausada','completada','cancelada','fallida'] as const;
export type CampaignState = (typeof CAMPAIGN_STATES)[number];            // web: EstadoCampana
export const RECIPIENT_STATES = ['pendiente','enviado','entregado','fallido','omitido'] as const;
export type RecipientState = (typeof RECIPIENT_STATES)[number];          // web: EstadoDestinatario

export interface CampaignTotals { destinatarios; enviados; entregados; fallidos; omitidos }  // TotalesCampana
export interface CampaignAudienceDTO { tipo; rango; desde; hasta; zonaHoraria }              // AudienciaCampanaDTO
export interface CampaignDTO { id; nombre; estado; filtros; templateId; parametros; parametrosDinamicos;
  imagen; totales; presupuesto; programadaPara; iniciadaAt; finalizadaAt; retenidaHasta; motivo;
  audiencia?; etiqueta?; createdAt }
export interface CampaignDetailDTO extends CampaignDTO { plantilla; desglose: Record<RecipientState, number> }
export interface CampaignRates { entrega; apertura; respuesta; conversion }                  // TasasMetricas
export interface CampaignMetrics { destinatarios; enviados; entregados; leidos; respondidos;
  convertidos; fallidos; tasas }                                                             // MetricasCampana
export interface DailyPoint { dia; enviados; respondidos; convertidos }                      // PuntoSerie
export interface CampaignMetricsDTO extends CampaignMetrics { campaignId; ventanas; serie; calculadoAt }
export interface CampaignProgressEvent { campaignId; estado; totales; retenidaHasta }
export type CampaignPage = Paginated<CampaignDTO>;
```

`filtros`, `parametrosDinamicos`, `imagen` y `presupuesto` se tipan con lo mínimo que hoy declara la
web (se mueven también `SegmentoFiltros`, `ParametroDinamico`, `ImagenCampanaDTO`, `MessagingTier` y
`QualityRating`, porque son campos del DTO). El móvil no pinta `presupuesto` (D9).

### `@sofiapp/core` (`campaigns`)

```ts
CAMPAIGN_STATUS_LABEL: Record<CampaignState, string>        // = ETIQUETA_ESTADO
RECIPIENT_STATUS_LABEL: Record<RecipientState, string>      // = ETIQUETA_DESTINATARIO
formatRate(rate: number | null): string                     // = formatearTasa («—» sin base)
percentage(part: number, total: number): number             // = porcentaje
hasResults(state): boolean                                   // = tieneResultados
liveResults(campaign): boolean                               // = resultadosVivos
isBeforeMeasurement(campaign): boolean                       // = esAnteriorALaMedicion
SCHEDULE_MIN_LEAD_MS = 120_000                               // = ANTELACION_MINIMA_MS
campaignActions(state): { pause; resume; cancel; reschedule: boolean }
campaignProgress(totales): { processed; percent; pending }
```

### `@sofiapp/api-client`

```ts
interface CampaignsApi {
  list(params: { page: number; limit?: number; estado?: CampaignState }): Promise<CampaignPage>;
  get(id: string): Promise<CampaignDetailDTO>;
  metrics(id: string): Promise<CampaignMetricsDTO>;            // ?zona=<timeZone()>
  pause(id: string): Promise<CampaignDTO>;                       // POST /campaigns/:id/pause
  resume(id: string): Promise<CampaignDTO>;
  cancel(id: string): Promise<CampaignDTO>;
  reschedule(id: string, changes: { programadaPara?: string; imagen?: Blob; quitarImagen?: boolean })
    : Promise<CampaignDTO>;                                      // PATCH multipart /campaigns/:id/schedule
}
createCampaignsApi(transport, { timeZone?: () => string })

campaignsKeys = {
  root: ['campaigns'],
  list: (filters) => ['campaigns', filters],                     // web: [...CAMPAIGNS_KEY, filtros]
  pages: (estado) => ['campaigns', 'pages', estado ?? 'all'],    // móvil (infinita)
  detail: (id) => ['campaign', id],
  metrics: (id) => ['campaigns', id, 'metrics'],
}

createCampaignsHooks(api) → { useList, useListPages, useDetail, useMetrics(id, live),
  usePause, useResume, useCancel, useReschedule }
applyCampaignProgress(qc, event)   // escribe estado/totales/retenidaHasta en el detalle y en las
                                   // páginas en caché, e invalida ['campaigns']
scheduleWindowFromError(error): string | null | undefined        // 422 + siguienteApertura
```

Las mutaciones escriben la campaña devuelta en `detail(id)` e invalidan `root`. Un `409` (otra
transición ya ocurrió) invalida igual.

### Backend (sin cambios, se consume)

| Endpoint | Middlewares | Respuestas que el móvil trata |
|---|---|---|
| `GET /api/campaigns` | `authenticateJWT, requireTenant, requireCurrentSubscription, authorize(['admin']), authorizeRolEmpresa(ROLES_CONFIGURACION), validate` | `403` |
| `GET /api/campaigns/:id` y `/:id/metrics` | ídem | `404` de otro tenant, `403` |
| `POST /api/campaigns/:id/pause\|resume\|cancel` | ídem | `409` transición inválida |
| `PATCH /api/campaigns/:id/schedule` | ídem + `subirImagenCampana` | `400` antelación, `409` si ya no está programada, `422 { siguienteApertura }` fuera de horario |

### Móvil

- `useCanSeeCampaigns()` = `hasCompanyRole(user, SETTINGS_ROLES)` (gemelo de la entrada de «Más»).
- `metrics` se pide solo si `hasResults(estado)`; `refetchInterval` de 30 s si `liveResults`.
- La hoja de reprogramar parte de `programadaPara`. Si `programadaPara - ahora < SCHEDULE_MIN_LEAD_MS`
  deshabilita «Reprogramar». Con `scheduleWindowFromError` muestra el aviso y «Usar …» (formato con
  `formatOpeningTime` de core, en la zona del tenant si viene, si no la del teléfono).

## Notas

- **Multipart en el móvil.** El transporte Bearer ya acepta `FormData` (MOB-07). Para que la web y el
  móvil compartan una sola `reschedule`, el cuerpo sigue siendo `FormData` con `programadaPara`.
- **Rutas.** `campaigns.tsx` y `campaigns/[id].tsx` no pueden convivir como hermanos con la misma
  pila: el provisional pasa a `campaigns/index.tsx`; el `href` de «Más» (`/campaigns`) no cambia.
- **Tiempo real.** `campaign:progress` viaja al room del tenant; el socket del móvil ya está en él.
  `applyCampaignProgress` no confía en el orden de los eventos: escribe y además invalida.
- **D9.** `presupuesto` viene en el DTO (es de Meta, no de facturación) y no se pinta. La palabra
  «cupo» no aparece en la UI del móvil.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test` (aislamiento de campañas).
- `pnpm turbo run build test lint --filter @sofiapp/shared --filter @sofiapp/core --filter @sofiapp/api-client`.
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y `pnpm --filter @sofiapp/web test`.
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`.
- Dispositivo: pausar una campaña en curso y verla en pausa en la web sin recargar; reprogramar a una
  hora fuera del horario y usar la apertura sugerida; cancelar una programada.
