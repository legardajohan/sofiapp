# MOB-16 — Campañas: seguir y controlar (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 15 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027. Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, regla 8), `apps/mobile/CLAUDE.md`
> (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción) y `apps/backend/CLAUDE.md`.

**Estado:** implementado

## Historia

Como administrador quiero ver el avance y las métricas de mis campañas y pausarlas, reanudarlas,
cancelarlas o reprogramarlas desde el celular, para reaccionar a tiempo sin abrir el computador.

## Objetivo

Hoy `/campaigns` en el móvil es provisional (`ComingSoon`, MOB-10), con su entrada en «Más» ya
filtrada por `SETTINGS_ROLES`. La web tiene el módulo completo: asistente para crear y programar,
lista, detalle con progreso, métricas (HU-MARK-04), audiencia (HU-MARK-07) y actividad diaria, y las
acciones de control. El worker emite `campaign:progress` al room del tenant en cada lote.

MOB-16 lleva al móvil **el seguimiento y el control**. **Crear, lanzar y enviar campañas sigue en la
web**: el asistente (segmento, plantilla, parámetros, imagen) no cabe en un teléfono y no es la tarea
que se resuelve en la calle.

| Pieza web | Endpoint | Roles |
|---|---|---|
| `CampaignsPage` (tabla) | `GET /api/campaigns?page&limit&estado` | `admin` + `ROLES_CONFIGURACION` |
| `CampaignDetailPage`, `CampaignProgress`, `CampaignAudienceSummary` | `GET /api/campaigns/:id` | ídem |
| `CampaignMetricsPanel`, `ActividadDiaria` | `GET /api/campaigns/:id/metrics?zona` | ídem |
| Pausar, Reanudar, Cancelar envío | `POST /api/campaigns/:id/pause`, `/resume`, `/cancel` | ídem |
| `RescheduleDialog` | `PATCH /api/campaigns/:id/schedule` | ídem |

**El backend no cambia.**

## Decisiones

- **D1 — Contratos a `@sofiapp/shared/campaigns` (subruta nueva).** Pasan de
  `apps/frontend/src/features/campaigns/types.ts` solo los de lectura y control:
  - estados de campaña y de destinatario, totales, la campaña y su detalle, y la audiencia guardada;
  - métricas, tasas, ventanas de atribución y la serie diaria;
  - el evento `campaign:progress`.
  - Los tipos nuevos van en inglés (regla 8); los **campos** legados (`estado`, `totales`,
    `programadaPara`, `retenidaHasta`…) se quedan. La web los reexporta con sus alias actuales.
  - Lo del asistente (segmento, audiencia por mensajes, programar, imagen, presupuesto del segmento)
    no se mueve: solo lo usa la web.
- **D2 — Lógica pura a `@sofiapp/core` (`campaigns`).**
  - Etiquetas de estado y de destinatario, formato de tasas y porcentajes, «tiene resultados»,
    «resultados vivos» y «anterior a la medición»: hoy viven en `lib/metricas.ts` y `lib/pacing.ts`.
  - **`campaignActions(estado)`**, que dice qué acciones aplican, la misma regla que la web:
    - pausar, si está `en_curso`;
    - reanudar, si está `pausada`;
    - cancelar, si está `en_curso`, `pausada` o `programada`;
    - reprogramar, si está `programada`.
  - El progreso de una campaña (procesados de destinatarios, porcentaje y pendientes) y la
    antelación mínima para programar (2 min).
- **D3 — `@sofiapp/api-client`.**
  - `createCampaignsApi(transport)` con `list`, `get`, `metrics` (con la zona del dispositivo),
    `pause`, `resume`, `cancel` y `reschedule`. `reschedule` sigue siendo multipart, como en la web.
  - `createCampaignsHooks` y `campaignsKeys`, con las claves que la web ya usa (`['campaigns']`,
    `['campaign', id]`).
  - `applyCampaignProgress`: qué refresca un `campaign:progress`, igual en las dos apps.
  - Lectura del `422` de horario.
  - La web migra lectura, métricas y acciones a esas funciones **sin cambios visibles**. El asistente
    sigue con su `api.ts`.
- **D4 — Lista** (`/campaigns`, desde «Más»):
  - una fila por campaña con nombre, estado y progreso, y la fecha programada o de inicio;
  - una campaña en curso retenida por el horario dice «Esperando horario»;
  - filtro por estado y paginación infinita;
  - sin «Nueva campaña» ni el resumen del período.
- **D5 — Detalle** (`/campaigns/[id]`), con cabecera nativa. Cabecera con nombre, estado y plantilla,
  y luego, en este orden:
  1. las acciones que apliquen (D2);
  2. **Audiencia:** de dónde sale (filtros o mensajes recientes y su rango), destinatarios y
     etiqueta al enviar;
  3. **Progreso:** desglose por estado del destinatario;
  4. **Métricas** (solo si tiene resultados): enviados, entregados, leídos, respondidos y fallidos,
     con sus tasas, y el aviso si arrancó antes de que se midieran lecturas y respuestas;
  5. **Actividad diaria:** cada día con enviados, respondidos y convertidos, como lista legible (sin
     gráfico; los valores van en texto).
- **D6 — Acciones con confirmación.**
  - Pausar, reanudar y cancelar piden confirmar en un `AlertDialog`, con el texto de la web. Cancelar
    es destructivo y avisa que lo enviado no se recupera.
  - Al confirmar, la app refresca lista y detalle. La web se entera por `campaign:progress` y por su
    propia consulta.
  - Si otro ya cambió el estado (`409`), se explica y se refresca. Todo error pasa por
    `mobileErrorMessage`.
- **D7 — Reprogramar.**
  - Una hoja con el selector de fecha y hora de `@expo/ui` (en diálogo, como MOB-12 y MOB-13), que
    parte de la hora programada.
  - No deja enviar con menos de 2 min de antelación.
  - **El horario de envío lo valida el servidor** (decidido con el usuario): si la hora cae fuera, el
    API responde `422` con la siguiente apertura y la hoja muestra «A esa hora no salen campañas:
    está fuera del horario de envío de tu empresa.» con el botón «Usar <apertura>», como
    `AvisoHorarioCampana` de la web. No se copia al móvil la política de ventanas (`politica.ts`).
  - En el móvil no se cambia la imagen.
- **D8 — Tiempo real.** `campaign:progress` mueve la barra y el estado de la lista y del detalle.
  Se refresca al reconectar el socket y al volver a primer plano. Las métricas de una campaña viva se
  vuelven a pedir cada 30 s, como en la web (lecturas y respuestas no emiten evento).
- **D9 — Cero dinero (`apps/mobile/CLAUDE.md` §3).** No se muestra el `presupuesto` de la campaña
  (nivel y calidad del número en Meta, límite diario), ni costos, planes o cupos. No hay texto de
  precios ni de pago; el control anti-billing pasa.
- **D10 — Visibilidad.**
  - La entrada de «Más» ya usa `SETTINGS_ROLES` (gemelo de la web); se cubre con un test.
  - Si alguien sin acceso llega a la ruta o el API responde `403`, la pantalla dice «Las campañas no
    están disponibles para tu rol».
  - El móvil nunca manda `tenantId`.

## Alcance

**Incluye**
- La subruta `@sofiapp/shared/campaigns`, `core/campaigns` y la API, los hooks y las claves de
  campañas en `api-client`, con la web migrada.
- Las pantallas de lista y detalle, la confirmación de acciones y la hoja de reprogramar.
- `campaign:progress` en el tiempo real del móvil.
- Tests RNTL y de paquetes, el flujo de Maestro y la documentación.

**Fuera**
- Crear, programar, lanzar o enviar campañas, elegir segmento, plantilla o imagen (siguen en la web).
- El resumen por período (`CampaignsOverview`), la comparación de campañas y la lista de
  destinatarios.
- Cambiar la imagen al reprogramar.
- Cambios en el backend.

## Criterios de aceptación

1. La lista muestra cada campaña con su estado y progreso, pagina y filtra por estado.
2. El detalle muestra métricas (enviados, entregados, leídos, respondidos y fallidos) con sus tasas,
   el resumen de audiencia y la actividad diaria.
3. Pausar, reanudar y cancelar piden confirmación. Solo se ofrecen las acciones que aplican al estado.
   Al confirmar, el estado cambia en la app y la web lo ve. Un `409` se explica y se refresca.
4. Una campaña programada se reprograma con el selector de fecha y hora. Fuera del horario de envío
   aparece el aviso con «Usar <apertura>», que rellena la hora. Con menos de 2 min de antelación no
   se envía.
5. El avance se actualiza solo con `campaign:progress`, al reconectar y al volver a primer plano.
6. La app no ofrece crear ni lanzar campañas y no muestra presupuesto, costos, planes ni cupos. El
   control anti-billing pasa.
7. Solo ven Campañas los roles que la web permite (`SETTINGS_ROLES`). Un `403` muestra el mensaje
   de acceso. Los datos son siempre del tenant del token.
8. Lista y detalle tienen los cuatro estados (carga, error, vacío y contenido) y quedan prolijos en
   light y dark.
9. La web se comporta igual: build, lint y tests en verde. `core` y `api-client` tienen sus tests.
10. **Aislamiento:** los tests de aislamiento de campañas del backend (`campaign.isolation`,
    `campaign.metrics.isolation`, `campaign.schedule.isolation`) y `pnpm --filter @sofiapp/api
    typecheck` en verde.

## Dependencias

- **MOB-10** (navegación: «Más» y la ruta `/campaigns`).
- **MOB-12 / MOB-13** (selector de fecha y hora de `@expo/ui` en diálogo, `Sheet`, `AlertDialog`).
