# CLAUDE.md — apps/mobile (SofiApp móvil)

> Reglas de la app móvil. Léelo **completo** antes de tocar `apps/mobile` o de extraer código a
> `packages/core` / `packages/api-client`. Manda el `CLAUDE.md` raíz (multi-tenancy, regla 8 de
> idioma). Decisión de arquitectura: `docs/adr/0027-estrategia-movil.md`. Ruta de specs:
> `docs/plans/07-app-movil.md`. Reglas de tiendas: `docs/plans/02-movil.md`.
>
> Estado: base creada en **MOB-04** (Expo SDK 58, expo-router, NativeWind). **MOB-05**: login,
> restauración de sesión, rutas protegidas, acceso no disponible, versión mínima, aviso de IA y
> ajustes con borrado de cuenta. **MOB-06**: bandeja con filtros e hilo en lectura (FlashList, burbujas
> por tipo de media), Socket.IO con renovación del token y aviso sin conexión. **MOB-07**: compositor
> (texto, adjuntos, notas de voz, plantillas), cola de envíos sin red, acciones de la conversación y
> reporte de respuestas de la IA. **MOB-08**: push de extremo a extremo (permiso con contexto, canales,
> intención pendiente, franja en primer plano, badge), `mobileErrorMessage` y Sentry sin datos
> personales. **MOB-10**: pestañas y «Más» por rol, campana de notificaciones, latido de actividad y
> «Cambiar mi contraseña». **MOB-11**: Sofi activa o apagada en el hilo, franja de intención y
> semáforo, avisos de traspaso y de horario de envío, y «Reintentar» en la media fallida. **MOB-12**:
ficha del contacto (datos, dato sensible en tres estados, lead, historial), edición a pantalla
completa, extracción y resumen con IA, y notas que pueden ser pendientes con fecha, hora y aviso.
**MOB-13**: Organizador (pendientes por estado, filtros, historial, cerrar, posponer, reabrir y
switch), recordatorio en la app y push `pendiente.due`. **MOB-16**: Campañas (lista con estado y
progreso, detalle con audiencia, métricas y actividad diaria; pausar, reanudar, cancelar y
reprogramar). **MOB-14**: Leads (lista con búsqueda y filtros, detalle, crear desde una conversación,
etapa, semáforo y eliminar con motivo) y Embudo (una etapa por pantalla y «Mover a…»). **MOB-15**:
Etapas (crear, editar, archivar, ordenar con «Subir» y «Bajar», eliminar eligiendo a dónde van sus leads)
y Etiquetas (crear, editar y eliminar), con los colores de la web. **MOB-17**: Reportes (productividad, escalamiento, productos y horas pico) con el periodo
de la web, la zona del teléfono y los valores de cada gráfico en texto. **MOB-18**: Usuarios (lista
por rol con cupo, acciones por fila según el backend, rol, contraseña, desactivar, reactivar, eliminar
con resolución de conversaciones y equipo, formulario a pantalla completa y solicitudes de borrado).
**MOB-19**: Asistente IA › Reportes (Pendientes y Revisados, abrir conversación y marcar como revisado).
**MOB-20**: pulido de UX (franja de intención expandible, plantillas en tarjetas, filtros de la Bandeja
en chips, números de reportes en columnas y ejes legibles). **MOB-21**: vinculación permanente con
Expo y build de iOS Simulator para Appetize (§9). **MOB-22**: preparación para App Store (perfil de
producción, cifrado, manifiesto de privacidad, dependencias del SDK 58; §9 y `docs/store/ios.md`).

## 1. Qué es y para quién

App nativa (React Native + Expo) para atender la bandeja de WhatsApp desde el celular. La usan
**todos los roles de empresa** (administrador, coordinador y asesor; ADR 0027 D9). El superadmin no
entra. La administración del tenant, la facturación, el editor de flujos y crear campañas quedan solo
en la web.

## 2. Diseño (equivalente móvil de la regla 7)

1. **Componentes:** usar [`react-native-reusables`](https://reactnativereusables.com/) (equivalente de
   shadcn/ui para RN) **siempre que exista un componente aplicable**, en vez de reinventar el control
   a mano. Aplica también a retoques de pantallas existentes.
2. **Tokens:** estilos con NativeWind sobre los **tokens semánticos** de
   `apps/frontend/src/index.css` (mismos nombres: `background`, `foreground`, `primary`, `muted`,
   `warning`, …). Prohibido hardcodear colores. `global.css` y `src/theme/tokens.generated.ts` se
   **generan** con `pnpm --filter @sofiapp/mobile tokens` (`scripts/sync-mobile-tokens.mjs`); no se
   editan a mano. Si cambia un token de la web, se regenera en el mismo cambio: el `lint` del móvil
   falla si quedan desactualizados. Lo que no acepta `className` (barra de estado, navegación,
   íconos) toma los colores de `useThemeColors()`.
3. **Light y dark:** todo componente nuevo o tocado debe quedar prolijo en ambos temas. Por defecto
   la app sigue el tema del teléfono; desde MOB-10, Ajustes › Apariencia permite fijar claro u oscuro
   (`src/theme/theme-preference.ts`, guardado por instalación con `expo-secure-store`, aplicado con
   `colorScheme.set` de NativeWind). Los colores se leen siempre con `useAppColorScheme` o
   `useThemeColors`, nunca con `useColorScheme` de React Native, que solo ve el del sistema.
4. **Accesibilidad:** tamaño de fuente dinámico, `accessibilityLabel` en controles sin texto, áreas
   táctiles de al menos 44×44.
5. **Rendimiento:** FlashList para listas largas (bandeja, hilo), `expo-image` para imágenes,
   Reanimated + Gesture Handler para gestos y animaciones.
6. **Criterio de diseño y skills.** Antes de crear o modificar una pantalla o un componente se
   invocan las skills de abajo, y se aplican **en este orden de prioridad**. Si dos chocan, gana la de
   arriba:
   1. El `CLAUDE.md` raíz y este archivo (cero billing, accesibilidad, light y dark).
   2. **El sistema existente:** tokens generados (`global.css`, `tokens.generated.ts`),
      `src/components/` (`Screen`, `Sheet`, `StateMessage`, `OfflineBanner`…),
      react-native-reusables y lucide.
   3. **Skills de Expo** (plugin `expo@claude-plugins-official`), entrando por `expo:expo-overview`:
      - `expo:expo-router` para navegación, pestañas, modales y headers.
      - `expo:expo-animation` para movimiento, gestos, transiciones y hápticos.
      - `expo:expo-native-ui` para el comportamiento de cada plataforma, **sin** sus reglas de estilo
        (ver la tabla de abajo).
      - `expo:expo-design-system` en modo adopción: extiende el sistema existente, nunca crea otro.
        Su auditoría y su lista de errores típicos («The Web Modal», «Everything's a Card»…) sirven
        para revisar.
      - `expo:expo-ui` solo para controles que react-native-reusables no tiene.
   4. **Criterio visual:** `impeccable:impeccable` y `frontend-design:frontend-design`, adaptados a
      nativo. En el móvil, `expo-animation` reemplaza a `emil-design-eng`, que está escrito para CSS.

   **Decisiones fijas frente a las skills de Expo.** Lo que estas skills recomiendan por defecto y
   aquí **no** se hace, salvo que una spec lo decida de forma explícita:

   | Tema | Las skills de Expo dicen | Aquí |
   |---|---|---|
   | Estilos | Estilos en línea; «Tailwind no se soporta» | NativeWind con los tokens semánticos (§2.2) |
   | Colores | API `Color` de expo-router (colores del sistema, dinámicos en Android) | Tokens de marca generados desde la web: la app se ve como la web y Android no cambia la marca según el fondo de pantalla |
   | Íconos | SF Symbols en iOS, Material en Android | `lucide-react-native` con colores de `useThemeColors()`. Se revisa solo si una spec adopta pestañas nativas (exigen íconos del sistema) |
   | Panel inferior | `@expo/ui` `BottomSheet` o `formSheet` | `Sheet` (`src/components/sheet.tsx`). Un sheet nativo se decide en la spec que lo necesite, nunca migrando de paso |
   | Switch, Picker, Menu, fecha | `@expo/ui` antes que todo | react-native-reusables primero; si no tiene el control, `@expo/ui` antes que cualquier librería de la comunidad |
   | Área segura | `contentInsetAdjustmentBehavior="automatic"` | `Screen` en lo existente; en pantallas nuevas con scroll se puede usar lo nativo si no duplica márgenes |
   | Expo Go primero | Probar siempre en Expo Go | Dev build: push, Sentry y secure-store lo exigen |
   | Estructura de carpetas | `expo-project-structure` | No aplica (la skill es solo para apps nuevas) |

   Lo que sí se toma de las skills de Expo: `boxShadow` en vez de sombras heredadas,
   `borderCurve: 'continuous'` en esquinas redondeadas, `selectable` en datos que se copian,
   `tabular-nums` en contadores, hápticos en iOS, `keyboardShouldPersistTaps="handled"`, la acción
   principal nunca bajo el teclado y los cuatro estados de cada pantalla con datos (cargando, error,
   vacío, contenido). Antes de dar una pantalla por terminada, se recorre su tarea principal, con un
   fallo y su recuperación.

   En el prompt de cada historia basta: «Aplica §2 de `apps/mobile/CLAUDE.md`».
7. **Marca.** El logo sale de los SVG de la web (`apps/frontend/src/assets/`), nunca de una copia
   a mano:
   - `src/brand/lockup-art.generated.ts` (trazos y degradados del lockup `sofiapp-lockup.svg`) se
     **genera** con `pnpm --filter @sofiapp/mobile brand` (`scripts/sync-mobile-brand.mjs`); el
     `lint` falla si queda desactualizado. `BrandLockup` (`src/brand/brand-lockup.tsx`) lo dibuja
     con las mismas capas del login web: en light los colores del SVG con su sombra morada; en dark
     el arcoíris animado de `rainbow-fill.css` con su halo difuso, sobre una base que siempre se pinta (ícono con su degradado y texto en blanco, MOB-20) para que el logo no desaparezca si el dispositivo no dibuja el arcoíris recortado; el barrido de luz en ambos temas.
     Con «reducir movimiento» nada se anima. Esos colores son del logo, no tokens de UI.
   - Ícono, ícono adaptativo de Android y splash (`assets/images/`) son `sofiapp-v1.svg` rasterizado
     a 1024×1024 (ícono opaco sobre blanco; los otros dos con transparencia). Si cambia el logo, se
     vuelven a exportar y hace falta un build nativo nuevo para verlos. El fondo del splash es el
     token `background` de cada tema, en hex en `app.config.ts`.

## 3. Cero billing

La app **no vende ni invita a pagar**. Las reglas son M1–M3 y §5 de `docs/plans/02-movil.md`; no se
repiten aquí. En la práctica: ningún import de módulos de billing de `@sofiapp/shared`, ninguna
llamada a `/api/billing/*`, ningún texto de precio, plan, renovación o «web» para pagar. El control de
CI de MOB-04 falla si aparece. Los avisos de pago viven en la web (banner de HU-BILL-09).

## 4. Acceso no disponible (ADR 0027 D7)

Ante empresa no habilitada (402 `SUBSCRIPTION_REQUIRED`, constante `SUBSCRIPTION_REQUIRED_CODE` de
`@sofiapp/shared/auth`, o `subscriptionRequired: true` en `/auth/me`; ADR 0025), usuario desactivado
o sesión revocada (`401` con `code: 'SESSION_REVOKED'`, `SESSION_REVOKED_CODE`, MOB-05), se muestra
**siempre** la misma pantalla:

> «Tu acceso no está disponible. Contacta al administrador de tu empresa.»

Con un único botón, «Cerrar sesión». Sin enlaces, sin precios, sin mencionar la web. **Nunca** se
muestra el `message` del 402: habla del plan. Sin plan, plan vencido y empresa suspendida se ven
igual en el móvil. Una sesión solo **vencida** (refresh sin código) no es esto: vuelve al login.

**Rutas (MOB-05).** `app/_layout.tsx` decide qué pantallas son alcanzables con `Stack.Protected`
según `status` de `useSessionStore` (`src/session/session.store.ts`): `booting`/`offline` →
`starting`, `update-required`, `access-unavailable`, `signed-out` → `(auth)`, `needs-ai-consent` y
`signed-in` → `(app)`. Ninguna pantalla navega por su cuenta para cambiar de estado: llama a las
acciones de `src/session/session-actions.ts` (`bootstrap`, `signIn`, `signOut`,
`acceptAiDisclosure`) y el layout redirige. Si cambias el texto del aviso de IA, sube
`AI_DISCLOSURE_VERSION` en `@sofiapp/shared/account`.

## 5. Datos y API

1. **Un solo cliente HTTP:** todo pasa por `@sofiapp/api-client` con `BearerTransport`. Prohibido
   `fetch` o `axios` sueltos en pantallas o componentes.
2. **Tokens:** access token solo en memoria; refresh token en `expo-secure-store`. Nunca en
   AsyncStorage ni en logs.
3. **Estado:** TanStack Query para datos del servidor (con `focusManager` ↔ `AppState` y
   `onlineManager` ↔ NetInfo); Zustand solo para estado de cliente (sesión, UI).
4. **Multi-tenant:** el móvil nunca envía `tenantId`; sale del token en el backend (regla 2).
5. **Fuente de verdad:** al volver a primer plano o abrir desde un push, se vuelve a pedir la
   información al servidor.

## 6. Guía de extracción a `api-client` y `core`

1. Se extrae **cuando el móvil lo necesita**, por feature (no en bloque).
2. La web se migra en el **mismo** cambio a la versión extraída, sin cambiar su comportamiento
   (build, lint y tests de la web en verde).
3. `core` y `api-client` no dependen del DOM ni de React Native.
4. Nada de billing en `core` ni en `api-client`.
5. Tipos y esquemas de peticiones/respuestas van a `@sofiapp/shared`; los DTOs se derivan de Zod.

Hoy ya están extraídos auth, sesión, roles, formato, moneda, agenda y grupos de usuarios (MOB-03), y
la lectura de la bandeja (MOB-06):

- `@sofiapp/shared/inbox`: DTOs, filtros, eventos de tiempo real (`INBOX_EVENT_NAMES`) y los esquemas
  de la query de lista y de hilo.
- `@sofiapp/core`: `formatFileSize`, `formatDuration`, `fileFormatLabel`, `hasFile`, `linkDomain` y
  `COMMERCIAL_STATUS_LABEL`.
- MOB-10: `@sofiapp/shared/notifications` (DTO, tipos, evento `notification:new` y query de la
  lista); `@sofiapp/core` suma `formatRelativeTime`, `validatePasswordChange` y las constantes del
  latido; `@sofiapp/api-client` suma `createNotificationsApi`, `createNotificationsHooks`,
  `notificationsKeys`, `invalidateNotifications`, `createActivityApi` y `authApi.mobileChangePassword`.
- `@sofiapp/api-client`: `createInboxApi` (lista, hilo con `before`, marcar leída, etiquetas,
  usuarios), `createInboxHooks` (TanStack Query; `react` y `@tanstack/react-query` son
  `peerDependencies`), `inboxKeys`, `applyInboxEvent` (qué refresca cada evento, igual en las dos
  apps), `resolveMediaUrl` y `refreshAccessToken()` del transporte Bearer.

**Tiempo real (MOB-06).** `src/realtime/socket.ts` abre el socket con `auth` como función (lee el
token en memoria en cada reconexión). Ante `TOKEN_INVALID` renueva una vez y reconecta; ante
`SESSION_REVOKED` o una desconexión del servidor, pantalla de acceso no disponible. `useRealtime`
vive en `app/(app)/_layout.tsx` y solo con la sesión `signed-in`. Al reconectar o volver a primer
plano se invalidan la bandeja y el hilo abierto.

**Envío y acciones (MOB-07).**

- **Lo compartido:**
  - `@sofiapp/shared/inbox` suma los esquemas de los cuerpos (respuesta, etiquetas, asignación,
    plantilla, reporte e `Idempotency-Key`), los DTOs de plantilla, etapa, lead y reporte, y
    `ACCEPTED_MIMES`/`MEDIA_LIMITS`. Es la fuente única de tipos y límites de archivo: la usan también
    el backend y la web.
  - `@sofiapp/core` suma `classifyFile` y `validateFile`.
  - `@sofiapp/api-client` suma `createConversationActionsApi`, `createConversationActionsHooks` y
    `onMessageSent`. El transporte acepta `headers`, `FormData` y `upload` (`createXhrUpload`, para
    el progreso de subida).
- **Cola de envíos.** Cada envío entra a la cola en memoria (`src/inbox/composer/send-queue.store.ts`
  y `send-runner.ts`) con un `Idempotency-Key` creado una sola vez:
  - Sin red queda «en cola» y sale cuando vuelve la conexión: `startSendQueue` en `app/(app)/_layout.tsx`,
    sobre `onlineManager`.
  - Un fallo de red lo devuelve a la cola con la **misma** clave. Un `409` (el primer intento sigue en
    curso) se reintenta a los 3 s.
  - Cualquier otro rechazo queda «No se pudo enviar», con «Reintentar» y «Descartar».
  - Al confirmarse, el mensaje del servidor entra a la caché del hilo y la burbuja pendiente desaparece.
  - La cola no sobrevive al cierre de la app: el hilo avisa mientras haya envíos pendientes.
- **Compositor** (`src/inbox/composer/`):
  - Botón principal: micrófono con el campo vacío, enviar con texto.
  - Adjuntos con `expo-image-picker` (cámara, fotos y videos) y `expo-document-picker`, validados con
    `validateFile` antes de subir.
  - Notas de voz AAC `.m4a` con `expo-audio`; cortan solas en el límite del tenant.
  - Con `ventana24hAbierta === false` solo se ofrecen plantillas aprobadas, con un campo por cada
    `{{n}}`.
  - Los permisos se piden al tocar, con textos en `app.config.ts` que explican el uso.
- **Acciones** (`src/inbox/actions/`), desde el botón de la cabecera del hilo:
  - Asignar o traspasar, con `groupByRole` y el principal primero.
  - Etiquetas.
  - Etapa del catálogo activo, o «Crear lead» si la conversación no tiene uno.
- **Reporte de la IA.** Una pulsación larga sobre una respuesta de Sofi la reporta como ofensiva o
  incorrecta (`POST /api/messages/:id/report`). La empresa la revisa en la web.
- **Panel inferior.** `Sheet` (`src/components/sheet.tsx`) es el `Modal` nativo con los tokens del
  proyecto, porque react-native-reusables no trae uno.

**Navegación (MOB-10).** `app/(app)/(tabs)/` son las pestañas de JavaScript de expo-router
(Bandeja, Leads, Organizador, Más) con lucide y tokens; todo lo demás (hilo, notificaciones, Ajustes,
módulos de «Más») se apila encima desde la pila de `app/(app)/_layout.tsx`, así que `/` y
`/conversations/[id]` (push y deep links) no cambiaron.

- «Más» sale de `src/navigation/mobile-nav-config.ts`, gemelo de `nav-config.ts` de la web: cada
  entrada declara sus `rolesEmpresa` con las constantes de `@sofiapp/core`. Una pantalla nueva de la
  ola se agrega ahí, nunca decidiendo su propia visibilidad. Nunca hay entrada de facturación.
- Los módulos que aún no tienen historia muestran `ComingSoon` («Muy pronto en la app»). Cada
  historia reemplaza su pantalla; MOB-09 verifica que no quede ninguna.
- La raíz de cada pestaña usa `TabScreen` (área segura superior y el título); las pantallas apiladas
  usan la cabecera nativa con el título en `app/(app)/_layout.tsx`.
- **Campana:** `NotificationBell` en la cabecera de la Bandeja y `NotificationsScreen` (FlashList,
  cuatro estados, «Marcar todas»). Tocar marca leída y va a `notificationTarget`: la conversación, o
  Usuarios para una solicitud de borrado solo si `canManageUsers`. `conversation:assigned` y
  `notification:new` llaman a `invalidateNotifications` en `useRealtime`.
- **Latido:** `useActivityHeartbeat` (`src/activity/`) con la cadencia de la web
  (`ACTIVITY_HEARTBEAT_MS`, `ACTIVITY_IDLE_MS` de `@sofiapp/core`): en primer plano, con sesión y un
  toque reciente (`onTouchStart` de la vista raíz de `(app)`; los toques dentro de un `Modal` no
  cuentan).
- **Contraseña:** `changeOwnPassword` (`src/session/change-password.ts`) llama a
  `POST /auth/mobile/password`, que cierra las demás sesiones y devuelve tokens nuevos para este
  teléfono. Mientras rota, `rotatingSession` pausa el socket y hace que `handleAccessEvent` ignore el
  401 de una petición que salió con el token viejo; después vuelve a registrar el push.

**Conversación completa (MOB-11).**

- **Lo compartido:** `@sofiapp/shared/inbox` suma `ConversationOverviewDTO`, `AiTrafficLightDTO`,
  `SummaryDTO` y `ConversationPermissionsDTO`; la subruta `@sofiapp/shared/send-window` trae
  `SendWindowStatusDTO` y `SEND_WINDOW_CLOSED_STATUS`. `@sofiapp/core` suma `formatReopening`,
  `formatOpeningTime` y `HANDOFF_REASON_LABEL`. `@sofiapp/api-client` suma a `conversationActionsApi`
  `setAiEnabled`, `getOverview`, `applyTrafficLight` y `retryMedia`, sus hooks (`useOverview`,
  `useSetAiEnabled` optimista, `useApplyTrafficLight`, `useRetryMedia`) y `createSendWindowApi`,
  `createSendWindowHooks` y `reopeningFromError`.
- **Cabecera del hilo:** sale de `useOverview` (con la fila cacheada de la bandeja mientras carga).
  `SofiToggle` (`src/inbox/thread/`) abre un `AlertDialog` antes de cambiar; el `Switch`
  (`src/components/ui/switch.tsx`, de reusables) solo refleja la caché.
- **Sobre el compositor:** `HandoffNotice` y `SendWindowNotice`, en tono neutro. Fuera de horario el
  `Composer` recibe `blocked="sendWindow"`; un envío que recibe 423 refresca el estado y dice cuándo se
  reabre. Si el estado no se puede leer, el compositor queda abierto.
- **Media fallida:** `MediaFailed` ofrece «Reintentar» por `ThreadMediaContext.retry`; la burbuja se
  repinta con `message:updated`.

**Ficha de contacto (MOB-12).**

- **Lo compartido:** la subruta `@sofiapp/shared/contacts` trae `ContactCardDTO`, `ContactHistoryDTO`,
  `ExtractedDataDTO`, `NoteDTO`, los catálogos (`ContactOptionDTO`, `ContactFieldDTO`) y los bodies.
  `@sofiapp/core` suma `contact-form` (`validateContactForm`, `contactFormFromCard`,
  `buildContactPatch`) y `contact-extraction` (`confirmationNotice` y las etiquetas). En
  `@sofiapp/api-client`, `createContactsApi` (las llamadas de IA con 60 s de timeout) y
  `createContactsHooks`; guardar la ficha actualiza la caché del historial y refresca bandeja y overview.
- **Rutas:** `app/(app)/contacts/[id]/index.tsx` (ficha) y `.../edit.tsx` (edición), con cabecera
  nativa. Se entra tocando el nombre en la cabecera del hilo.
- **Pantallas** en `src/contacts/`: `contact-screen.tsx` (orden de la web: identidad, «Editar datos»,
  datos, lead, notas, extracción, resumen, historial), `sensitive-value.tsx` (en claro, oculto con
  candado y motivo, «Sin registrar»; pinta lo que manda el backend, nunca desenmascara),
  `edit/contact-edit-screen.tsx` (se siembra una sola vez; `usePreventRemove` pide confirmación al
  salir con cambios; vuelve atrás solo cuando el API confirma) y `notes/` (`PendingSchedule` con el
  `DateTimePicker` de `@expo/ui` en diálogo, montado solo mientras está abierto).
- **Permisos:** sin `puedeVerSensibles` el resumen queda con candado, la tarjeta de notas no existe (ni
  se piden) y correo y documento no se editan. Un 403 de notas también oculta la tarjeta.
- **Tests:** en Jest, `@expo/ui/community/datetime-picker` está simulado en `jest.setup.js` como una
  vista; se elige una fecha con `fireEvent(picker, 'valueChange', {}, date)`.

**Organizador (MOB-13).**

- **Lo compartido:** la subruta `@sofiapp/shared/organizer` (estados, motivos, `OrganizerItemDTO`,
  eventos, activos, conteos, filtros y bodies). En `@sofiapp/core`, `organizer` (etiquetas,
  `pendingClientName`, `manageableFromOrganizer`, `localInstant`, `tomorrow`, `reminderMoment`,
  `remindersCountLabel`). En `@sofiapp/api-client`, `createOrganizerApi` (posponer manda la zona del
  teléfono), `createOrganizerHooks` y `organizerKeys`. Un `409` (`isAlreadyHandled`) no es un fallo:
  otro ya lo gestionó, se refresca y se avisa.
- **Rutas:** la pestaña `app/(app)/(tabs)/organizer.tsx` y el detalle `app/(app)/organizer/[id].tsx`,
  con cabecera nativa (también lo abre el push).
- **Pantallas** en `src/organizer/`: `organizer-screen.tsx` (switch, segmentos por estado con su
  conteo, filtros en hoja, lista con FlashList y la vista «Historial»), `pending-detail.tsx` (con la
  línea de tiempo de `history-timeline.tsx`), `close-sheet.tsx` y `postpone-sheet.tsx`. Las dos hojas
  se montan **una vez** en `app/(app)/_layout.tsx` (`ManagePendingSheets`) y se abren con
  `useManagePending`; la lista, el detalle y el recordatorio las comparten.
- **Recordatorio en la app:** `ReminderDock`, también en el layout `(app)`, sobre
  `GET /organizador/activos` (cada 60 s en primer plano; `pendiente:vencido` y `pendiente:updated` del
  socket solo invalidan). Muestra el primero con «Cerrar» y «Posponer», cuenta el resto y se minimiza,
  pero no se descarta. La pestaña lleva el número como badge.
- **Permisos:** `useCanUseOrganizer` (el mismo gate que las notas, `canSeeSensitiveData`). Sin él, la
  pestaña lo explica y no se piden pendientes ni recordatorios. Con el switch apagado no hay
  recordatorio ni push; la lista sigue visible.

**Campañas (MOB-16).** Seguir y controlar; crear y lanzar siguen en la web.

- **Lo compartido:** la subruta `@sofiapp/shared/campaigns` (estados, `CampaignDTO`,
  `CampaignDetailDTO`, métricas y `CampaignProgressEvent`). En `@sofiapp/core`, `campaigns`
  (`CAMPAIGN_STATUS_LABEL`, `formatRate`, `hasResults`, `liveResults`, `campaignActions`,
  `campaignProgress`, `describeAudience`, `SCHEDULE_MIN_LEAD_MS`). En `@sofiapp/api-client`,
  `createCampaignsApi` (las métricas cortan los días con la zona del teléfono), `createCampaignsHooks`,
  `campaignsKeys`, `applyCampaignProgress` y `scheduleOpeningFromError`.
- **Rutas:** `app/(app)/campaigns/index.tsx` (lista) y `.../[id].tsx` (detalle), con cabecera nativa,
  desde «Más» (`SETTINGS_ROLES`). Sin rol, o ante un 403, «Las campañas no están disponibles para tu rol».
- **Pantallas** en `src/campaigns/`: `campaigns-screen.tsx` (chips de estado, FlashList, cuatro
  estados), `campaign-detail.tsx` (acciones según `campaignActions`, audiencia, progreso, métricas con
  tasas y actividad diaria como lista), `confirm-action.tsx` (`AlertDialog`; cancelar es destructivo;
  un 409 se explica) y `reschedule-sheet.tsx` (fecha y hora con los campos del Organizador, 2 min de
  antelación; el 422 de horario muestra el aviso y «Usar <apertura>»).
- **Tiempo real:** `campaign:progress` llama a `applyCampaignProgress` en `useRealtime`; al reconectar
  o volver a primer plano se invalidan lista y detalle. Las métricas se sondean cada 30 s mientras la
  campaña sigue viva.
- **Sin dinero:** nunca se muestra `presupuesto` (tier, calidad o límite diario de Meta), costos ni cupos.

**Leads y Embudo (MOB-14).** La pestaña Leads con «Lista | Embudo»; el Embudo también desde «Más».

- **Lo compartido:** la subruta `@sofiapp/shared/leads` (DTOs de lead, fila, tablero y semáforo,
  `LeadsFilters`, `DELETE_REASONS`, `LEAD_STAGE_CHANGED` y `leadListQuerySchema`, que también compone
  el backend). En `@sofiapp/core`, `leads` (`DELETE_REASON_LABEL`, `activeLeadFilters`,
  `countActiveFilters`, `isInvertedRange`, `nextPageOf`, `moveCardBetweenColumns`, `withoutLead`,
  `withLeadFirst`, `validateLeadForm`, `leadFormToPayload`). En `@sofiapp/api-client`, `createLeadsApi`,
  `leadsKeys` (prefijos de la web: `['leads']`, `['lead', id]`, `['pipeline']`,
  `['historial-semaforo', id]`, `['semaforos']`), `createLeadsHooks`, `applyLeadEvent`,
  `invalidateLeads` y `refreshPipeline`. `api-client` depende de `core` desde aquí. La web usa lo mismo.
- **Búsqueda:** `?q=` en `GET /api/leads` y `GET /api/conversations` (nombre o teléfono, escapada).
- **Rutas:** `(tabs)/leads.tsx`, `leads/[id].tsx` (detalle), `leads/new.tsx` (elegir conversación y
  confirmar datos) y `pipeline.tsx` (el mismo tablero, con cabecera nativa).
- **Pantallas** en `src/leads/` (`leads-tab`, `leads-list`, `filters-sheet`, `lead-detail`,
  `choice-sheet` para etapa, semáforo y «Mover a…», `delete-lead-sheet`, `traffic-light-history`,
  `new-lead/`) y `src/pipeline/` (`pipeline-screen` con FlashList horizontal paginada, `stage-banners` (franja de
  banners: barra de color, nombre y total de cada etapa; tocar uno salta a ella, mantenerlo pulsado abre
  sus opciones), `stage-page`, `pipeline-card` (abrir,
  «Mover a…» y eliminar con motivo y confirmación) y
  `lead-pendings` (botón con los recordatorios abiertos de las notas del lead y su hoja; el contacto del
  lead es su `conversacionId`)). Cada etapa recibe la altura medida del tablero: una lista vertical
  dentro de una horizontal sin altura fija entra en un bucle de renders. Nada de `shadow-*` que se
  ponga y quite según el estado: NativeWind reconstruye el componente y en desarrollo falla. En la vista
  Embudo, el + crea etapas y el lápiz edita, archiva o elimina la etapa de enfrente con
  `useStagePanels` (`src/stages/stage-panels.tsx`, el mismo flujo de Más › Etapas). La primera página
  del tablero es «Pendientes» (`agenda-page.tsx`, banner ámbar): los recordatorios abiertos de las notas
  de los leads por día y hora, para quien puede ver el Organizador.
- **Embudo:** la primera página de cada etapa sale de `GET /pipeline` (semilla, sin pedirla otra vez) y
  «cargar más» va a `GET /leads?estado=`. «Mover a…» es optimista sobre el tablero y las dos etapas, y
  se revierte con el mensaje del API. Sin arrastrar y soltar.
- **Tiempo real:** `lead:stage-changed` → `applyLeadEvent` en `useRealtime`; al reconectar y al volver a
  primer plano, `invalidateLeads`.
- **Sin conexión:** se ve lo último cargado y crear, cambiar etapa o semáforo, mover y eliminar quedan
  deshabilitados con el aviso; no se encolan.

**Etapas y Etiquetas (MOB-15).** Desde «Más» (`SETTINGS_ROLES`).

- **Lo compartido:** la subruta `@sofiapp/shared/catalog` (`ManagedStageDTO` con `leads?`, los cuerpos,
  `DeleteStageBlock`, `TAG_NAME_MAX`, `STAGE_NAME_MAX`, `ENTRY_STAGE_KEY`, `DEFAULT_STAGE_COLOR`). En
  `@sofiapp/core`, `catalog` (`orderLike`, `moveUp`, `moveDown`, `stagesForManagement`,
  `canDeleteStage`, `reassignTargets`, `CATALOG_COLOR_PRESETS`, `tagColors`, `contrastRatio`). En
  `@sofiapp/api-client`, `createCatalogApi`, `catalogKeys` (`['estados']`, `['estados','uso']`,
  `['tags']`), `createCatalogHooks`, `invalidateCatalog` (también refresca Embudo y leads) y
  `deleteBlockFromError`. La web usa lo mismo.
- **Reasignar:** `DELETE /api/estados/:id?moveTo=<id>` mueve los leads a otra etapa activa y luego la
  borra; sin `moveTo` y con leads, `409 en_uso`. Un 409 tardío (entró un lead) convierte la
  confirmación en la elección de destino.
- **Rutas:** `app/(app)/stages.tsx` y `tags.tsx`, con cabecera nativa y «+» a la derecha. Sin rol, o
  ante un 403, «Esta configuración no está disponible para tu rol».
- **Pantallas:** `src/stages/` (`stages-screen`, `stage-row` con «Subir»/«Bajar» optimistas y
  revertidos con el mensaje del API, `stage-actions-sheet`, `stage-form-sheet`, `delete-stage-sheet`,
  `choice-rows`) y `src/tags/` (`tags-screen`, `tag-sheets`). `src/catalog/` tiene los hooks,
  `ColorPicker` (los 8 colores, radios de 44 pt, vista previa) y `CatalogChip` (color de la empresa con
  contraste AA en cada tema).
- **Sin conexión:** se ve la caché y crear, editar, ordenar y eliminar quedan deshabilitados.

**Reportes (MOB-17).** Los cuatro de la web, en lectura.

- **Lo compartido:** la subruta `@sofiapp/shared/reports` (DTOs, params, `GRANULARITIES`,
  `TOP_OPTIONS`). En `@sofiapp/core`, `reports` (periodo: `rangeForPreset`, `effectiveRange`,
  `PERIOD_LABEL`; formatos: `formatActiveTime`, `formatHourSlot`, `formatDayLong`…; productividad:
  `sortAdvisorRows`, `rowInFilter`, `advisorTotals`, `sectionsByRole`, `rowsForRole`; tiempo activo:
  `buildActivitySeries`, `activityPoints`; `topProductRows`, `repeatedHandoffs`, `dailyAverage`). En
  `@sofiapp/api-client`, `createReportsApi` (actividad y horas pico mandan la zona del teléfono),
  `reportsKeys` y `createReportsHooks` (sin reintento ante 403). La web usa lo mismo.
- **Rutas:** `app/(app)/reports/index.tsx` (los cuatro) y `advisors`, `handoff-rate`, `top-products`,
  `peak-hours` (slugs de la web), con cabecera nativa, desde «Más» (`REPORTS_ROLES`). Sin rol, o ante
  un 403, «Los reportes no están disponibles para tu rol».
- **Pantallas** en `src/reports/`: `report-screen.tsx` (periodo, cuatro estados, pull to refresh),
  `period.store.ts` (un periodo para los cuatro, en memoria), `period-filter.tsx` (chips y
  personalizado con `DayField`; un rango invertido se avisa y no se manda), `role-filter.tsx` (rol o
  equipo y luego persona, en `Sheet`), `kpi-grid.tsx`, `hbars.tsx` (barras horizontales con vistas),
  `chart-values.tsx` y las cuatro carpetas de reporte. Productividad tiene los tres filtros de la web:
  indicadores y barras (`grupo` al API), tiempo activo (`grupo` al API, persona resaltada) y detalle en
  tarjetas (filtro local, orden en hoja).
- **Gráficos:** `react-native-gifted-charts` (simulado en `jest.setup.js`) con `chart1…chart5` de
  `useChartColors()`, en orden fijo; «Otros» y «Resto» en tinta neutra. Cada gráfico queda oculto para
  el lector (`ChartFrame`) y sus valores van en texto (`ChartValues`, `HBars`). En los tests, el
  gráfico se busca con `includeHiddenElements: true`.
- **Tamaño:** `/api/reports` responde con gzip (un año de tiempo activo por día pasa de 600 KB);
  medición en `docs/specs/MOB-17-reportes/plan.md`.

**Usuarios (MOB-18).** Gestión del equipo; la matriz de permisos es del backend.

- **Lo compartido:** la subruta `@sofiapp/shared/users` (`ManagedUserDTO` con `acciones`,
  `SeatUsageDTO`, filtros, los esquemas Zod de los cuerpos que compone el backend y el cuerpo del 409).
  En `@sofiapp/core`, `users` (`seatLabel`, `isSeatFull`, `seatLimitMessage`, `userSectionsByRole`,
  `rowActions`, `coordinatorScopeFilter`, `retireNeeds`, `flowsNotice`). En `@sofiapp/api-client`,
  `createUsersApi`, `usersKeys` (todo bajo `['users']`, como los selectores de la bandeja),
  `createUsersHooks` y `userDependenciesFromError`. La web usa lo mismo.
- **Rutas:** `app/(app)/users/index.tsx` (lista), `users/new.tsx` y `users/[id]/edit.tsx`, con cabecera
  nativa, desde «Más» (`USER_MANAGEMENT_ROLES`) y desde el push de solicitud de borrado. El coordinador
  ve «Mi equipo». Sin rol, o ante un 403, «La gestión de usuarios no está disponible para tu rol».
- **Pantallas** en `src/users/`: `users-screen.tsx` (cupo, solicitudes, búsqueda, chips de estado y de
  alcance del coordinador, secciones por rol, cuatro estados), `user-actions-sheet.tsx` (las opciones
  salen **solo** de `acciones` vía `rowActions`; «Cambiar rol» se oculta si quien mira solo puede dar un
  rol), `role-sheet.tsx`, `password-sheet.tsx`, `retire-flow.tsx` (diálogo destructivo y, ante el 409,
  hoja con `resolution.tsx`), `deletion-requests.tsx` y `form/user-form-screen.tsx`.
- **Sin dinero:** el cupo nunca dice «plan»; `mobileErrorMessage` traduce el 429 con `metric`
  `usuarios`/`administradores` a un texto que solo dice cómo liberar un puesto.

**Asistente IA › Reportes (MOB-19).** Lo que el equipo reportó de Sofi (MOB-07), en revisión.

- **Lo compartido:** los tipos siguen en `@sofiapp/shared/inbox` (`MessageReportDTO`). En
  `@sofiapp/core`, `message-reports` (`MESSAGE_REPORT_REASON_LABEL`, `formatReportDate`,
  `reportAuthorLine`). En `@sofiapp/api-client`, `createMessageReportsApi`, `messageReportsKeys` (raíz
  `['message-reports']`) y `createMessageReportsHooks` (`useList` de la web, `useListPages` del móvil,
  `useReview`). La web usa lo mismo.
- **Ruta:** `app/(app)/assistant-reports.tsx`, desde «Más» (`SETTINGS_ROLES`), con la cabecera
  «Reportes de respuestas». Sin rol, o ante un 403, «Los reportes del asistente no están disponibles
  para tu rol».
- **Pantalla** en `src/assistant-reports/`: `assistant-reports-screen.tsx` (pestañas Pendientes y
  Revisados con `Chips`, FlashList infinita, pull to refresh, cuatro estados) y `report-card.tsx`
  (motivo con los tokens `destructive-subtle`/`warning-subtle`, contacto, fecha, texto de Sofi,
  comentario y autoría; «Abrir conversación» va a `/conversations/[clienteId]`; «Marcar como
  revisado» sin confirmación, como la web, y el reporte cambia de pestaña cuando el API confirma).

**Pulido de UX (MOB-20).**

- **Franja de intención** (`src/inbox/thread/intent-strip.tsx`): si el motivo no cabe en una línea
  (lo mide una copia invisible con `onTextLayout`), tocarla lo muestra completo bajo la fila (tope de
  6 líneas) y tocar de nuevo la pliega; `LinearTransition` de 200 ms, nada con «reducir movimiento».
- **Plantillas** (`src/inbox/composer/template-picker.tsx`, `template-body.tsx`): tarjetas con
  nombre legible, categoría (`category` del DTO) e idioma si no es español; el cuerpo se dibuja con
  `templateSegments` de `@sofiapp/core` (negrita `*…*`/`**…**` y cursiva sin marcas, cada `{{n}}`
  como «Variable n»). Las de ejemplo de Meta (`isMetaSampleTemplate`) van plegadas al final; con más de
  6, buscador y chips de categoría. Lo que se envía no cambia (`fillTemplate` sigue dando el
  `preview` de la cola).
- **Filtros de la Bandeja** (`src/inbox/inbox-filters.tsx`, `InboxFilterBar`): un `FilterChip`
  (`src/components/filter-chip.tsx`) por filtro, con su valor; cada uno abre un `Sheet` solo con sus
  opciones y elegir aplica y cierra. Con más de 8 opciones, buscador (`matchesSearch` de `core`,
  sin tildes). Con filtros activos, «N conversaciones» y «Limpiar filtros». `Chips` vive en
  `src/components/chips.tsx`.
- **Números en reportes:** dos números nunca comparten celda separados por «·». En una lista,
  `ChartValues` con `columns` y `cells` (tabla con encabezados, números a la derecha); dentro de una
  barra, «140 (36,8 %)» o con palabra («12 atendidas, 3 ventas»). El «·» queda solo para metadatos.
- **Ejes:** solo algunas barras llevan etiqueta, cada una con `labelWidth` propio («0 h», «6 h»…;
  unas seis fechas por periodo), para que no se corten.

**Media.** Las URL firmadas caducan a la hora y no hay endpoint para volver a firmarlas: una imagen que
no carga vuelve a pedir la página del hilo (como mucho una vez por minuto). El video se reproduce en
el visor a pantalla completa, nunca dentro de la lista.
Para extraer un feature nuevo, en este orden y en un solo cambio:

1. **`@sofiapp/shared/<feature>`.** Los esquemas Zod del cuerpo de cada petición y los tipos de
   respuesta van a una **subruta** (`src/<feature>/index.ts` + `exports["./<feature>"]` en su
   `package.json`). Nunca a la raíz: la raíz exporta billing. El backend compone esos esquemas en
   su `*.validation.ts` (`z.object({ body: ..., params: ..., query: ... })`) y sus DTOs pasan a ser
   alias de los tipos compartidos. Los campos legados en español se dejan tal cual (regla 8).
2. **`@sofiapp/core`.** La lógica pura que ambas apps necesitan (cálculos, etiquetas, filtros), con
   nombres en inglés. Sin `document`, `window`, `localStorage`, React Native ni Expo; nada de
   billing. Genérica sobre el tipo de dato si hoy depende de un DTO de la web. Con sus tests.
3. **`@sofiapp/api-client`.** Un `create<Feature>Api(transport: HttpTransport)` con una función por
   endpoint (rutas sin `/api`), sin `tenantId` en ninguna petición (regla 2). Los errores son
   `ApiError`; `apiErrorMessage(error, fallback)` da el texto del API.
4. **Web.** El `api.ts` del feature delega en la nueva API con las mismas firmas; los imports de
   `src/lib/*` pasan a `@sofiapp/core` y el archivo viejo se borra. Si el feature mira errores con
   `axios.isAxiosError`, se cambia a `isApiError`/`apiErrorMessage`.
5. **Verificación.** `pnpm --filter @sofiapp/core test lint`, `pnpm --filter @sofiapp/api-client
   test lint` (el `lint` es `scripts/check-shared-packages.mjs`: falla con APIs de plataforma,
   billing o la raíz de `shared`), build + lint + test de la web y typecheck + test del backend.

El móvil arma su transporte con `createBearerTransport({ baseUrl, fetch, tokenStore,
onAccessEvent })`: el `TokenStore` guarda el access token en memoria y el refresh en el
almacenamiento seguro; `onAccessEvent` traduce `session-ended` al login y `access-unavailable` al
mensaje único de §4. El transporte renueva una sola vez ante varios 401 simultáneos (MOB-01 no tiene
ventana de gracia) y reintenta cada petición una vez.

## 7. Push y privacidad

- Payload solo con tipo de evento e IDs; sin texto del mensaje ni datos del contacto (ADR 0006,
  Ley 1581).
- Ningún push habla de pagos, planes o renovación, ni abre rutas de billing.
- El permiso de notificaciones se pide con contexto, no en el primer arranque: tras el primer envío
  confirmado o desde Ajustes › Notificaciones (`requestPushPermission`, `enablePush`).
- **Un push nunca navega solo.** Su `data` pasa por `targetForPush` (lista blanca:
  `/conversations/[id]`, `/organizer/[id]` para `pendiente.due` (MOB-13) o la bandeja) y espera en
  `usePendingIntent` hasta que la sesión está `signed-in`. No agregues destinos sin ampliar esa lista y sus tests.
- Con la app abierta, el aviso es la franja de `ForegroundBanner`, con los textos fijos de
  `PUSH_TEXTS`, nunca el texto que trae el push. Un `pendiente.due` no muestra franja: lo muestra el
  recordatorio de la app.
- Cerrar sesión deja el badge en 0 y descarta los avisos mostrados (`clearNotifications`).
- Detalle completo: `docs/integrations/push.md` («Cliente móvil»).

**Errores del API en pantalla (MOB-08 D7).** Siempre con `mobileErrorMessage(error, fallback)` de
`src/lib/errors.ts`, nunca `apiErrorMessage` directo (el control anti-billing lo prohíbe fuera de ese
archivo): traduce el `429 USAGE_LIMIT`, cuyo texto habla del plan, a «Tu empresa alcanzó el límite de
uso. Contacta al administrador.».

**Sentry (MOB-08 D8).** `src/observability/sentry.ts` arranca solo con `EXPO_PUBLIC_SENTRY_DSN`, sin
PII, capturas ni replay; `scrub.ts` limpia cada evento y breadcrumb (correos, teléfonos, tokens,
cuerpos y query strings). Nunca pases datos de un contacto a `Sentry.*` ni a `console.*`.

## 8. Idioma

Regla 8 del `CLAUDE.md` raíz: código, nombres, comentarios y tests en inglés; textos de UI en
español, de «tú».

## 9. Calidad y comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev:mobile` (raíz) | Compila `shared`, `core` y `api-client` y arranca Metro para el dev build |
| `pnpm --filter @sofiapp/mobile android` / `ios` | Compila e instala el dev build local (`expo run:*`) |
| `pnpm --filter @sofiapp/mobile typecheck` | `tsc --noEmit` (strict) |
| `pnpm --filter @sofiapp/mobile lint` | ESLint (`@sofiapp/eslint-config/base` + `eslint-config-expo`), tokens y logo al día (`--check`) y control anti-billing (`scripts/check-mobile-billing.mjs`) |
| `pnpm --filter @sofiapp/mobile test` | Jest (`jest-expo` + React Native Testing Library) y los tests de los tres scripts |
| `pnpm --filter @sofiapp/mobile tokens` | Regenera `global.css` y `tokens.generated.ts` desde la web |
| `pnpm --filter @sofiapp/mobile brand` | Regenera `src/brand/lockup-art.generated.ts` desde el lockup de la web |

Todo corre en Turborepo y en el CI (`.github/workflows/ci.yml`). Maestro (E2E): `apps/mobile/.maestro/` (MOB-05:
`login-logout.yaml`; MOB-06: `open-conversation.yaml`; MOB-07: `send-text-and-voice.yaml`; MOB-08: `push-deep-link.yaml`; MOB-10: `tabs-and-bell.yaml`; MOB-11: `sofi-and-notices.yaml`; MOB-12: `contact-card.yaml`; MOB-13: `close-pending.yaml`; MOB-14: `move-lead-stage.yaml`; MOB-15: `stages-and-tags.yaml`; MOB-16: `campaign-control.yaml`; MOB-17: `reports.yaml`; MOB-18: `users.yaml`; MOB-19: `assistant-reports.yaml`. Se corren a mano contra un dev build y un usuario de prueba; no va en el CI). En RNTL 14, `render`, `fireEvent` y `renderHook` son **async**: siempre con `await`.

**Dev build, no Expo Go.** Hace falta Android Studio con un emulador (o un teléfono con depuración
USB) y JDK 17 para `android`; iOS se compila en la nube con
`eas build --profile development --platform ios` (requiere cuenta de Expo). Las carpetas `android/` e
`ios/` se generan y no se versionan.

**Expo y EAS (MOB-21).** `app.config.ts` vincula las tres variantes al proyecto
`@sofiapp01s-team/sofiapp` (`EXPO_OWNER`, `EXPO_PROJECT_ID`); `EAS_PROJECT_ID` con valor lo
reemplaza. En EAS, el script `eas-build-post-install` compila `shared` → `core` → `api-client` antes
de empaquetar (los `dist/` no se versionan).

**iOS sin Apple Developer (MOB-21).** El perfil `ios-simulator` de `eas.json` genera un build
autónomo para iOS Simulator (Release, sin dev client, variante `staging`, API de producción y sin
subir source maps) que se prueba en Appetize.io desde el navegador:

```bash
cd apps/mobile && pnpm dlx eas-cli@latest build --profile ios-simulator --platform ios
```

El `.tar.gz` del build se sube tal cual a Appetize. El perfil fija `pnpm: 9.15.0`: con el pnpm 11 del
builder, el paso de Xcode no resolvía `@babel/plugin-transform-react-jsx`, que NativeWind usa sin
declararlo (por eso también es `devDependency` de la app). Sin push ni cámara en el simulador.

**App Store (MOB-22).** El perfil `production` usa la API real y el mismo `pnpm: 9.15.0`; `submit.production`
se completa con los ids de Apple al crear la app (`docs/store/ios.md` §9). Reglas que cuida `app.config.test.ts`:

- `usesNonExemptEncryption: false`: solo el cifrado del sistema. Si se agrega cifrado propio, cambia.
- **Manifiesto de privacidad** (`PRIVACY_ACCESSED_API_TYPES`): al sumar un módulo nativo se revisa su
  `PrivacyInfo.xcprivacy` y se agregan sus razones (`docs/store/ios.md` §4.2).
- Sin capacidades que la app no usa (App Review 2.5.4): `expo-audio` con `enableBackgroundPlayback: false`
  (también quita el servicio de reproducción de Android) y `expo-secure-store` sin texto de Face ID. Si
  una historia necesita audio en segundo plano o biometría, lo decide su spec.
- Dependencias alineadas con `expo install --check`; `typescript` queda excluido (`expo.install.exclude`)
  porque el monorepo sigue en TS 5.x. Tras un cambio de dependencias, `npx expo-doctor` en verde.

**Variantes** (`app.config.ts`, elegidas con `APP_VARIANT`; sin valor → `development`; un valor
desconocido detiene la build):

| Variante | Nombre | Bundle ID / package | Esquema |
|---|---|---|---|
| `development` | SofiApp (Dev) | `co.sofiapp.app.dev` | `sofiapp-dev` |
| `staging` | SofiApp (Staging) | `co.sofiapp.app.staging` | `sofiapp-staging` |
| `production` | SofiApp | `co.sofiapp.app` | `sofiapp` |

**`EXPO_PUBLIC_API_URL`**: URL base del API con el prefijo `/api`. En local va en
`apps/mobile/.env` (ver `.env.example`; el emulador de Android llega a tu máquina en `10.0.2.2`); en
EAS la fija cada perfil de `eas.json`. Expo la incrusta en el bundle: nunca secretos en variables
`EXPO_PUBLIC_*`.

**pnpm + Metro:** funciona con la configuración por defecto de Expo y el `node-linker` aislado de
pnpm (sin `hoisted`). Los paquetes del workspace se consumen compilados (`dist`); sus `exports`
declaran `import` y `default` para que también los resuelva Jest.
