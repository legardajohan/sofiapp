# MOB-08 — Notificaciones push de extremo a extremo y observabilidad (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 1 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027 (D6, D7, D8, D10, D12, D13 y la «Enmienda 2»). Manda el `CLAUDE.md` raíz (multi-tenancy,
> `tenantId` del token, regla 8), `apps/mobile/CLAUDE.md` (§2 diseño, §5 datos, §7 push y privacidad),
> `apps/backend/CLAUDE.md` (patrón de 6 archivos y cadena de middlewares),
> `docs/integrations/push.md` y `docs/plans/02-movil.md` (M1–M3, reglas de tiendas).

**Estado:** implementado

## Historia

Como asesor quiero recibir un aviso cuando me llega un mensaje o me asignan una conversación con la
app cerrada, y abrir directo esa conversación, para no perder clientes.

## Objetivo

MOB-02 dejó listo el envío en el backend: la cola `push`, el proveedor Expo, los tres eventos
(`message.new`, `conversation.assigned`, `conversation.handoff`) con textos fijos y el registro de
dispositivos (`POST /api/devices`). Falta el otro extremo:

- **Recibir y abrir.** La app pide el permiso con contexto, registra su token, recibe el aviso con la
  app cerrada, en segundo plano o abierta, y al tocarlo abre la conversación **después** de validar la
  sesión.
- **Badge.** El ícono muestra cuántas conversaciones asignadas al usuario tienen mensajes sin leer.
- **Observabilidad.** Los errores de JS y nativos llegan a Sentry sin datos personales.
- **Cero texto de plan.** El `429` de límite de uso dice «Límite del plan alcanzado…»; el móvil no
  puede mostrarlo (D6, M1–M3). Se le agrega un código y el móvil lo traduce a un texto neutro.

## Decisiones

| # | Decisión |
|---|---|
| D1 | **Permiso con contexto.** Se pide tras el primer envío confirmado de la sesión y desde la fila «Notificaciones» de Ajustes; nunca al arrancar. La campana (MOB-10) reutiliza la misma función. Si el usuario lo niega, Ajustes explica cómo activarlo en el sistema. |
| D2 | **Canales de Android** `messages`, `assignments` y `reminders` (este último para MOB-13). Se crean justo antes de pedir el permiso, porque en Android 13+ crear el primer canal abre el diálogo. El backend manda el `channelId` según el tipo. En iOS no hay categorías ni botones en el aviso: toda acción pide abrir la app con sesión. |
| D3 | **Registro.** Con permiso y sesión `signed-in`, la app obtiene su token de Expo y lo registra con `POST /api/devices`. Se repite en cada arranque y cuando el token rota. La baja ya la hace `POST /api/auth/mobile/logout`; la app además pone el badge en 0 y descarta los avisos mostrados. |
| D4 | **Push tocado.** La intención de abrir se guarda y se consume solo con la sesión `signed-in`. Sin sesión, la app va al login o a acceso no disponible (MOB-05) y, tras un login válido, abre la conversación. Lista blanca de destinos: tipo conocido y `conversationId` válido → la conversación; cualquier otra cosa → la bandeja. Una conversación inexistente o de otra empresa (404) avisa «Esta conversación ya no está disponible» y vuelve a la bandeja. |
| D5 | **App abierta.** No se muestra el aviso del sistema; se muestra una franja tocable dentro de la app, salvo que el usuario ya esté en esa conversación. |
| D6 | **Badge** = conversaciones asignadas al usuario con mensajes sin leer. Lo calcula el backend: lo devuelve un endpoint nuevo y viaja en cada push. |
| D7 | **Límite de uso.** El `429` gana `code: 'USAGE_LIMIT'` sin cambiar su `message` (la web sigue igual). El móvil lo muestra como «Tu empresa alcanzó el límite de uso. Contacta al administrador.». |
| D8 | **Sentry** solo en la app móvil, inactivo sin DSN (desarrollo y tests). Sin PII por defecto, sin capturas de pantalla, sin jerarquía de vistas y sin grabación de sesión. Un filtro borra cuerpos y parámetros de peticiones, correos, teléfonos, tokens y mensajes de consola antes de enviar. El usuario se identifica solo por su id. |

## Alcance

**Incluye:**

- Backend: `code: 'USAGE_LIMIT'` en el `429` de límite de uso; `GET /api/conversations/unread-count`;
  `channelId` y `badge` en cada push.
- Compartido: `USAGE_LIMIT_CODE`, DTO del conteo, esquema del registro de dispositivo y la API de
  dispositivos y del conteo en `@sofiapp/api-client`.
- Móvil: permiso, canales, registro del token, manejadores de push recibido y tocado, intención
  pendiente con validación de sesión, franja en primer plano, badge, traducción del límite de uso,
  Sentry con filtro de datos personales, fila «Notificaciones» en Ajustes y flujo de Maestro.
- Configuración: `projectId` de EAS, archivo de Firebase, credenciales FCM v1 y APNs, proyecto de
  Sentry. Documentación de push, contrato de la API y privacidad.

**Fuera:**

- Campana y centro de notificaciones (MOB-10).
- Push de pendientes que vencen (MOB-13; aquí solo se reserva el canal `reminders`).
- Sentry en el backend o en la web.
- Botones de acción en el aviso.
- Cualquier push de cobro, plan o renovación (prohibido, D8 del ADR 0027).

## Criterios de aceptación

1. El permiso de notificaciones no se pide en el primer arranque: se pide tras el primer envío
   confirmado o desde Ajustes › Notificaciones. Si se niega, Ajustes explica cómo activarlo.
2. Con la app cerrada o en segundo plano llega un aviso con el título «SofiApp» y uno de los textos
   fijos («Tienes un mensaje nuevo», «Te asignaron una conversación», «Sofi te transfirió una
   conversación»), sin nombre, teléfono ni texto del contacto, en el canal de Android que le
   corresponde.
3. Tocar el push abre la conversación solo con una sesión válida. Sin sesión, la app lleva al login o
   a la pantalla de acceso no disponible, y después de un login válido abre la conversación.
4. Al abrir desde un push, la bandeja y el hilo se vuelven a pedir al servidor.
5. Con la app abierta no aparece el aviso del sistema: aparece una franja tocable dentro de la app, y
   ninguna si el usuario ya está en esa conversación.
6. El badge del ícono muestra el número de conversaciones asignadas al usuario con mensajes sin leer,
   llega actualizado con cada push y baja al leerlas.
7. Al cerrar sesión, el dispositivo deja de recibir pushes de ese usuario y el badge queda en 0.
8. Ningún push habla de pagos, planes o renovación, y ninguno abre una ruta fuera de la lista blanca
   (la conversación o la bandeja).
9. Cuando la empresa llega a su límite de uso, la API responde `429` con `code: 'USAGE_LIMIT'` y el
   mismo `message` de hoy; el móvil muestra «Tu empresa alcanzó el límite de uso. Contacta al
   administrador.» y nunca el texto del servidor.
10. Los errores de JS y nativos llegan a Sentry sin texto de mensajes, nombres, teléfonos, correos ni
    tokens; sin DSN configurado, Sentry no se inicia.
11. **Aislamiento multi-tenant:** `GET /api/conversations/unread-count` y el badge del push cuentan
    solo conversaciones del tenant del token y asignadas a ese usuario; una conversación de otra
    empresa nunca suma. La ruta nueva lleva la cadena completa (incluido
    `requireCurrentSubscription`) y la cubre `app.gating-inventory.test.ts`. `tsc --noEmit`, los tests
    y los tests de aislamiento en verde; el lint del móvil (anti-billing) en verde.

## Dependencias

- **MOB-02** (cola `push`, proveedor Expo, registro de dispositivos, socket Bearer).
- **MOB-07** (primer envío confirmado, que dispara el permiso).
- Externas: cuenta de Expo con proyecto de EAS, proyecto de Firebase (FCM v1), cuenta de Apple
  Developer con clave APNs y organización de Sentry. Sin ellas se implementa y se prueba con tests,
  pero no en dispositivos reales.
