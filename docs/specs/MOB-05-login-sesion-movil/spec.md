# MOB-05 — Login, sesión segura, acceso, consentimiento de IA y borrado de cuenta (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 5 de `docs/plans/07-app-movil.md`; aplica ADR 0027 (D3, D6, D7, D9, D10, D12,
> D13) y el checklist de tiendas de `docs/plans/02-movil.md` §4 (M2/M3). Manda el `CLAUDE.md` raíz
> (multi-tenancy, `tenantId` del token, regla 7 y regla 8) y `apps/mobile/CLAUDE.md`.

**Estado:** implementado

## Historia

Como usuario de una empresa quiero entrar al móvil con mis credenciales, mantener la sesión y
entender cuándo no tengo acceso, para trabajar sin interrupciones.

## Objetivo

MOB-01 a MOB-04 dejaron listo el backend (`/api/auth/mobile/*`, `refresh_tokens`, `/api/devices`), el
cliente (`createBearerTransport`, `TokenStore`, `AccessEvent`) y la app Expo con su tema, pero la app
solo muestra una pantalla de muestra. Esta spec entrega todo lo que el usuario ve antes de la bandeja:

- Login y restauración de sesión con `BearerTransport` y `expo-secure-store`.
- Rutas protegidas con `expo-router`.
- La pantalla única de acceso no disponible (ADR 0027 D7).
- La verificación de `minAppVersion` (D10).
- El aviso y consentimiento de IA (Apple 5.1.2).
- La solicitud de borrado de cuenta desde la app y una URL web pública (Apple 5.1.1(v), Google Play).

> **Ajuste respecto del texto original de la historia.** Donde decía `TENANT_SUSPENDED`, esta spec usa
> `402 SUBSCRIPTION_REQUIRED` / `subscriptionRequired` de `/auth/me` (ADR 0025, plan 07 D14 actualizado
> el 2026-12-07). `TENANT_SUSPENDED` se retiró sin llegar a emitirse.

## Decisiones

| # | Decisión | Por qué |
|---|---|---|
| D1 | **El borrado es una solicitud que atiende un administrador.** `POST /api/account/deletion-request` crea una solicitud `pending`. Un administrador la resuelve en la web con el borrado lógico existente de AUTH-05 (`deleteTenantUser`: reasigna conversaciones, anonimiza el email, revoca sesiones), y en ese momento la solicitud pasa a `completed`. Conversaciones, leads y notas se conservan: son datos de la empresa, que es la responsable del tratamiento. El **usuario principal** no se borra por esta vía (AUTH-05): la API responde `403` y el móvil le muestra antes el mensaje de escribir a SofiApp. | Cierra la pregunta §7.1 de `02-movil.md` (decidido el 2026-12-10). Reutiliza las reglas de AUTH-05 (último administrador, equipo, conversaciones) en vez de duplicarlas. |
| D2 | **Aviso al administrador** con un nuevo `tipo: 'account_deletion_request'` en `notifications` (`conversacionId` pasa a ser opcional), dirigido a los administradores activos del tenant y al usuario principal. La web agrega en `/settings/users` la sección «Solicitudes de eliminación» con «Eliminar usuario» (abre el diálogo de AUTH-05) y «Descartar». | No hay envío de correos en el backend. La campana ya existe y llega en vivo. |
| D3 | **URL pública informativa en la landing: `https://sofiapp.co/eliminar-cuenta`**, no en el SPA. La landing es un proyecto aparte, fuera de este repo (`docs/00-deploy.md` 0.3 ya le asigna la política de privacidad, los términos y la eliminación de datos). La página va sin sesión y con el contenido mínimo de la sección «Página de borrado en la landing». **Sin precios, botones de compra ni enlace directo a planes**, igual que la política de privacidad, porque la app y la ficha de la tienda las enlazan (M2). El código de MOB-05 solo la referencia: `GET /api/app/config` devuelve `accountDeletionUrl` y `privacyPolicyUrl`, y Ajustes los muestra. | Google Play exige un recurso web sin reinstalar la app; una página con instrucciones y contacto lo cumple sin abrir una nueva excepción a la regla 2. Apple pide la política de privacidad accesible desde la app (5.1.1). Decidido el 2026-12-10; el 2026-12-10 se movió del SPA a la landing. |
| D4 | **Consentimiento de IA en la colección `ai_consents`** (tenant-scoped; una fila por usuario y versión del texto). Es **por usuario**, no por dispositivo. La versión vigente es `AI_DISCLOSURE_VERSION` en `@sofiapp/shared/account`; si sube, se vuelve a pedir. | Conserva el historial con fecha y versión (evidencia) y no toca el modelo legado `User`. |
| D5 | **`GET /api/app/config` público** (sin sesión: se consulta antes del login) → `{ minAppVersion: { ios, android }, supportEmail, privacyPolicyUrl, accountDeletionUrl }`, tomado de variables de entorno (la de privacidad reutiliza `LEGAL_PRIVACY_URL`, que ya existe). La comparación de versiones es pura (`compareVersions` en `@sofiapp/core`). Si la consulta falla, la app sigue. | ADR 0027 D10. Sin colección ni panel: cambiar la versión mínima es parte del release (MOB-09). |
| D6 | **Sesión revocada distinguible de sesión vencida.** El `401` del refresh suma `code: 'SESSION_REVOKED'` cuando el usuario está inactivo o eliminado, o cuando el token ya estaba revocado sin haberse usado (ADR 0016, logout de otro lado, re-login en el dispositivo). El `401 «Sesión revocada.»` de `authenticateJWT` lleva el mismo código. Un refresh vencido, desconocido o reusado sigue sin código. Con código → pantalla de acceso no disponible; sin código → login. | Al reabrir la app no hay access token: hoy un usuario desactivado vería el login y un «credenciales inválidas», no el mensaje de D7. Solo se agrega `code`: retrocompatible. |
| D7 | **Rutas con `Stack.Protected` de `expo-router`** según un `status` de sesión en Zustand: `booting`, `update-required`, `signed-out`, `access-unavailable`, `needs-ai-consent` o `signed-in`. El access token vive solo en memoria; el refresh y el `deviceId` (uuid persistente), en `expo-secure-store`. Los datos del servidor (`me`, consentimiento, solicitud) van con TanStack Query. | `apps/mobile/CLAUDE.md` §5. Un solo lugar decide a qué pantalla se puede ir. |
| D8 | **La «bandeja» de esta spec es una pantalla de destino** con estado vacío; MOB-06 la reemplaza. Ajustes muestra el perfil (nombre, email, rol), «Eliminar cuenta» y «Cerrar sesión». | El hilo y la lista son MOB-06. |
| D9 | **Todas las rutas nuevas de `account` llevan `requireCurrentSubscription`**, como toda ruta de empresa. Con la empresa bloqueada, el móvil solo muestra la pantalla de acceso (D7), así que la ruta de borrado no tendría quién la llame. Esos usuarios piden el borrado por el correo de soporte de la página pública (D3). | La lista de exentas del ADR 0025 §3 es cerrada (`app.gating-inventory.test.ts`). Ampliarla para una ruta que nadie alcanza no se justifica. Ajustado al implementar (2026-12-10). |

## Alcance

Incluye:
- Backend: `GET /api/app/config`; feature `account` (`ai_consents`, `account_deletion_requests`);
  listado y descarte de solicitudes para administradores; nuevo tipo de notificación; código
  `SESSION_REVOKED` en refresh y en `authenticateJWT`.
- Paquetes: subruta `@sofiapp/shared/account`, `SESSION_REVOKED_CODE`, `compareVersions` en `core`,
  `createAccountApi` y `createAppConfigApi` en `api-client`, y el `reason` del transporte Bearer.
- Móvil: login, restauración, guardas, acceso no disponible, actualización requerida, consentimiento
  de IA, bandeja de destino, ajustes (borrado y logout), y tests RNTL y Maestro.
- Web: notificación del nuevo tipo y sección de solicitudes en usuarios.
- Documentación: `data-model.md`, `api-contract.md`, `02-movil.md` (§7.1 y §4), `07-app-movil.md`
  §7 y `apps/mobile/CLAUDE.md`.

Fuera de alcance:
- Bandeja e hilo reales → MOB-06. Registro del push token → MOB-08 (MOB-02 ya tiene el endpoint).
- Borrado automático o con plazo: lo ejecuta siempre un administrador (D1).
- Selector manual de tema (MOB-04 D5): el tema sigue al sistema.
- Valor real de `SUPPORT_EMAIL`, id de App Store y URLs de tienda → MOB-09.
- Recuperar contraseña desde el móvil: no existe en la web; el administrador la restablece (AUTH-05).
- Publicar la página `/eliminar-cuenta` en la landing: es contenido del proyecto de la landing, fuera
  de este repo. Esta spec fija su URL y su contenido mínimo, y el criterio 9 la verifica.
- Reporte de contenido de IA ofensivo (Google Play): llega con las pantallas que muestran IA (MOB-06/07).

## Criterios de aceptación

1. **Login.** Con credenciales correctas se llega a la bandeja. El refresh queda en
   `expo-secure-store` y el access token solo en memoria: no se usa AsyncStorage y no hay tokens en
   logs. El formulario valida con el esquema Zod compartido. Con credenciales inválidas se ve un error
   genérico y con `429`, «Demasiados intentos. Espera unos minutos.».
2. **Restauración.** Al reabrir la app, la sesión se restaura sin pedir credenciales mientras el
   refresh sea válido. Sin red, se ve un estado «Sin conexión» con «Reintentar» y la sesión no se
   pierde.
3. **Superadmin.** El `403` del login móvil muestra «Esta app es para usuarios de empresa.». Si un
   token restaurado no tiene `rol: 'admin'` con `tenantId`, se cierra la sesión.
4. **Acceso no disponible.** Con `402 SUBSCRIPTION_REQUIRED`, `subscriptionRequired: true` en
   `/auth/me`, usuario desactivado o eliminado, o `SESSION_REVOKED`, se muestra **solo** «Tu acceso no
   está disponible. Contacta al administrador de tu empresa.» con un único botón, «Cerrar sesión».
   Nunca se muestra el texto del servidor. Un refresh solamente vencido lleva al login, no a esta
   pantalla.
5. **Cero suscripción.** Ningún texto, aviso ni pantalla habla de suscripción, plan, pago o renovación,
   aunque esté vencida o por vencer. El lint anti-billing del móvil queda en verde y los textos nuevos
   están revisados contra M2/M3.
6. **Consentimiento de IA.** Antes de usar la bandeja por primera vez, el usuario ve qué datos se
   envían al proveedor de IA (mensajes de los contactos y datos de la conversación), a quién (Google
   Gemini) y para qué, y acepta. Se guarda en `ai_consents` con `acceptedAt` y `textVersion`. Con la
   versión vigente aceptada no se vuelve a pedir; si sube la versión, sí. Aceptar una versión distinta
   de la vigente → `409`.
7. **Solicitud de borrado.** Desde Ajustes, «Eliminar cuenta» pide confirmación y crea la solicitud.
   Repetirla es idempotente (`200` con la solicitud pendiente) y Ajustes muestra «Solicitud enviada el
   …». El usuario principal ve «Eres el usuario principal de tu empresa. Para eliminar tu cuenta
   escríbenos a {supportEmail}.» sin botón de solicitud, y la API le responde `403`.
8. **Atención del administrador.** La solicitud crea una notificación `account_deletion_request` para
   cada administrador activo y para el usuario principal del tenant (sin duplicar si coinciden).
   `/settings/users` lista las pendientes. «Descartar» la pasa a `dismissed`; eliminar al usuario con
   AUTH-05 la pasa a `completed`.
9. **Página pública y enlaces legales.** `GET /api/app/config` devuelve `accountDeletionUrl` y
   `privacyPolicyUrl`, y Ajustes muestra «Política de privacidad» y «Cómo se eliminan los datos», que
   abren esas URL. No aparecen si la variable no está configurada. `https://sofiapp.co/eliminar-cuenta`
   está publicada en la landing con el contenido mínimo de la sección siguiente, sin precios ni
   botones de compra. Esto último se verifica a mano antes de cerrar la spec, porque la landing vive
   fuera del repo.
10. **Versión mínima.** Si la versión instalada es menor que `minAppVersion` de su plataforma, se
    muestra solo «Actualiza la app» con un botón que abre la tienda. Si `/app/config` falla, la app
    continúa.
11. **Cerrar sesión** llama a `POST /api/auth/mobile/logout` (revoca la familia y da de baja el
    dispositivo), borra el refresh local y limpia la caché de Query. Sin red, igual se borra lo local y
    se vuelve al login.
12. **Accesibilidad y diseño.** Etiquetas de accesibilidad en controles sin texto, áreas táctiles de
    44×44 como mínimo, fuente dinámica, componentes de `react-native-reusables` y tokens semánticos en
    light y dark. Lo mismo en las piezas web (regla 7, shadcn/ui).
13. **Aislamiento multi-tenant.** Un consentimiento o una solicitud del tenant A no se lee, lista,
    descarta ni completa con un token de B. La notificación solo llega a usuarios del mismo tenant. El
    `tenantId` y el `userId` salen siempre del token (regla 2). Tests de aislamiento verdes;
    `pnpm --filter @sofiapp/api typecheck` y `test`, build y lint de la web y `typecheck lint test` del
    móvil en verde.

## Página de borrado en la landing (contenido mínimo)

`https://sofiapp.co/eliminar-cuenta`, para el equipo de la landing. Cubre Google Play (recurso web de
borrado), la Ley 1581 y la §4 de `02-movil.md`:

1. Se abre **sin iniciar sesión**. Es una página HTML normal: ni un PDF ni un formulario con login.
2. Nombra la app y el desarrollador **igual que en la ficha de la tienda** (SofiApp, PREICFES
   ESTUDIANDO).
3. **Pasos destacados:** abrir SofiApp → Ajustes → «Eliminar cuenta» → confirmar. **Alternativa sin
   la app:** escribir al correo de soporte desde el correo de la cuenta.
4. **Qué se borra:** el acceso a la cuenta y los datos personales del usuario (nombre y correo).
5. **Qué se conserva y por qué:** las conversaciones, los contactos, las notas y el historial de
   auditoría pertenecen a la empresa que contrató SofiApp. Ella es la responsable del tratamiento y
   SofiApp actúa como encargado.
6. **Plazo:** un administrador de la empresa atiende la solicitud en un máximo de 15 días hábiles
   (plazo de reclamos de la Ley 1581).
7. **Usuario principal:** no se elimina por esta vía; debe escribir a SofiApp.
8. **Sin precios, planes, botones de compra ni menú hacia la página de planes** (M2): la app y la
   ficha de la tienda la enlazan. La política de privacidad sigue la misma regla.

## Dependencias

- MOB-01 (login móvil, refresh, logout), MOB-02 (dispositivos; el logout los da de baja), MOB-03
  (`api-client`, `TokenStore`), MOB-04 (app Expo, tema, lint anti-billing). Todas en la rama `mobile`.
- AUTH-05 / ADR 0016 (borrado lógico, usuario principal, revocación), ADR 0025 (402) y ADR 0027.
- Rama `feat/MOB-05` desde `mobile`; PR hacia `mobile`.
- **Externa:** la página `/eliminar-cuenta` y la política de privacidad publicadas en la landing
  `sofiapp.co`, que es otro proyecto. Hoy (2026-12-10) `/eliminar-cuenta` y `/privacidad` responden 404.

## Preguntas abiertas

- Valor real de `SUPPORT_EMAIL` y de la URL / id de App Store (MOB-09).
- `LEGAL_PRIVACY_URL` apunta hoy por defecto a `landing-page-sofiapp-final.vercel.app/#terminos`, una sección de la landing comercial. Antes de publicar en las tiendas, la política debería tener su propia URL en `sofiapp.co`, sin precios (M2), y la variable se actualiza sin tocar código.
- ¿«Descartar» una solicitud debe avisarle al usuario? En esta spec no se le avisa.
