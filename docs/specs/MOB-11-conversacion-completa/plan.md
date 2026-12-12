# MOB-11 — Plan técnico

> El CÓMO de `spec.md`. Rama `feat/MOB-11`, creada desde `mobile` (con MOB-10 fusionado, PR #75);
> el PR va hacia `mobile`.

## Archivos a crear / tocar

### Paquetes compartidos

| Archivo | Cambio |
|---|---|
| `packages/shared/src/inbox/inbox.types.ts` + `index.ts` | `AiInterestLevel` (`'frio' \| 'tibio' \| 'caliente'`); `AiTrafficLightDTO` (`slug: TagTrafficLight`, `confianza`, `motivo`, `nivelInteres`, `objecion`, `at`, `aplicado`, `tag: TagDTO \| null`, `pendiente`); `SummaryDTO` (`texto`, `generadoAt`, `desactualizado`, …, copiado tal cual de la web); `ConversationPermissionsDTO` (`verResumen`, `generarResumen`, `verSensibles`); `ConversationOverviewDTO` (`conversation`, `resumen`, `semaforoIA`, `permisos`) |
| `packages/shared/src/send-window/send-window.types.ts` (nuevo) | `SendCategory` (las categorías de la web), `SendCategoryStatusDTO` (`permitido`, `siguienteApertura`, `siguienteCierre`, …), `SendWindowStatusDTO` (`activo`, `zonaHoraria`, `ahora`, `categorias`) |
| `packages/shared/src/send-window/index.ts` + `package.json` `exports["./send-window"]` | Subruta nueva (nunca la raíz) |
| `packages/core/src/send-window-format.ts` (nuevo) + test | `formatReopening(opening: string \| null, timeZone: string, now?)`: la frase completa («Podrás enviar hoy/mañana/el lunes, 9 de nov. a las 8:00.» o «No hay un horario de envío abierto en las próximas dos semanas.»). Lleva adentro `localDate` y `addDays` (hoy `zona-horaria.ts` de la web) |
| `packages/core/src/handoff.ts` (nuevo) | `HANDOFF_REASON_LABEL: Record<HandoffReason, string>` (los textos de `MOTIVO_LABEL`) |
| `packages/core/src/index.ts` | Exporta lo anterior |
| `packages/api-client/src/conversation-actions.api.ts` | `setAiEnabled(id, habilitada)` → `PATCH /conversations/:id/ia` → `ConversationDTO`; `getOverview(id)` → `GET …/overview`; `applyTrafficLight(id)` → `POST …/semaforo` sin cuerpo → `ConversationOverviewDTO`; `retryMedia(messageId)` → `POST /media/:id/reintentar` |
| `packages/api-client/src/conversation-actions.hooks.ts` | `useOverview(id)` (key `inboxKeys.overview(id)`); `useSetAiEnabled()` optimista (snapshot del overview y de cada página de `conversationsRoot` en `onMutate`, cambia `iaHabilitada` y borra `handoff` si activa, restaura en `onError`, invalida en `onSettled`); `useApplyTrafficLight()` (guarda el overview que responde e invalida la lista); `useRetryMedia()` (no invalida el hilo) |
| `packages/api-client/src/sending-hours.api.ts` (nuevo) + test | `createSendWindowApi(transport).getStatus()` → `GET /send-window/status`; `reopeningFromError(error)` → `string \| null \| undefined` para el 423 (`ApiError`) |
| `packages/api-client/src/sending-hours.keys.ts` / `.hooks.ts` (nuevos) | `sendWindowKeys.status = ['send-window','status']` (la `STATUS_KEY` de la web); `createSendWindowHooks(api).useSendWindowStatus()` (`refetchInterval` 60 s, `staleTime` 30 s) y `useSendWindowClosed(category)` → `{ closed, opening, timeZone }`, que asume abierto si carga o falla |
| `packages/api-client/src/inbox.keys.ts` | Corrige el comentario de `overview`: ya no es «solo web» |
| `packages/api-client/src/index.ts` | Exporta lo anterior |

### Backend (solo tests)

| Archivo | Cambio |
|---|---|
| `features/conversation/conversation.mobile-actions.isolation.test.ts` (nuevo) | A nivel de ruta: `PATCH /api/conversations/:id/ia` y `POST /api/media/:id/reintentar` con token de otro tenant → 404 sin cambios ni encolado; con el del dueño, 200 |

Las cadenas de middlewares no cambian: `authenticateJWT → requireTenant → requireCurrentSubscription
→ authorize(['admin']) → validate → asyncHandler`. `GET /send-window/status` agrega
`authorizeRolEmpresa(ROLES_CONFIGURACION)`, que hoy son todos los roles de empresa (también el asesor).

### Web (migración, sin cambiar comportamiento)

| Archivo | Cambio |
|---|---|
| `features/inbox/types.ts` | `ResumenDTO`, `SemaforoIADTO`, `PermisosConversacionDTO`, `ConversationOverviewDTO` y `NivelInteresIA` pasan a ser alias de los de `@sofiapp/shared/inbox` |
| `features/inbox/api.ts` | `fetchConversationOverview`, `aplicarSemaforo`, `reintentarMedia` y `setSofiEnabled` delegan en `conversationActionsApi` (ya no usan `apiClient` de axios) |
| `features/inbox/hooks/useConversationOverview.ts`, `useAplicarSemaforo.ts`, `useThread.ts` (`useSetSofi`, `useReintentarMedia`) | Siguen igual por fuera (mismas claves, mismos toasts). Solo cambia la llamada de abajo |
| `features/send-window/types.ts` | `SendWindowStatus`, `EstadoCategoria` y `CategoriaEnvio` pasan a ser alias de `@sofiapp/shared/send-window` |
| `features/send-window/api.ts` | `fetchSendWindowStatus` delega en `createSendWindowApi` |
| `features/send-window/lib/ventana-cerrada.ts`, `formato.ts`, `zona-horaria.ts` | `textoReapertura` y `cuandoAbre` delegan en `formatReopening`; la rama `ApiError` de `aperturaDeVentanaCerrada` usa `reopeningFromError` (la de axios sigue para los llamadores que no migraron) |
| `features/send-window/hooks/useSendWindowStatus.ts` | `STATUS_KEY` = `sendWindowKeys.status` |
| `features/handoff/types.ts` | `MOTIVO_LABEL` = `HANDOFF_REASON_LABEL` |
| `api/inbox-client.ts` | Agrega `sendWindowApi` sobre el transporte cookie+CSRF, junto a los otros clientes |

### Móvil

| Archivo | Cambio |
|---|---|
| `src/lib/api.ts` | `sendWindowApi = createSendWindowApi(transport)` |
| `src/inbox/hooks.ts` | `sendWindowHooks = createSendWindowHooks(sendWindowApi)` |
| `src/components/ui/switch.tsx` (nuevo) | `Switch` de react-native-reusables (CLI), con los tokens del proyecto |
| `src/inbox/tag-chip.tsx` (nuevo) | `TagChip` sale de `conversation-row.tsx` (que lo importa) para usarlo también en la franja |
| `src/inbox/thread/sofi-toggle.tsx` (nuevo) | Chip en la cabecera: ícono de Sofi (`Sparkles`) + «Sofi activa/apagada» + `Switch`. Al tocarlo abre un `AlertDialog` con el texto de D5; solo confirma llama a `useSetAiEnabled`. Deshabilitado mientras hay una petición en curso. Si falla, muestra el motivo con el feedback existente (`use-action-feedback.ts`) |
| `src/inbox/thread/intent-strip.tsx` (nuevo) | Franja bajo la cabecera (D7). Sin `semaforoIA` o sin `tag` → `null`. «Aplicar» llama a `useApplyTrafficLight` y nombra la etiqueta en `accessibilityLabel`. La hora con `formatRelativeTime` o una hora corta. La confianza va en el `accessibilityHint` |
| `src/inbox/thread/handoff-notice.tsx` (nuevo) | «Sofi te pasó esta conversación · {condición o `HANDOFF_REASON_LABEL`} · {hora}» y «No responde hasta que reactives a Sofi». Tokens neutros (`bg-muted`, `text-muted-foreground`), `accessibilityLiveRegion="polite"` |
| `src/inbox/thread/send-window-notice.tsx` (nuevo) | «Fuera del horario de envío de tu empresa. {formatReopening(…)}». Ícono de reloj y tono neutro |
| `src/inbox/thread-screen.tsx` | `const overview = actionsHooks.useOverview(id)`; `conversation = overview.data?.conversation ?? findCachedConversation(…)` (D6); `SofiToggle` en la cabecera (a la izquierda del menú «…»); `IntentStrip` bajo la cabecera; `HandoffNotice` y `SendWindowNotice` sobre el `Composer`; le pasa el motivo de bloqueo |
| `src/inbox/composer/composer.tsx` | `windowOpen` pasa a `blocked: null \| 'window24h' \| 'sendWindow'`. Con `sendWindow` muestra el compositor deshabilitado con «Fuera del horario de envío» (sin el botón de plantilla, que también se rechaza con 423 en la categoría que corresponda) |
| `src/inbox/composer/send-runner.ts` | Si un envío recibe 423: invalida `sendWindowKeys.status` y el error que se muestra es `formatReopening(reopeningFromError(err), …)` |
| `src/inbox/media-context.tsx` | `ThreadMedia` gana `retry(messageId)` y `retryingId: string \| null` |
| `src/inbox/bubbles/media-state.tsx` | `MediaFailed` recibe `onRetry?` y `retrying`; botón «Reintentar» (`Button` variante `outline`, tamaño `sm`, 44 pt de área) |
| `src/inbox/message-bubble.tsx` | Pasa `onRetry={() => media.retry(message.id)}` a `MediaFailed` |
| `src/inbox/inbox-filters.store.ts` | `VIEW_LABEL.sofi = 'Sofi activa'` |
| `.maestro/sofi-and-notices.yaml` (nuevo) | Abrir un hilo, apagar y reactivar a Sofi confirmando, ver la franja |

### Docs

| Archivo | Cambio |
|---|---|
| `docs/plans/07-app-movil.md` | Alcance de MOB-11: «Lo que decidió la spec» (D4–D8) |
| `docs/api-contract.md` | Sin rutas nuevas. Nota en `GET /send-window/status`: lo consume también la app móvil |

## Contratos

```ts
// @sofiapp/shared/inbox
export type AiInterestLevel = 'frio' | 'tibio' | 'caliente';
export interface AiTrafficLightDTO {
  slug: TagTrafficLight;
  confianza: number;            // [0, 1]; never rendered as a percentage
  motivo: string;
  nivelInteres: AiInterestLevel;
  objecion: string | null;
  at: string;
  aplicado: TagTrafficLight | null;
  tag: TagDTO | null;           // null = the admin deleted the tag
  pendiente: boolean;
}
export interface ConversationOverviewDTO {
  conversation: ConversationDTO;
  resumen: SummaryDTO | null;
  semaforoIA: AiTrafficLightDTO | null;
  permisos: ConversationPermissionsDTO;
}

// @sofiapp/api-client
interface ConversationActionsApi {
  // …existing
  setAiEnabled(conversationId: string, habilitada: boolean): Promise<ConversationDTO>;
  getOverview(conversationId: string): Promise<ConversationOverviewDTO>;
  applyTrafficLight(conversationId: string): Promise<ConversationOverviewDTO>;
  retryMedia(messageId: string): Promise<void>;
}
interface SendWindowApi { getStatus(): Promise<SendWindowStatusDTO> }
function reopeningFromError(error: unknown): string | null | undefined; // undefined = not a 423

// @sofiapp/core
function formatReopening(opening: string | null, timeZone: string, now?: Date): string;
const HANDOFF_REASON_LABEL: Readonly<Record<HandoffReason, string>>;
```

Endpoints que se consumen, todos existentes y con el `tenantId` del token:

| Método y ruta | Cadena | Respuesta |
|---|---|---|
| `PATCH /api/conversations/:id/ia` | `authenticateJWT → requireTenant → requireCurrentSubscription → authorize(['admin']) → validate(iaSchema)` | `200 ConversationDTO` · `404` de otra empresa |
| `GET /api/conversations/:id/overview` | ídem, `validate(overviewSchema)` | `200 ConversationOverviewDTO` · `404` |
| `POST /api/conversations/:id/semaforo` | ídem, `validate(aplicarSemaforoSchema)` | `200 ConversationOverviewDTO` · `409` sin sugerencia o etiqueta borrada · `404` |
| `POST /api/media/:id/reintentar` | ídem, `validate(retryMediaSchema)` | `200`/`202` · `409` sin `metaMediaId` · `404` |
| `GET /api/send-window/status` | ídem + `authorizeRolEmpresa(ROLES_CONFIGURACION)` | `200 SendWindowStatusDTO` |

Tiempo real: no hay eventos nuevos. `conversation:updated` → `applyInboxEvent` invalida la lista, el
hilo y el overview; `message:updated` reemplaza la burbuja en la caché.

## Notas

- **Interruptor optimista (D4).** `onMutate` cancela las consultas del overview y de la lista, guarda
  los snapshots y escribe el valor nuevo; `onError` los restaura; `onSettled` invalida las dos claves.
  El `conversation:updated` que llega después solo vuelve a confirmar lo mismo.
- **Confirmación (D5).** El `Switch` no cambia al tocarlo: refleja el estado de la caché, que solo
  cambia después de confirmar. Así no hay un instante en el que el control muestre un valor no
  confirmado.
- **Por qué asumir abierto (D8).** Bloquear el compositor por una consulta lenta o fallida sería peor
  que dejar que el servidor responda 423, que además el móvil ya traduce a la misma frase.
- **Diseño.** Antes de escribir componentes se aplican las skills en el orden de
  `apps/mobile/CLAUDE.md` §2.6 (sistema existente → `expo:expo-overview` y las que derive → criterio
  visual de `impeccable:impeccable` y `frontend-design:frontend-design`; `expo:expo-animation` en lugar
  de `emil-design-eng`). En la web se invocan las tres skills de la regla 7, aunque el cambio no sea
  visual.
- **Sin dependencias nativas nuevas.** `Switch` de reusables usa primitivas ya instaladas; no hace falta
  recompilar el dev build.

## Verificación

```bash
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test            # aislamiento de conversation y media
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test
pnpm turbo run typecheck lint test --filter @sofiapp/mobile   # incluye anti-billing y tokens
pnpm turbo run test --filter @sofiapp/api-client --filter @sofiapp/core
```

Manual en el dev build, en light y dark:

1. Apagar a Sofi en el móvil (confirmar) → la web cambia sin recargar; al reactivar desaparece el aviso
   de traspaso.
2. Con el API caído (modo avión a mitad de la petición) → el interruptor vuelve y muestra el motivo.
3. Una conversación con sugerencia pendiente → «Aplicar» → la franja muestra la hora y el chip de la
   bandeja cambia.
4. Configurar una franja cerrada para «asesor» → el hilo avisa, el compositor se bloquea y dice cuándo
   reabre.
5. Una media fallida → «Reintentar» → la burbuja pasa a pendiente y luego aparece la imagen.
6. Filtro «Sofi activa» en la bandeja.
