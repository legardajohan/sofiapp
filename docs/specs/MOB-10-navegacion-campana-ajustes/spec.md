# MOB-10 — Navegación por pestañas, campana de notificaciones, latido de actividad y Ajustes (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 2 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027 (D6, D7, D9 y la «Enmienda 2»). Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del
> token, regla 8), `apps/mobile/CLAUDE.md` (§2 diseño y skills, §3 cero billing, §5 datos, §6
> extracción), `apps/backend/CLAUDE.md` (patrón de 6 archivos y cadena de middlewares) y
> `docs/plans/02-movil.md` (M1–M3).

**Estado:** implementado

## Historia

Como usuario de la empresa quiero moverme entre las secciones de la app y ver mis notificaciones en
una campana, para enterarme de lo que me asignan y llegar rápido a cada módulo.

## Objetivo

Hasta MOB-08 la app es una sola pila: la bandeja, el hilo y Ajustes (detrás de un engranaje). La
segunda ola trae al móvil la operación completa (MOB-11 a MOB-19), y cada módulo necesita un lugar
fijo donde vivir. MOB-10 arma ese esqueleto y lo que todos los módulos comparten:

- **Pestañas** Bandeja · Leads · Organizador · Más, con «Más» como índice del resto, filtrado por rol
  con las mismas constantes que la web.
- **Campana** de notificaciones en la cabecera de la Bandeja, con su pantalla, en tiempo real.
- **Latido de actividad**, para que el tiempo trabajado en el móvil cuente en Productividad por
  asesor como el de la web.
- **Cambiar mi contraseña** en Ajustes, sin que el teléfono pierda la sesión.
- Los **módulos nativos de la ola** (`@expo/ui`, `expo-linear-gradient`) instalados de una vez, para
  recompilar el dev build una sola vez.

## Decisiones

- **D1 — Pestañas de JavaScript.** `Tabs` de expo-router (sobre bottom tabs), con íconos lucide y
  colores de los tokens, igual en iOS y Android. Se descartan las pestañas nativas (`NativeTabs`):
  exigen SF Symbols y Material icons y dan menos control sobre los tokens (`apps/mobile/CLAUDE.md`
  §2.6, tabla de decisiones).
- **D2 — Pantallas provisionales.** Leads, Organizador y cada entrada de «Más» que aún no tiene su
  historia (Embudo, Etapas, Etiquetas, Campañas, Reportes, Usuarios, Asistente IA › Reportes) abre
  una pantalla neutra con el nombre del módulo y «Muy pronto podrás ver aquí …». Cada historia de la
  ola reemplaza la suya; MOB-09 verifica que no quede ninguna, porque la app solo se publica con todo.
- **D3 — Un solo índice de navegación.** `mobile-nav-config.ts` es el gemelo de `nav-config.ts`: cada
  entrada declara su ruta, ícono y `rolesEmpresa` con las constantes de `@sofiapp/core`
  (`USER_MANAGEMENT_ROLES`, `SETTINGS_ROLES`, `REPORTS_ROLES`, `SENSITIVE_DATA_ROLES`). Ninguna
  pantalla decide su propia visibilidad. Es solo ocultar: la ruta y el API deciden.
- **D4 — Ajustes pasa a «Más».** El engranaje de la cabecera de la Bandeja se reemplaza por la
  campana; Ajustes queda como última entrada de «Más».
- **D5 — La campana usa lo de la web.** Mismos endpoints (`/api/notifications`), mismas reglas: tocar
  marca como leída y abre la conversación; `account_deletion_request` abre Usuarios solo si el usuario
  puede gestionarlos (`canManageUsers`); si no, solo se marca. El conteo de recordatorios del
  Organizador que la web suma en la campana llega con MOB-13.
- **D6 — Tiempo real.** Los eventos que ya llegan por el socket Bearer (`conversation:assigned` y
  `notification:new`, al room `asesor:<sub>`) invalidan la lista y el conteo, como en la web.
- **D7 — Latido con la cadencia de la web.** Cada `ACTIVITY_HEARTBEAT_MS` (60 s) mientras la app
  está en primer plano, con sesión `signed-in`, y hubo un toque en los últimos `ACTIVITY_IDLE_MS`
  (5 min). Nunca se late por adelantado: al volver a primer plano el primer latido sale un intervalo
  después. Los fallos se ignoran.
- **D8 — Contraseña sin perder la sesión.** Hoy `PATCH /auth/me/password` revoca todas las sesiones,
  también los refresh tokens móviles y los dispositivos, y solo renueva la cookie de la web: el
  teléfono terminaría en «acceso no disponible». Endpoint nuevo `POST /api/auth/mobile/password`
  `{ actual, nueva, deviceId, platform }`: misma validación y mismas revocaciones (las demás sesiones,
  la web y los demás teléfonos se cierran), y devuelve tokens nuevos para este dispositivo. La app
  pausa el socket mientras rota los tokens y vuelve a registrar el push.
- **D9 — Misma validación que la web.** Las reglas del formulario (actual obligatoria, nueva de al
  menos `PASSWORD_MIN_LENGTH`, distinta de la actual, confirmación igual) pasan a una función pura
  de `@sofiapp/core` que usan la web y el móvil.
- **D10 — Fecha y hora con `@expo/ui`.** Por §2 de `apps/mobile/CLAUDE.md` (react-native-reusables no
  trae selector de fecha), la ola usa `@expo/ui` en vez de `@react-native-community/datetimepicker`.
  MOB-10 solo lo instala; lo usan MOB-12 y MOB-13.

## Alcance

**Incluye**

- Pestañas Bandeja, Leads, Organizador y Más, y la pantalla «Más» con sus entradas por rol.
- Pantallas provisionales de los módulos de MOB-12 a MOB-19 (D2).
- Campana con contador en la cabecera de la Bandeja; pantalla de notificaciones con FlashList,
  carga, error, vacío y paginación; marcar una y todas; toque que navega.
- Extracción de notificaciones a `@sofiapp/shared/notifications`, `@sofiapp/api-client` y
  `@sofiapp/core` (formato relativo), con la web migrada en el mismo cambio.
- Extracción del latido a `@sofiapp/api-client` y de sus constantes a `@sofiapp/core`, con la web
  migrada; latido del móvil.
- Cambiar mi contraseña en Ajustes, con el endpoint móvil nuevo (D8) y la validación compartida (D9).
- Instalar `@expo/ui` y `expo-linear-gradient`.
- **Apariencia** en Ajustes (agregado durante la implementación, a pedido): «Igual que el teléfono»
  (por defecto), «Claro» u «Oscuro», guardado en el teléfono.
- Commit de lo que quedó pendiente al cerrar MOB-08: `apps/mobile/CLAUDE.md` §2.6 (orden de skills
  y decisiones frente a las skills de Expo) y `.claude/settings.json` (plugin
  `expo@claude-plugins-official` del proyecto).

**Fuera**

- El contenido de cada módulo (MOB-11 a MOB-19).
- Recordatorios del Organizador en la campana (MOB-13).
- Push de notificaciones nuevas: siguen siendo los tres eventos de MOB-08.
- Cambiar el comportamiento de la web más allá de la migración a los paquetes compartidos.

## Criterios de aceptación

1. La app muestra las pestañas Bandeja, Leads, Organizador y Más. «Más» lista Embudo, Etapas,
   Etiquetas, Campañas, Reportes, Usuarios, Asistente IA › Reportes y Ajustes, en ese orden.
2. Cada usuario ve solo las entradas que su rol de empresa permite, con las mismas constantes que
   la web: administrador y coordinador ven Usuarios; el asesor no.
3. Leads, Organizador y las entradas sin historia abren una pantalla provisional; ninguna está vacía
   ni rota (D2).
4. La campana muestra el número de no leídas («9+» desde 10) y se actualiza en tiempo real al
   llegar `conversation:assigned` o `notification:new`, sin recargar.
5. La pantalla de notificaciones lista asignación, traspaso y solicitud de borrado de cuenta, con
   estados de carga, error con «Reintentar» y vacío, y carga más al bajar.
6. Tocar una notificación la marca como leída y abre la conversación; una solicitud de borrado abre
   Usuarios solo para quien puede gestionarlos, y para los demás solo se marca.
7. «Marcar todas como leídas» deja el contador en 0; se deshabilita sin no leídas.
8. Con la app en primer plano, sesión `signed-in` y un toque en los últimos 5 min, sale un latido
   cada 60 s; en segundo plano, sin sesión o inactiva, no sale ninguno. El tiempo cuenta en
   Productividad por asesor.
9. En Ajustes › Cambiar mi contraseña, el usuario la cambia con la misma validación que la web; la
   actual incorrecta muestra el error junto a su campo. Tras el cambio el teléfono **sigue con
   sesión**, las demás sesiones se cierran y el push se vuelve a registrar.
10. Ninguna entrada de menú lleva a facturación ni menciona planes o pagos; el control anti-billing
    pasa.
11. En Ajustes › Apariencia el usuario elige «Igual que el teléfono» (por defecto), «Claro» u
    «Oscuro»; la elección se aplica al instante y se conserva al reabrir la app y al cerrar sesión.
    Todo queda prolijo en light y dark, con tokens y componentes existentes (§2 de
    `apps/mobile/CLAUDE.md`).
12. **Aislamiento y gating:** las notificaciones solo muestran las del usuario del token y de su
    empresa (tests de aislamiento existentes en verde y uno nuevo para `unread-count` validado); el
    endpoint de contraseña móvil usa el `tenantId` del token y nunca emite tokens de otro usuario o
    empresa; la web pasa build, lint y tests tras la migración; `tsc --noEmit` y los tests del backend
    en verde.

## Dependencias

- MOB-08 (fusionado en `mobile`, PR #74).
- AUTH-05 (cambio de la propia contraseña), HU-NOTIF-01 (campana), HU-REP-06 (latido), MOB-05
  (solicitudes de borrado y Ajustes), MOB-06 (socket Bearer).
