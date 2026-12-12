# MOB-11 — Conversación completa: Sofi activa o apagada, intención, semáforo y avisos (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 10 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027 (D6, D7 y la «Enmienda 2»). Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token,
> regla 8), `apps/mobile/CLAUDE.md` (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción) y
> `apps/backend/CLAUDE.md` (cadena de middlewares).

**Estado:** implementado

## Historia

Como asesor quiero activar o apagar a Sofi en una conversación y ver de un vistazo la intención del
contacto y su semáforo, para decidir cuándo atiendo yo y priorizar a quién respondo.

## Objetivo

Hoy el hilo del móvil (MOB-06 a MOB-08) tiene cabecera, mensajes, compositor (que solo se bloquea con
la ventana de 24 h) y la hoja de acciones. Faltan las piezas con las que el asesor de la web decide
cuándo atender él: el interruptor de Sofi, la franja de intención con el semáforo, los avisos de
traspaso y de horario de envío, y «Reintentar» en la media que no se pudo descargar.

En el backend **no hay rutas nuevas**. Todo existe y ya lo usa la web:

| Pieza web | Endpoint |
|---|---|
| `SofiToggle` | `PATCH /api/conversations/:id/ia { habilitada }` (reactivar cierra el handoff; emite `conversation:updated`) |
| `IntentStrip` | `GET /api/conversations/:id/overview` y `POST /api/conversations/:id/semaforo` |
| `HandoffBanner` | Campo `handoff` de `ConversationDTO` |
| `SendWindowBanner` | `GET /api/send-window/status` (todos los roles de empresa: `ROLES_CONFIGURACION`) |
| Reintentar media | `POST /api/media/:id/reintentar` |

El trabajo consiste en sacar esas llamadas, sus tipos y su lógica pura de la web a los paquetes
compartidos (§6 de `apps/mobile/CLAUDE.md`), migrar la web y construir la versión móvil.

## Decisiones

- **D1 — Contratos a `@sofiapp/shared`.** `ConversationOverviewDTO`, la clasificación de intención
  (`AiTrafficLightDTO`), el resumen (`SummaryDTO`), los permisos (`ConversationPermissionsDTO`) y
  `AiInterestLevel` pasan de `apps/frontend/src/features/inbox/types.ts` a `@sofiapp/shared/inbox`.
  El estado del horario de envío (`SendWindowStatusDTO`) va a una subruta nueva,
  `@sofiapp/shared/send-window`. Los tipos nuevos llevan nombre en inglés (regla 8) y los campos
  legados se dejan como están (`semaforoIA`, `resumen`, `permisos`, `siguienteApertura`…). La web
  los reexporta con sus nombres actuales: no se renombra nada en la web.
- **D2 — Lógica pura a `@sofiapp/core`.** La frase de reapertura («Podrás enviar mañana a las 8:00.»,
  hoy `cuandoAbre` + `textoReapertura` + los helpers de `zona-horaria.ts`) pasa a
  `formatReopening(opening, timeZone, now)`. Las etiquetas del motivo de traspaso (`MOTIVO_LABEL`)
  pasan a `HANDOFF_REASON_LABEL`. Así la web y el móvil muestran exactamente el mismo texto.
- **D3 — Llamadas y hooks en `@sofiapp/api-client`.** `conversationActionsApi` gana `setAiEnabled`,
  `getOverview`, `applyTrafficLight` y `retryMedia`. `createSendWindowApi` expone `getStatus`. Los hooks
  compartidos: `useOverview`, `useSetAiEnabled`, `useApplyTrafficLight`, `useRetryMedia` y
  `useSendWindowStatus` (refresco cada 60 s, con la misma clave que hoy usa la web). Se agrega también
  `reopeningFromError(error)`, que lee la siguiente apertura del 423.
- **D4 — Interruptor optimista.** El cambio se ve al instante en el overview y en la bandeja. Si el API
  falla, vuelve al estado anterior y muestra el motivo del servidor. Al reactivar se borra el
  `handoff` en la caché, igual que hace el backend.
- **D5 — Confirmación en los dos sentidos.** Cambiar a Sofi altera quién responde al contacto, así que
  un toque accidental en la cabecera no puede tener efecto directo. Apagar: «Sofi dejará de responder
  en esta conversación hasta que la reactives». Activar: «Sofi volverá a responder y el traspaso se
  cierra». El estado se ve siempre en la cabecera: el ícono de Sofi (de color primario si está activa),
  «Sofi» y un interruptor. La cabecera no tiene espacio para «Sofi activa/apagada» sin cortar el
  nombre del contacto, así que ese texto es el que anuncia el lector de pantalla. Rol accesible
  `switch` y área de toque de 44 pt. Sin háptico: `expo-haptics` exigiría un build nativo nuevo y el
  interruptor ya muestra el cambio.
- **D6 — La cabecera del hilo sale del overview.** Hoy sale de la lista cacheada, así que un hilo
  abierto desde un push o con la bandeja filtrada queda sin nombre ni acciones. El overview trae la
  conversación completa; la lista cacheada solo se usa mientras carga. Esto también deja lista la base
  para MOB-12 (ficha y resumen).
- **D7 — Franja de intención con las reglas de la web.** No se muestra si no hay clasificación o si la
  etiqueta se borró. Tiene una sola línea: chip de la etiqueta (con su color, que es dato y no token),
  el motivo y «Aplicar» si la sugerencia está pendiente; si no, la hora. La confianza no se muestra
  como porcentaje. Los 409 de «Aplicar» muestran el mensaje del servidor, porque son accionables.
- **D8 — Avisos sobre el compositor, en tono neutro.** Un traspaso o estar fuera de horario no son
  errores; el rojo queda para lo que sí lo es. Orden: traspaso, horario de envío, ventana de 24 h
  (la de MOB-07). Fuera de horario el compositor se bloquea y dice cuándo se reabre. Si la consulta
  de estado carga o falla, se asume abierto, como en la web: el 423 del backend decide igual. Un
  envío rechazado con 423 refresca el estado y muestra la frase de reapertura.
- **D9 — «Reintentar» en la media fallida.** Imagen, video, documento y audio. El hilo no se
  invalida: el backend deja la media en `pendiente` y avisa con `message:updated`, que ya se escribe
  en la caché (MOB-06 D5).
- **D10 — El filtro «Sofi activa» ya existe** (MOB-06). MOB-11 alinea la etiqueta con la web («Sofi
  activa», hoy «Con Sofi activa») y lo cubre con un test.
- **D11 — Web sin cambios visibles.** `features/inbox/api.ts` y `features/send-window/api.ts` delegan
  en `@sofiapp/api-client`, y las libs de `send-window` y `handoff` usan `@sofiapp/core`.

## Alcance

**Incluye**

- Extracción de tipos (D1), lógica pura (D2) y llamadas y hooks (D3), con la web migrada en el mismo
  cambio.
- Interruptor de Sofi en la cabecera del hilo, optimista y con confirmación (D4, D5).
- Cabecera del hilo desde el overview (D6).
- Franja de intención y semáforo con «Aplicar» (D7).
- Avisos de traspaso y de horario de envío, con el compositor bloqueado fuera de horario (D8).
- «Reintentar» en las burbujas de media fallida (D9).
- Etiqueta y test del filtro «Sofi activa» (D10).
- Tests de aislamiento de las rutas que todavía no tienen test a nivel de ruta: `PATCH /conversations/:id/ia`
  y `POST /media/:id/reintentar`.

**Fuera**

- Ficha de contacto, resumen y extracción con IA (MOB-12).
- Cambiar el comportamiento de la web más allá de la migración.
- Rutas o reglas nuevas en el backend.
- Push nuevos: siguen siendo los tres eventos de MOB-08.

## Criterios de aceptación

1. En la cabecera del hilo hay un control para activar o apagar a Sofi en esa conversación, con
   confirmación y el estado actual siempre visible.
2. El cambio se refleja en la web y en otros dispositivos en tiempo real (`conversation:updated`),
   sin recargar.
3. Si el API rechaza el cambio, el control vuelve a su estado anterior y muestra el motivo.
4. La bandeja tiene el filtro «Sofi activa» y lista solo las conversaciones con Sofi activa.
5. El hilo muestra la intención detectada y el semáforo del contacto. «Aplicar» lo recalcula y la
   franja pasa a mostrar la hora. Sin clasificación no hay franja.
6. Cuando Sofi transfiere la conversación, el hilo muestra el aviso de traspaso con el motivo (o el
   nombre de la condición) y la hora. Desaparece al reactivar a Sofi.
7. Fuera del horario de envío del tenant, el hilo avisa antes de escribir, bloquea el compositor y
   dice cuándo se reabre, con la misma frase que la web.
8. Una imagen, video o documento que no se pudo descargar ofrece «Reintentar». Mientras reintenta, la
   burbuja lo indica, y cuando la media llega se muestra sola.
9. La web pasa build, lint y tests tras la extracción, sin cambios visibles.
10. Ninguna pantalla nueva lleva a facturación ni menciona planes o pagos; el control anti-billing
    pasa.
11. Todo queda prolijo en light y dark, con tokens y componentes existentes (§2 de
    `apps/mobile/CLAUDE.md`).
12. **Aislamiento:** solo se opera sobre conversaciones del tenant del token. Con el token de otra
    empresa, `PATCH /conversations/:id/ia`, `GET …/overview`, `POST …/semaforo` y
    `POST /media/:id/reintentar` responden 404 (tests existentes en verde y nuevos para `ia` y
    `reintentar`). `tsc --noEmit` y los tests del backend en verde.

## Dependencias

- MOB-10 (fusionado en `mobile`, PR #75).
- HU-IA-03 (handoff), HU-IA-04 (overview), HU-IA-05 (semáforo por IA), HU-OMNI-06 (media y
  reintento), HU-CONF-01 (horario de envío), MOB-06 (bandeja, hilo y socket Bearer) y MOB-07
  (compositor y acciones).
