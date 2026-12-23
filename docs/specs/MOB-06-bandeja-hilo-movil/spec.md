# MOB-06 — Bandeja e hilo en lectura con tiempo real (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 6 de `docs/plans/07-app-movil.md`; aplica ADR 0027 (D2, D3, D7, D9, D10, D12,
> D13). Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, regla 7 y regla 8),
> `apps/mobile/CLAUDE.md` (§2 diseño, §5 datos, §6 extracción) y `apps/frontend/CLAUDE.md`.

**Estado:** implementado

## Historia

Como asesor quiero ver mis conversaciones y sus mensajes en el móvil actualizados en vivo para
atender a los clientes desde cualquier lugar.

## Objetivo

MOB-05 dejó la app con login, sesión y una pantalla de bandeja provisional
(`inbox-placeholder-screen.tsx`). Esta spec entrega la **bandeja y el hilo en modo lectura**, en vivo:

- Extraer a los paquetes compartidos lo que la web ya tiene de bandeja e hilo, y migrar la web a eso
  sin cambiar su comportamiento. Es lo que MOB-03 aplazó: los hooks de TanStack Query en
  `api-client`, la bandeja y el socket compartido.
- Pantallas de bandeja y de hilo con FlashList, filtros y burbujas por tipo de media.
- Socket.IO con token y renovación, `focusManager` ↔ `AppState` y `onlineManager` ↔ NetInfo.

Enviar mensajes y las acciones de la conversación llegan en MOB-07.

> **Ajuste respecto del texto original de la historia.** El criterio «la bandeja muestra solo lo que
> el rol puede ver (reglas del backend)» suponía una visibilidad por rol que el backend no tiene: todo
> usuario de empresa ve las conversaciones del tenant y recibe sus eventos, y la visibilidad por
> equipo se canceló en AUTH-06. Esta spec mantiene esas reglas (D1) y corrige `docs/api-contract.md`
> §7, que decía que cada usuario recibe «solo sus conversaciones». Decidido el 2026-12-10.

## Decisiones

| # | Decisión | Por qué |
|---|---|---|
| D1 | **Visibilidad = reglas actuales del backend.** El móvil muestra lo que `GET /api/conversations` devuelve al usuario, igual que la web. Vista inicial: «Mías» para el asesor y «Todas» para administrador y coordinador. | Es la regla vigente y la misma que la web. Restringir por rol afectaría también a la web y reabriría una decisión cancelada en AUTH-06. Decidido el 2026-12-10. |
| D2 | **Cursor `before=<messageId>`** en `GET /api/conversations/:id/messages`: opcional y retrocompatible. Devuelve los `limit` mensajes anteriores al ancla, ordenados por `(createdAt, _id)`. El ancla se busca dentro de la misma conversación y del mismo tenant; si no existe ahí → 404. La respuesta mantiene la forma `Paginated`. El cliente deduce `hasMore = data.length === limit`. | Con offset, los mensajes que llegan mientras se sube corren las páginas y dejan duplicados o huecos. El cursor hace estable el recorrido de 1.000 mensajes. Sin `before`, todo sigue igual (ADR 0027 D10). Decidido el 2026-12-10. |
| D3 | **Hooks de TanStack Query en `api-client`** con el patrón de fábrica `createInboxHooks(api)`. `react` y `@tanstack/react-query` son `peerDependencies`. Sin JSX ni React Native. | ADR 0027 D2: compartir lógica, no interfaz. Con la fábrica, cada app inyecta su propia API (cookie o Bearer) sin un contexto global. |
| D4 | **Claves de query compartidas (`inboxKeys`)** que conservan los prefijos `['conversations', …]` y `['thread', id]`. `useMessages` pasa a `useInfiniteQuery` con cursor; la web lee `pages` y sigue cargando solo la primera página. | Hay 18 archivos de la web que invalidan esas claves. Mantener los prefijos evita tocarlos y la web no cambia lo que se ve. |
| D5 | **Actualización de caché por eventos, compartida**: `applyInboxEvent(queryClient, event)`. Invalida en `message:new`, `conversation:updated`, `conversation:assigned` y `conversations:reassigned`. En `message:updated` reemplaza el mensaje por id dentro de las páginas. | Una sola regla de qué refresca cada evento para la web y el móvil. `message:updated` no vuelve a pedir el hilo: una ráfaga de fotos no dispara diez peticiones (HU-OMNI-06). |
| D6 | **Tipos y esquemas en `@sofiapp/shared/inbox`**: DTO de conversación, mensaje y media, filtros, eventos de tiempo real, `Paginated`, etiqueta, un usuario mínimo para el filtro, y los esquemas Zod de las queries de lista e hilo, que el backend compone. Los campos legados se quedan en español. | Guía de extracción de `apps/mobile/CLAUDE.md` §6. La regla 8 no renombra datos de paso. |
| D7 | **Socket móvil propio** (`socket.io-client`) que pasa el token en `auth` y lo vuelve a leer en cada reconexión. El backend agrega `err.data.code` al `connect_error` (`TOKEN_INVALID`, `SESSION_REVOKED`) sin cambiar el mensaje. Ante `TOKEN_INVALID`, el cliente renueva una vez con el transporte Bearer y reconecta; si no puede renovar, la sesión terminó. `SESSION_REVOKED` o una desconexión forzada por el servidor llevan a la pantalla de acceso no disponible (ADR 0027 D7). | El socket de la web solo usa cookie. Un socket vivo no revalida el token (fuera de alcance en MOB-02), así que el cliente debe renovarlo al reconectar. Distinguir por código y no por texto evita depender de mensajes en español. |
| D8 | **Primer plano y red.** Se suma `onlineManager` ↔ NetInfo al `focusManager` que ya existe. Al volver a primer plano o al reconectar el socket se refresca la bandeja y el hilo abierto. Sin red: aviso «Sin conexión», los datos en caché siguen visibles y todo se reanuda solo. | Los eventos perdidos con la app en segundo plano o sin red no se reenvían. La fuente de verdad es el servidor (§5.5). |
| D9 | **Media.** La URL firmada es relativa a `/api` y caduca a la hora (`MEDIA_URL_TTL_S`). El cliente arma la URL absoluta con `resolveMediaUrl`. Si una URL vencida falla al cargar, se refresca esa página del hilo, que vuelve firmada. Imagen con `expo-image` y visor a pantalla completa. Video: tarjeta que abre `expo-video` en un modal. Audio y nota de voz con `expo-audio`, una reproducción a la vez. Documento: tarjeta con nombre y tamaño que se abre con el sistema. Pendiente y fallida, con el texto del backend. | No hay un endpoint para volver a firmar, y una página del hilo ya devuelve URL nuevas. Un video solo se monta al abrirlo, para que la lista siga liviana. |
| D10 | **Rendimiento.** FlashList v2 en la lista y en el hilo. El hilo arranca abajo y carga hacia atrás al llegar arriba. Las burbujas van memorizadas y la media tiene un alto reservado. Abrir una conversación la marca como leída. | Es el criterio de 1.000 mensajes fluidos en gama media (§2.5). Un alto estable evita saltos al cargar las imágenes. |

## Alcance

### Incluye
- **Compartido:** `@sofiapp/shared/inbox`. En `@sofiapp/core`, el formato de tamaño de archivo y de
  duración. En `@sofiapp/api-client`: `createInboxApi`, `inboxKeys`, `createInboxHooks`,
  `applyInboxEvent`, `resolveMediaUrl` y `refreshAccessToken` en el transporte Bearer.
- **Backend:** el cursor `before` en el hilo (D2) y los códigos en `connect_error` (D7). Los dos son
  retrocompatibles.
- **Web:** la bandeja, el hilo (lectura), el tiempo real de la bandeja, el listado de etiquetas y el
  de usuarios pasan a la versión compartida. Sin cambio visible.
- **Móvil:**
  - Bandeja con los filtros vista, estado, etiqueta y asignado a, y scroll infinito.
  - Hilo con burbujas por tipo, visor de imagen, modal de video y reproductor de audio.
  - Socket con renovación, aviso sin conexión y estados vacío, de carga y de error.
  - Marcar como leída al abrir.
- **Semilla de desarrollo** de 1.000 mensajes en una conversación, para medir el rendimiento.
- **Documentación:** `docs/api-contract.md` §7 (visibilidad, códigos del socket, `before`),
  `apps/mobile/CLAUDE.md`, `apps/frontend/CLAUDE.md` y el criterio 1 de MOB-06 en
  `docs/plans/07-app-movil.md`.

### Fuera
- Enviar mensajes, archivos, voz o plantillas, y las acciones de la conversación: asignar, etiquetar,
  Sofi, semáforo (MOB-07).
- Push de extremo a extremo y abrir desde una notificación (MOB-08).
- Visibilidad por rol o por equipo (D1).
- Zoom con gestos en el visor de imágenes, descargar o compartir archivos.
- Un endpoint para volver a firmar media.
- Ficha del contacto, resumen de IA y la tira de intención del hilo.
- Cargar mensajes más antiguos en la web (sigue con la última página).

## Criterios de aceptación

1. **Bandeja.**
   - Muestra las conversaciones que el backend devuelve al usuario (D1), ordenadas por último mensaje
     y con scroll infinito de 20 por página.
   - Filtros: vista (Todas / Mías / Sin asignar / Sofi), estado comercial, etiqueta y asignado a. El
     filtro de asignado a incluye usuarios inactivos y «Sin asignar».
   - Cada fila muestra el nombre o el teléfono, la vista previa, la hora, los no leídos, el
     asignado, las etiquetas y la marca de Sofi o de transferencia.
2. **Hilo.**
   - Muestra texto, enlace, imagen, video, documento, audio y nota de voz, plantilla y campaña, con
     un respaldo para `sticker` y `otro`. Las URL son firmadas.
   - La media pendiente o fallida muestra su estado con el texto del backend.
   - Una URL vencida se recupera sola, sin que la persona haga nada.
3. **En vivo.**
   - Un `message:new` aparece en la bandeja y en el hilo abierto sin recargar.
   - `message:updated` actualiza la burbuja sin volver a pedir el hilo.
   - Las asignaciones y reasignaciones refrescan la bandeja.
4. **Primer plano y token.**
   - Al volver a primer plano se refresca la bandeja y el hilo abierto, y el socket reconecta con un
     token vigente.
   - Si el access token vence con la app abierta, el socket se renueva sin cerrar la sesión.
   - Una sesión revocada lleva a la pantalla de acceso no disponible.
5. **Sin red.** Se ve el aviso «Sin conexión» y siguen visibles los datos en caché. Al volver la red,
   todo se refresca solo.
6. **Rendimiento.**
   - El hilo pagina hacia atrás con el cursor, sin duplicados ni huecos aunque lleguen mensajes
     nuevos mientras se sube.
   - Recorrer 1.000 mensajes se mantiene fluido en un Android de gama media: sin zonas en blanco
     persistentes ni saltos de posición. Se comprueba con la semilla y el monitor de rendimiento.
7. **Web sin cambios.** La web usa los tipos, la API, los hooks y la actualización por eventos
   compartidos. Build, lint y tests en verde, incluidos `useInboxRealtime.test`,
   `ConversationList.test` y `MessageBubble.test`.
8. **Estados, tema y accesibilidad.**
   - Lista e hilo tienen estados vacío, de carga y de error con opción de reintentar.
   - Todo se ve bien en claro y en oscuro con los tokens.
   - Accesibilidad según `apps/mobile/CLAUDE.md` §2.4: etiquetas en los controles sin texto y áreas
     táctiles de 44×44.
   - El control anti-billing sigue en verde.
9. **Aislamiento multi-tenant.**
   - `before` con el id de un mensaje de otro tenant o de otra conversación devuelve 404 y no devuelve
     mensajes ajenos. Lo cubre un test de aislamiento.
   - `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) en verde.

## Dependencias

- **MOB-02:** handshake del socket con `auth.token` y salas `tenant:<id>` y `asesor:<id>`.
- **MOB-05:** sesión, transporte Bearer, `useSessionStore`, rutas protegidas, `focusManager` y la
  pantalla de acceso no disponible.
- **MOB-03:** paquetes compartidos y la guía de extracción (§6).
- **HU-OMNI-06 / HU-OMNI-07:** contrato de media (`urlArchivo` firmada, `message:updated`, notas de
  voz).
- **AUTH-06:** usuarios inactivos en los filtros.

## Preguntas abiertas

1. **FlashList v2 con Expo SDK 58.** Hay que confirmar al instalar que la versión compatible soporta
   `maintainVisibleContentPosition` con `startRenderingFromBottom` y `onStartReached`. Si no, el hilo
   usa la lista invertida y se anota en `tasks.md`.
2. **Hermes y `URL`.** MOB-04 dejó para MOB-06 cualquier problema de soporte de Hermes. Si
   `resolveMediaUrl` o el dominio de los enlaces necesitan `URL` y Hermes falla, se resuelve con
   concatenación simple.
