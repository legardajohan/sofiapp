# 07 — App móvil (React Native + Expo): hoja de ruta de SPECs

> Fase 4 (`docs/product.md` §7). Este documento ordena por dependencia las specs para construir
> `apps/mobile`. **No redefine reglas:** manda el `CLAUDE.md` raíz, y las restricciones de App Store
> y Google Play viven en `docs/plans/02-movil.md` (decisiones M1–M7), que este plan aplica sin
> repetirlas. La facturación es la de los planes `01`, `03` y `04` (Wompi), que este plan no toca.
> Revisión hecha sobre `develop` (merge `1f2ec0e`, HU-BILL-09), 2026-12-03. **Actualizado el
> 2026-12-07** al traer `develop` (merge `46c3a0c`): el ADR 0025 (pago primero, HU-BILL-10/11) bloquea
> con `402 SUBSCRIPTION_REQUIRED` a la empresa sin plan, con plan vencido o suspendida; eso cierra D14
> y cambia D7 (ver la enmienda del ADR 0027). Este plan se numeraba `05` y su ADR `0025`.

**Estado:** borrador

---

## 1. Objetivo y límites

Una app nativa en `apps/mobile` (Expo) para que los usuarios de una empresa atiendan la bandeja de
WhatsApp desde el celular: conversaciones en vivo, respuesta con texto y archivos, notas de voz,
plantillas, asignación y traspaso, etiquetas, etapa del lead y notificaciones push. Comparte con la
web los tipos, los esquemas Zod, la lógica pura y el acceso al API, pero **no** los componentes
visuales. Una sola app pública y gratuita para todas las empresas: el token decide la empresa.

**Fuera:**

- **Todo lo de facturación** (M1–M3 de `02-movil.md`): planes, precios, estado de la suscripción,
  pago, facturas, avisos de vencimiento y cualquier llamado a pagar. Esos avisos ya viven en la web
  (banner de HU-BILL-09, solo para el usuario principal).
- Compras dentro de la app (IAP / Google Play Billing).
- Ciclo de impago: gracia, suspensión automática y paywall (plan 01 «Fuera», plan 03 D7, plan 04
  «Fuera»). Recordatorios de cobro por correo o WhatsApp (plan 01 «Fuera»).
- Funciones que quedan solo en la web: editor de flujos, crear campañas, WhatsApp y Embedded
  Signup, plantillas, base de conocimiento, comportamiento, prueba y transferencia del Asistente IA,
  horarios de envío, fuentes y contexto, y el panel de superadmin. *(Actualizado el 2026-12-11, ADR
  0027 «Enmienda 2»: gestión de usuarios, reportes, campañas en seguimiento y Asistente IA › Reportes
  entran al móvil, §5.2.)*
- Login del superadmin en el móvil.
- Distribución privada (Custom App, Managed Google Play), APK fuera de la tienda y PWA.

---

## 2. Estado actual del repo (verificado en `develop`)

| Tema | Estado | Archivo | Consecuencia para el móvil |
|---|---|---|---|
| Autenticación | Solo lee el token de la cookie; el Bearer del ADR 0002 no existe | `apps/backend/src/middlewares/authenticate-jwt.middleware.ts:15` | El móvil no puede autenticarse |
| Refresh | No existe; `auth.routes.ts` solo tiene login, me, logout y cambio de contraseña. El token dura 8 h | `apps/backend/src/features/auth/auth.routes.ts` | Habría que volver a entrar cada jornada |
| Tiempo real | El handshake de Socket.IO lee solo la cookie | `apps/backend/src/realtime/socket.gateway.ts:45` | Sin mensajes en vivo |
| Push | No hay modelo de dispositivos ni proveedor de push | `apps/backend/src/features/notification` | Con la app en segundo plano el asesor no se entera |
| Empresa suspendida | `requireActiveTenant` no está montado, bloquearía también a `prueba` y responde sin código de error. El login no mira el estado de la empresa | `apps/backend/src/middlewares/require-active-tenant.middleware.ts:5`, `auth.service.ts` | Una suspensión manual del superadmin no bloquea nada, ni en web ni en móvil |
| Facturación | Wompi en producción de código: suscripción `sin_plan \| activa \| vencida`, pagos, facturas. Rutas `/api/billing/*` solo para el usuario principal y sin `requireActiveTenant` (D7, plan 01) | `apps/backend/src/features/billing`, `invoicing` | El móvil no las consume (M1, M7) |
| Aviso de pago | Banner en el app shell web con «Ver planes», umbral de 7 días | HU-BILL-09 | Es el canal para pedir el pago; el móvil no lo replica |
| Código compartido | `@sofiapp/shared` es pequeño; 44 archivos de API/tipos y 83 hooks viven en la web | `packages/shared`, `apps/frontend/src` | Hay que extraer lógica por feature |
| Media | URL firmadas (`GET /api/media/:id`); ffmpeg ya acepta AAC/mp4 (ADR 0009) | — | Imágenes, audios y notas de voz funcionan sin cambios |

---

## 3. Decisiones de base

| # | Decisión |
|---|---|
| D1 | **Expo** (último SDK estable al abrir MOB-04, Nueva Arquitectura, `expo-router`, dev builds). `docs/architecture.md` ya no fija versiones (ADR 0027). Se descartan: reescribir la web en Expo, Capacitor (no es nativo, peor chat y push) y RN sin Expo. |
| D2 | **Compartir lógica, no interfaz.** Paquetes `packages/shared` (tipos, esquemas Zod, enums), `packages/core` (lógica pura sin DOM) y `packages/api-client` (funciones del API y hooks de TanStack Query). La extracción es **por feature y bajo demanda**: cada hook se mueve cuando el móvil lo necesita, no todos de golpe. |
| D3 | **Transporte inyectable** en `api-client` (`HttpTransport`): la web usa cookie + CSRF; el móvil, access token Bearer en memoria + refresh token en `expo-secure-store`. |
| D4 | **Login móvil separado** (`POST /api/auth/mobile/login`): devuelve tokens en el cuerpo. `/api/auth/login` de la web no cambia y sigue entregando solo cookie, para no exponer el token a un XSS. |
| D5 | **Refresh rotativo por dispositivo** con detección de reutilización (reusar un refresh ya usado revoca la familia). Cada refresh revalida usuario activo/no eliminado en un punto único. La empresa no habilitada no bloquea el refresh (como no bloquea el login web): la bloquea el 402 de cada ruta (ADR 0025). La revocación del ADR 0016 alcanza también los refresh tokens. |
| D6 | **Cero facturación en el móvil** (M1–M3). Ni pantallas, ni hooks, ni llamadas a `/api/billing/*`, ni textos de precio o plan. Se comprueba en CI. `packages/core` y `api-client` no exportan nada de billing al bundle móvil. |
| D7 | **Único mensaje de acceso** (M3): ante empresa suspendida, usuario desactivado o sesión revocada, el móvil muestra *«Tu acceso no está disponible. Contacta al administrador de tu empresa.»* y solo ofrece «Cerrar sesión». Sin enlaces, sin precios, sin «web». Una suscripción `vencida` **no** cambia nada en el móvil (no bloquea, plan 03 D7). |
| D8 | **Push mínimo**: payload con tipo de evento e IDs, sin texto del mensaje ni datos del contacto (ADR 0006, Ley 1581). Nunca push de cobro (M2, §5.4 de `02-movil.md`). El proveedor va detrás de `IPushProvider`; si se usa Expo Push Service (un tercero), el payload sin datos personales es obligatorio. |
| D9 | **Usuarios**: todos los roles de empresa (`rol: 'admin'` con `rolEmpresa` administrador, coordinador o asesor), por el ADR 0018. El superadmin no entra. **Decidido el 2026-12-03.** Resuelve la pregunta §7.2 de `02-movil.md`. |
| D10 | **Clientes viejos conviven**: el backend expone una versión mínima (`minAppVersion`) por plataforma y los cambios del API para el móvil son retrocompatibles. |
| D11 | **Envíos idempotentes**: `POST` de mensajes acepta `Idempotency-Key` (clave del cliente, con alcance por empresa y usuario) para que un reintento por red inestable no duplique un WhatsApp. |
| D12 | **Idioma (regla 8)**: código, colecciones, campos, rutas, claves JSON, comentarios y tests en inglés; textos de UI, `message` de `AppError` y documentación en español. |
| D13 | **Diseño**: NativeWind con los tokens HSL de `apps/frontend/src/index.css` (light y dark) y `react-native-reusables` como equivalente de shadcn. Reglas en `apps/mobile/CLAUDE.md`. |
| D14 | **El bloqueo de empresa no habilitada no es parte de la ruta móvil.** Lo resolvió la plataforma (ADR 0025, HU-BILL-10): `402 { code: 'SUBSCRIPTION_REQUIRED' }` para sin plan, plan vencido o suspendida, y `subscriptionRequired` en `/auth/me`. El móvil lo traduce al mensaje de D7; las rutas de empresa nuevas de la ruta llevan `requireCurrentSubscription`. *(Actualizada el 2026-12-07; el contrato `TENANT_SUSPENDED` previsto se retiró sin emitirse.)* |

---

## 4. Ruta de SPECs (orden de dependencia)

| Orden | ID | Tipo | Título | Depende de |
|---|---|---|---|---|
| 0 | **ADR-0027** | docs | Estrategia móvil y `apps/mobile/CLAUDE.md` | — |
| 1 | **MOB-01** | `/sdd-spec` | Autenticación móvil: Bearer, login móvil, refresh rotativo y revocación | ADR-0027 |
| 2 | **MOB-02** | `/sdd-spec` | Socket con Bearer y registro de dispositivos para push | MOB-01 |
| 3 | **MOB-03** | `/sdd-spec` | Paquetes `core` y `api-client` con transporte inyectable | ADR-0027 |
| 4 | **MOB-04** | `/sdd-spec-quick` | App Expo en el monorepo con tema compartido y control anti-billing en CI | MOB-03 |
| 5 | **MOB-05** | `/sdd-spec` | Login, sesión segura, acceso, consentimiento de IA y borrado de cuenta | MOB-01, MOB-04 |
| 6 | **MOB-06** | `/sdd-spec-quick` | Bandeja e hilo en lectura con tiempo real | MOB-02, MOB-05 |
| 7 | **MOB-07** | `/sdd-spec` | Envío de mensajes, archivos, voz y plantillas; acciones de la conversación (implementado, `docs/specs/MOB-07-envio-acciones-movil/`) | MOB-06 |
| 8 | **MOB-08** | `/sdd-spec` | Notificaciones push de extremo a extremo y observabilidad (implementado, `docs/specs/MOB-08-push-observabilidad/`) | MOB-02, MOB-07 |
| 9 | **MOB-10** | `/sdd-spec` | Navegación por pestañas y roles, campana de notificaciones, latido de actividad y Ajustes (implementado, `docs/specs/MOB-10-navegacion-campana-ajustes/`) | MOB-08 |
| 10 | **MOB-11** | `/sdd-spec` | Conversación completa: Sofi on/off, intención y semáforo, banners, reintentar media | MOB-10 |
| 11 | **MOB-12** | `/sdd-spec` | Ficha de contacto: datos, datos sensibles, extracción y resumen con IA, notas-pendiente, historial | MOB-11 |
| 12 | **MOB-13** | `/sdd-spec` | Organizador y recordatorios (con push de vencimiento) | MOB-12 |
| 13 | **MOB-14** | `/sdd-spec` | Leads y Embudo (columnas deslizables) | MOB-10 |
| 14 | **MOB-15** | `/sdd-spec-quick` | Etapas del embudo y Etiquetas | MOB-14 |
| 15 | **MOB-16** | `/sdd-spec-quick` | Campañas: seguir y controlar | MOB-10 |
| 16 | **MOB-17** | `/sdd-spec` | Reportes: productividad, escalamiento, productos y horas pico | MOB-10 |
| 17 | **MOB-18** | `/sdd-spec` | Usuarios: panel completo y solicitudes de borrado | MOB-10 |
| 18 | **MOB-19** | `/sdd-spec-quick` | Asistente IA › Reportes en el móvil | MOB-10 |
| 19 | **MOB-09** | `/sdd-spec-quick` | Publicación en tiendas, EAS y actualizaciones OTA, con todo lo anterior. La parte de iOS pasó a MOB-22 | MOB-08, MOB-10…MOB-19 |
| — | **MOB-21** | `/sdd-spec-quick` | Build de iOS Simulator para Appetize y vinculación permanente con Expo | MOB-04 |
| — | **MOB-22** | `/sdd-spec-quick` | Publicación en iOS: TestFlight y App Store | MOB-21 |

**Segunda ola (2026-12-11, ADR 0027 «Enmienda 2»).** MOB-10 a MOB-19 llevan al móvil la operación
diaria y parte de la gestión (§5.2). La publicación (MOB-09) se movió al final: la primera versión en
tiendas sale con todo. MOB-14 a MOB-19 solo dependen de MOB-10 y pueden reordenarse.

**Fuera de la ruta (D14):** el bloqueo de empresa no habilitada ya existe (ADR 0025, HU-BILL-10). La
§5.1 queda como registro de la propuesta original, superada.

Ramas apiladas: MOB-01 parte de `develop` y cada spec siguiente de la rama de la anterior. MOB-03
puede trabajarse en paralelo a MOB-01 y MOB-02 si se apila después. Fusión a `develop` en orden, con
merge commit. Cada spec se cierra con `typecheck` y tests de aislamiento en verde.

Fuera de esta ruta, pero recomendado tramitar **ya**: cuentas de desarrollador como organización con
D-U-N-S (M6), porque puede tardar semanas.

---

## 5. Alcance por SPEC

Cada historia lleva: historia, objetivo técnico, criterios de aceptación, tareas, componentes y
servicios, consideraciones, pruebas y dependencias.

---

## ADR-0027 — Estrategia móvil y reglas de `apps/mobile`
**Historia:** Como equipo de desarrollo quiero la decisión de arquitectura móvil registrada y las
reglas de `apps/mobile` escritas para que todas las specs de la ruta sigan el mismo criterio.

**Objetivo técnico.** Redactar `docs/adr/0027-estrategia-movil.md` con D1–D14 y las opciones
descartadas. Crear `apps/mobile/CLAUDE.md` con las reglas de diseño (equivalente a la regla 7 para
móvil), la prohibición de billing (M1–M3) y la guía de extracción a `api-client`. Ajustar la
documentación raíz.

### Criterios de aceptación
- Existe el ADR 0027 en estado «Aceptado», enlazado desde `docs/adr/README.md`.
- `docs/architecture.md` ya no fija «RN 0.76 / Expo 52» y describe `packages/core` y
  `packages/api-client`.
- El `CLAUDE.md` raíz y `02-movil.md` dicen lo mismo sobre la audiencia: todos los roles de empresa
  (D9; hoy dicen «para los asesores» y «para los admin»), y el `CLAUDE.md` enlaza
  `apps/mobile/CLAUDE.md`.
- La constante `TENANT_SUSPENDED` queda definida en `packages/shared` como contrato (D14), aunque el
  backend todavía no la emita.
- Este plan vive en `docs/plans/07-app-movil.md` y está en el índice de `docs/plans/README.md`.
- `apps/mobile/CLAUDE.md` exige `react-native-reusables`, tokens light/dark, el mensaje único de
  D7 y cero billing.

### Tareas
- Redactar el ADR 0027 (contexto, opciones, decisión, consecuencias).
- Crear `apps/mobile/CLAUDE.md`.
- Actualizar `docs/architecture.md`, el `CLAUDE.md` raíz, `docs/adr/README.md` y
  `docs/plans/README.md`.
- Corregir la audiencia en `CLAUDE.md` y `02-movil.md` (D9) y cerrar su pregunta §7.2.
- Definir `TENANT_SUSPENDED` en `packages/shared`.

### Consideraciones
- Solo documentación, salvo la constante `TENANT_SUSPENDED` en `packages/shared`.
- No repetir las reglas de tiendas: enlazar `02-movil.md`.

### Dependencias
Ninguna.

---

## 5.1 Bloqueo efectivo de empresa suspendida (superado)

> **Superado el 2026-12-07** por el ADR 0025 (pago primero) y HU-BILL-10: la empresa suspendida, sin
> plan o con plan vencido recibe `402 SUBSCRIPTION_REQUIRED`, no `403 TENANT_SUSPENDED`. La sigla
> HU-SAAS-06 que usaba esta sección la tomó otra historia («alta sin plan»). Se conserva solo como
> registro.

> **Pendiente, a cargo del equipo de la pasarela (D14).** No es una historia móvil: hoy la suspensión
> tampoco bloquea la web. Se deja aquí el alcance propuesto como insumo para su plan. Cuando se
> implemente, el móvil ya la reconoce (MOB-03, MOB-05) y el refresh de MOB-01 debe sumar la
> verificación de empresa suspendida.

**Historia:** Como superadministrador quiero que suspender una empresa bloquee de verdad el acceso de
sus usuarios en la web, el móvil y el tiempo real para poder detener un fraude o un incumplimiento.

**Objetivo técnico.** Reescribir `requireActiveTenant` para que bloquee **solo** `suspendido` (no
`prueba`) con `AppError(…, 403)` y código `TENANT_SUSPENDED`, montarlo en las rutas con tenant
excepto billing e invoicing (D7, plan 01), y aplicar la misma verificación en el login y en el
handshake del socket. Una caché corta evita consultar Mongo en cada request.

> No es un paywall: una suscripción `vencida` sigue sin bloquear (plan 03 D7, plan 04 «Fuera»).
> Solo hace efectiva la suspensión manual que ya existe.

### Criterios de aceptación
- Empresas `prueba` y `activo` operan igual que hoy, tengan la suscripción `sin_plan`, `activa` o
  `vencida`.
- Con la empresa `suspendido`, toda ruta con tenant responde `403 { code: 'TENANT_SUSPENDED' }`,
  también el login de sus usuarios.
- `/api/billing/*` (incluye las facturas de `invoice.routes.ts`) sigue accesible para el usuario principal de una empresa
  suspendida (puede pagar, plan 03 D5).
- El handshake del socket de una empresa suspendida se rechaza con el mismo código, y los sockets
  abiertos se desconectan al suspender.
- La web muestra la pantalla de acceso no disponible al recibir `TENANT_SUSPENDED`.
- El webhook de Meta sigue guardando los mensajes entrantes de una empresa suspendida (pendiente de
  decidir si se cortan IA y flujos, §7).

### Tareas
- ~~Constante `TENANT_SUSPENDED` y tipo del error en `packages/shared`.~~ Ya disponible
  (`packages/shared/src/access-errors.ts`, entregada en ADR-0027); solo hay que emitirla.
- Servicio `tenantAccess.check(tenantId)` con caché en memoria (≤ 30 s) e invalidación al cambiar el
  estado desde el panel de superadmin.
- Reescribir y montar `requireActiveTenant` después de `authenticateJWT` / `requireTenant`.
- Verificación en `auth.service.ts` (login).
- Middleware de handshake en `socket.gateway.ts` y desconexión del room del tenant al suspender.
- Interceptor en el `apiClient` web y pantalla de acceso no disponible (regla 7).
- Documentar el código en `docs/api-contract.md`.

### Componentes y servicios
`requireActiveTenant`, `tenantAccess`, `auth.service`, `socket.gateway`, `tenant.service`
(suspender/reactivar), `apiClient` web.

### Consideraciones
- Multi-tenant: el estado se lee por el `tenantId` del token.
- El mensaje de la web puede ser el mismo de D7; sin enlaces de pago en el error (§5.3 de
  `02-movil.md`).
- Regla 8: nombres nuevos en inglés; el campo legado `estado` se lee solo en el borde.

### Pruebas
- Por estado de tenant (`prueba`, `activo`, `suspendido`) × estado de suscripción.
- Rutas de billing accesibles con empresa suspendida.
- Socket rechazado y desconexión al suspender.
- Aislamiento: suspender A no afecta a B.

### Dependencias
Ninguna con la ruta móvil. La decide el equipo de la pasarela (§7).

---

## MOB-01 — Autenticación móvil: Bearer, refresh rotativo y revocación
**Historia:** Como usuario de una empresa quiero iniciar sesión una vez en el móvil y mantener la
sesión de forma segura para no tener que volver a entrar cada jornada.

**Objetivo técnico.** `POST /api/auth/mobile/login`, `/refresh` y `/logout`; access token corto y
refresh rotativo por dispositivo en la colección `refresh_tokens` (scoped). `authenticateJWT` acepta
`Authorization: Bearer` además de la cookie y el CSRF no aplica a peticiones con Bearer. Se actualiza
el ADR 0002.

### Criterios de aceptación
- `/api/auth/login` de la web no cambia: solo cookie.
- `/api/auth/mobile/login` devuelve `{ accessToken, refreshToken, user }`; el superadmin recibe 403.
- Las rutas protegidas aceptan Bearer; Bearer sin CSRF pasa; cookie sin CSRF sigue fallando.
- Cada refresh entrega un par nuevo e invalida el anterior; reusar un refresh usado revoca la familia.
- El refresh falla con usuario inactivo/eliminado o sesión revocada (ADR 0016). La empresa no
  habilitada no lo bloquea: la bloquea el 402 de cada ruta (ADR 0025, D14).
- `/api/auth/mobile/logout` y la revocación de sesiones invalidan los refresh tokens del usuario.

### Tareas
- Modelo `RefreshToken` (scoped): `userId`, `deviceId`, `family`, `tokenHash` (SHA-256),
  `expiresAt`, `usedAt`, `revokedAt`.
- Servicio de emisión, rotación y detección de reutilización.
- Modificar `authenticate-jwt.middleware.ts:15` (Bearer o cookie) y el middleware CSRF.
- Rutas con Zod y controllers delgados.
- Integrar con `session.service` (revocación del ADR 0016).
- Revisar la clave del rate limit del login: con CGNAT de operadores móviles muchos usuarios comparten
  IP.
- Actualizar ADR 0002 y `docs/api-contract.md`.

### Componentes y servicios
`auth` feature, `authenticateJWT`, CSRF, `session.service`, `rate-limit.middleware`.

### Consideraciones
- Access token ~15 min, refresh ~30 días (valores por env).
- Nunca guardar el refresh en claro ni loguearlo (HT-PAY-05: redacción de logs).
- Dejar el refresh con un punto único de validación de acceso.

### Pruebas
- Rotación, reutilización, expiración y revocación.
- CSRF con Bearer y con cookie.
- Aislamiento: un refresh de A no sirve en B.

### Dependencias
ADR-0027.

---

## MOB-02 — Socket con Bearer y registro de dispositivos para push
**Historia:** Como usuario móvil quiero recibir mensajes en vivo con la app abierta y que mi
dispositivo quede registrado para recibir avisos cuando esté cerrada.

**Objetivo técnico.** El gateway de Socket.IO acepta `handshake.auth.token` además de la cookie.
Colección `device_tokens` (scoped) con alta y baja, e `IPushProvider` invocado por el worker en una
cola `push` junto a `publishRealtime`.

### Criterios de aceptación
- Un socket con token válido en `handshake.auth.token` entra solo a los rooms de su empresa; sin token
  o con token inválido se rechaza.
- `POST /api/devices` registra o actualiza el dispositivo; `DELETE /api/devices/:id` lo da de baja.
- Logout, revocación o eliminación del usuario borran sus `device_tokens`.
- El worker envía push a los destinatarios sin frenar el tiempo real; los tokens inválidos que
  reporta el proveedor se eliminan.
- El payload solo lleva tipo de evento e IDs (D8). Empresas suspendidas no reciben push.

### Tareas
- Modificar `socket.gateway.ts:45`.
- Modelo `DeviceToken` (scoped): `userId`, `platform`, `token`, `appVersion`, `lastSeenAt`.
- Feature `devices` (6 archivos) con `findScoped` / `createScoped`.
- `IPushProvider` + implementación; cola BullMQ `push` con reintentos.
- Engancharlo en nuevo mensaje, asignación, traspaso y notificaciones.
- Limpieza de tokens en logout, revocación y eliminación.

### Componentes y servicios
`socket.gateway`, `devices`, `notification`, worker BullMQ, `IPushProvider`.

### Consideraciones
- Elegir Expo Push Service o FCM/APNs directo en la spec (tercero que procesa datos, Ley 1581).
- Nunca eventos de billing por push.

### Pruebas
- Handshake con y sin token; rooms por empresa.
- Aislamiento de dispositivos y envíos entre empresas.

### Dependencias
MOB-01.

---

## MOB-03 — Paquetes `core` y `api-client` con transporte inyectable
**Historia:** Como equipo de desarrollo quiero la lógica y el acceso al API en paquetes compartidos
para escribir una sola vez lo que usan la web y el móvil.

**Objetivo técnico.** Crear `packages/core` y `packages/api-client` con `HttpTransport` y dos
implementaciones (`CookieCsrfTransport`, `BearerTransport` con `TokenStore` inyectable). Migrar solo
auth, sesión y roles; el resto se extrae en MOB-06 y MOB-07.

### Criterios de aceptación
- Ambos paquetes compilan sin dependencias de DOM ni de React Native.
- La web usa `api-client` para auth y sesión sin cambio de comportamiento.
- El transporte Bearer renueva una sola vez ante varios 401 simultáneos y reintenta lo pendiente.
- El 402 `SUBSCRIPTION_REQUIRED` y la sesión revocada se emiten como un evento que cada app traduce a su pantalla.
- Ningún módulo de billing se exporta desde `core` ni `api-client` (D6).
- Web y móvil usan la misma versión de React.

### Tareas
- `package.json`, `tsconfig`, exports y tareas de Turborepo.
- Mover a `core`: `lib/roles.ts`, formato, moneda, agenda y grupos de usuarios, con sus tests.
- Implementar los dos transportes.
- Mover a `shared` los esquemas Zod de auth y sesión.
- Migrar la web en auth y sesión; guía de extracción en `apps/mobile/CLAUDE.md`.

### Componentes y servicios
`packages/shared`, `packages/core`, `packages/api-client`, `apps/frontend/src/api`.

### Consideraciones
- Regla 8: los paquetes nuevos en inglés; los campos legados solo en el borde.
- Sin `any`; tipos de retorno explícitos.

### Pruebas
- Transporte: refresh concurrente, reintento, suspensión.
- Build y lint de la web sin regresiones.

### Dependencias
ADR-0027 (MOB-01 para probar el Bearer de punta a punta).

---

## MOB-04 — App Expo en el monorepo con tema compartido
**Historia:** Como equipo de desarrollo quiero la app Expo integrada al monorepo con el sistema de
diseño del proyecto para construir pantallas consistentes con la web.

**Objetivo técnico.** Crear `apps/mobile` (`@sofiapp/mobile`) con Expo, `expo-router` y dev builds;
Metro configurado para pnpm; NativeWind con los tokens de la web; `react-native-reusables`; y el
control de CI que prohíbe billing en `apps/mobile` (§5.1 de `02-movil.md`).

### Criterios de aceptación
- La app arranca en iOS y Android (dev build) e importa `shared`, `core` y `api-client`.
- Una pantalla de muestra cambia entre light y dark según el sistema.
- `typecheck`, `lint` y `test` de la app corren en Turborepo y CI.
- CI falla si `apps/mobile/src` contiene `billing`, `wompi`, `/api/billing` o textos de precio.

### Tareas
- Scaffold; `app.config.ts` con variantes dev, staging y prod (bundle IDs distintos).
- `metro.config.js` para monorepo; `node-linker=hoisted` solo si hace falta.
- NativeWind y mapeo de tokens; componentes base de `react-native-reusables`.
- Jest + RNTL, ESLint compartido, regla o script anti-billing.
- `EXPO_PUBLIC_API_URL` por variante.

### Consideraciones
- Validar pronto el riesgo pnpm + Metro.

### Pruebas
- Render y tema; el script anti-billing falla con un caso de prueba.

### Dependencias
MOB-03.

---

## MOB-05 — Login, sesión segura, acceso, consentimiento de IA y borrado de cuenta
**Historia:** Como usuario de una empresa quiero entrar al móvil con mis credenciales, mantener la
sesión y entender cuándo no tengo acceso, para trabajar sin interrupciones.

**Objetivo técnico.** Pantallas de login y restauración de sesión con `BearerTransport` y
`expo-secure-store`; layouts protegidos en `expo-router`; pantalla única de acceso no disponible
(D7); verificación de `minAppVersion`; aviso y consentimiento de IA (Apple 5.1.2); y solicitud de
borrado de cuenta desde la app y desde una URL web pública (checklist de `02-movil.md` §4).

### Criterios de aceptación
- Login correcto lleva a la bandeja; refresh en `expo-secure-store`, access token solo en memoria.
- Al reabrir la app la sesión se restaura sin pedir credenciales mientras el refresh sea válido.
- El superadmin no puede entrar.
- Con empresa no habilitada (402 `SUBSCRIPTION_REQUIRED` o `subscriptionRequired` en `/auth/me`),
  usuario desactivado o sesión revocada se muestra *«Tu acceso no está disponible. Contacta al
  administrador de tu empresa.»* con solo «Cerrar sesión», nunca el texto del 402.
- **No hay ningún texto, aviso ni pantalla sobre la suscripción**: una suscripción por vencer no
  muestra nada, y una vencida solo lleva al mensaje de acceso anterior.
- Antes de usar la bandeja por primera vez, el usuario ve qué datos se envían al proveedor de IA y
  acepta; la aceptación queda guardada con fecha y versión del texto.
- Desde Ajustes se puede solicitar el borrado de la cuenta; el usuario principal no se borra por esta
  vía (AUTH-05) y se le indica contactar a SofiApp.
- Si la versión instalada es menor que `minAppVersion` se pide actualizar desde la tienda.
- Cerrar sesión borra el refresh local, da de baja el dispositivo y llama a logout.

### Tareas
- Pantalla de login con esquema Zod compartido.
- `SecureTokenStore`, store de sesión (Zustand) y `useMe`.
- Layouts protegidos por rol; `AccessUnavailableScreen`.
- Backend: `GET /api/app/config` con `minAppVersion` por plataforma.
- Backend: registro de aceptación de IA (`ai_consents` scoped o campo en `User`).
- Backend: solicitud de borrado (`POST /api/account/deletion-request`) que notifica al
  administrador y la página web pública equivalente.
- Textos revisados contra M2/M3.

### Componentes y servicios
`apps/mobile/app/(auth)` y `(app)`, `api-client`, `expo-secure-store`, `expo-application`,
`/api/auth/mobile/*`, `/api/auth/me`, `users` (borrado, ADR 0016).

### Consideraciones
- Accesibilidad y light/dark.
- Qué pasa con los datos al borrar (pregunta abierta de `02-movil.md` §7.1).

### Pruebas
- RNTL: login, restauración, acceso no disponible, consentimiento, versión mínima.
- Maestro: login → bandeja → logout.
- Backend: aislamiento de consentimientos y solicitudes de borrado.

### Dependencias
MOB-01, MOB-04.

---

## MOB-06 — Bandeja e hilo en lectura con tiempo real
**Historia:** Como asesor quiero ver mis conversaciones y sus mensajes en el móvil actualizados en
vivo para atender a los clientes desde cualquier lugar.

**Objetivo técnico.** Extraer a `api-client` los hooks de bandeja y mensajes, migrando la web a
ellos; pantallas con FlashList; Socket.IO con token y reconexión; `focusManager` ↔ `AppState` y
`onlineManager` ↔ NetInfo.

### Criterios de aceptación
- La bandeja muestra lo que el backend devuelve al usuario, con filtros y paginación. Hoy todo
  usuario de empresa ve todo el tenant (la visibilidad por equipo se canceló en AUTH-06); el móvil
  solo cambia la vista inicial: «Mías» para el asesor, «Todas» para los demás (spec MOB-06 D1).
- El hilo muestra texto, imagen, video, documento y nota de voz con URL firmadas.
- Un mensaje nuevo aparece en vivo; al volver a primer plano se refresca todo.
- Sin red se muestra un estado offline claro.
- Desplazarse por 1.000 mensajes se mantiene fluido en un equipo de gama media.

### Tareas
- Extraer `useConversations`, `useMessages`, filtros y tipos; migrar la web.
- Cliente Socket.IO móvil con renovación de token.
- Burbujas por tipo de media (`expo-image`, `expo-audio`, `expo-video`); estados vacío, carga, error.

### Pruebas
- Hooks compartidos, RNTL de listas; Maestro: abrir conversación.

### Dependencias
MOB-02, MOB-05.

---

## MOB-07 — Envío de mensajes y acciones de la conversación
**Historia:** Como asesor quiero responder desde el móvil con texto, archivos, notas de voz y
plantillas, y gestionar la conversación, para atender sin depender del computador.

**Objetivo técnico.** `Idempotency-Key` en el backend para el envío (D11); extracción de los hooks de
envío, asignación, etiquetas y etapa; compositor móvil con `expo-image-picker`,
`expo-document-picker` y grabación AAC con `expo-audio`; mecanismo para reportar contenido de IA
(Google Play).

### Criterios de aceptación
- Se envían texto, imagen, video, documento y nota de voz con estado «enviando» → confirmado.
- Un reintento con la misma `Idempotency-Key` produce un solo mensaje en WhatsApp.
- Con la ventana de 24 h cerrada solo se permiten plantillas HSM con sus variables.
- Se puede asignar, traspasar (destinos de AUTH-06), editar etiquetas y cambiar la etapa del lead con
  un selector.
- Un mensaje generado por la IA se puede reportar como ofensivo o incorrecto, y el reporte queda
  registrado para el administrador.
- Límites de tamaño y tipo de archivo iguales a los de la web, avisados antes de enviar.

### Tareas
- Backend: idempotencia en Redis (clave + `tenantId` + `userId`, TTL).
- Backend: `POST /api/messages/:id/report` (scoped) si no existe un mecanismo equivalente.
- Extraer hooks de `message`, `handoff`, `tags` y `lead`.
- Compositor, adjuntos, grabadora con permisos justificados; selector de plantillas.
- Cola local de envíos pendientes sin red.

### Pruebas
- Idempotencia y aislamiento de claves; aislamiento de reportes.
- RNTL del compositor; Maestro: enviar texto y nota de voz.

### Dependencias
MOB-06.

---

## MOB-08 — Notificaciones push de extremo a extremo y observabilidad

> Implementado: el diseño final (canales, badge, intención pendiente, `USAGE_LIMIT`, Sentry) está en
> `docs/specs/MOB-08-push-observabilidad/` y `docs/integrations/push.md`.
**Historia:** Como asesor quiero recibir un aviso cuando me llega un mensaje o me asignan una
conversación con la app cerrada, y abrir directo esa conversación, para no perder clientes.

**Objetivo técnico.** `expo-notifications` con el registro de MOB-02; deep links de `expo-router`
desde el push; refresco al abrir; Sentry con limpieza de datos personales.

### Criterios de aceptación
- El permiso de notificaciones se pide con contexto, no en el primer arranque.
- Con la app en segundo plano llega un aviso genérico («Nuevo mensaje de un contacto») sin contenido
  sensible en la pantalla bloqueada.
- Tocar el push abre la conversación tras validar la sesión; la bandeja se vuelve a pedir al servidor.
- Ningún push habla de pagos, planes o renovación, ni abre rutas de billing.
- Los errores de JS y nativos llegan a Sentry sin datos personales.

### Tareas
- Permisos, canales de Android, categorías de iOS, badge de no leídos.
- Manejadores de push recibido y tocado; deep link `/conversations/[id]`.
- `@sentry/react-native` con source maps en EAS.
- Backend: `code: 'USAGE_LIMIT'` en el `429` de límite de uso, y el móvil lo muestra con un texto
  neutro sin mencionar el plan (§5.2, «Transversal»).

### Pruebas
- Dispositivos reales iOS y Android; Maestro para el deep link.

### Dependencias
MOB-02, MOB-07.

---

## MOB-09 — Publicación en tiendas, EAS y actualizaciones OTA

> **Reparto con MOB-22 (2026-12-27).** La publicación en iOS (perfil `production` y `submit` de EAS,
> firma, APNs, TestFlight, ficha y App Privacy de App Store), la alineación de dependencias con el SDK,
> los textos legales, el soporte, la página de eliminación y la cuenta demo pasaron a MOB-22
> (`docs/specs/MOB-22-publicacion-ios/spec.md`). MOB-09 conserva Google Play, EAS Update/OTA y
> `runtimeVersion`, y los builds firmados desde CI; reutiliza lo que deja MOB-22.
**Historia:** Como dueño del producto quiero publicar la app en App Store y Google Play y corregir
errores sin esperar revisiones para entregar el móvil a todas las empresas.

**Objetivo técnico.** Perfiles de EAS Build y Submit, canales de EAS Update ligados a
`runtimeVersion`, fichas de tienda y el checklist completo de `02-movil.md` §4, re-verificando las
políticas a la fecha de envío.

### Criterios de aceptación
- Builds firmados de producción desde CI para iOS y Android.
- Una corrección de JS por EAS Update llega solo a binarios con `runtimeVersion` compatible, y nunca
  agrega funciones ni billing (límite de OTA de Apple).
- Cuenta demo activa durante toda la revisión, con datos ficticios.
- Notas al revisor: CRM B2B contratado fuera de la app, sin compras.
- Checklist de `02-movil.md` §4 completo: privacidad, App Privacy y privacy manifest, Data Safety,
  borrado de cuenta, uso de IA, permisos, soporte y target API level.
- Política de pagos de Apple (3.1.1, 3.1.3) y Google Play revisada y fechada en `02-movil.md`.

### Tareas
- `eas.json`; credenciales de Apple y Google como organización (M6); APNs y FCM.
- Estrategia de `runtimeVersion` y actualización de `minAppVersion` al publicar cambios nativos.
- Capturas, textos, íconos, categoría y nombre comercial (`02-movil.md` §7.3).
- TestFlight y prueba interna de Play con una empresa piloto.

### Dependencias
MOB-08 y MOB-10 a MOB-19 (la primera versión sale con todo, §5.2).

---

## 5.2 Segunda ola: operación, reportes y gestión (MOB-10 a MOB-19)

> Decidido el 2026-12-11: la primera versión se publica con todo; Campañas en el móvil solo se
> siguen y controlan (crear queda en la web); el Embudo usa columnas deslizables con «Mover a…», sin
> arrastrar. Cada historia extrae su feature a `shared`, `core` y `api-client` por la guía de
> `apps/mobile/CLAUDE.md` §6 y migra la web en el mismo cambio.

### Inventario de brechas (web → móvil)

| Área | En la web | En el móvil antes de la ola | Historia |
|---|---|---|---|
| Sofi on/off por conversación | `SofiToggle`, `PATCH /conversations/:id/ia` | No | MOB-11 |
| Franja de intención y semáforo | `IntentStrip`, `GET /conversations/:id/overview`, `POST …/semaforo` | No | MOB-11 |
| Avisos de traspaso y de horario | `HandoffBanner`, `SendWindowBanner` | Solo la ventana de 24 h | MOB-11 |
| Reintentar media fallida | `POST /media/:id/reintentar` | No | MOB-11 |
| Ficha de contacto | `ContactPanel`: datos, catálogos, datos sensibles (`SensitiveValue`), edición, campos personalizados, lead, historial | No | MOB-12 |
| IA en la ficha | Extracción con confirmación y resumen | No | MOB-12 |
| Notas y pendientes | `ContactNotesCard` con «marcar como pendiente» | No | MOB-12 |
| Campana | `NotificationBell` (`/notifications`) | No | MOB-10 |
| Latido de actividad | `POST /activity/heartbeat` (alimenta Productividad) | No | MOB-10 |
| Cambiar mi contraseña | `ChangeOwnPasswordDialog` | No | MOB-10 |
| Organizador | Pendientes, conteos, historial, cerrar, posponer, reabrir, recordatorios | No | MOB-13 |
| Leads y Embudo | Tabla, filtros, detalle, Kanban | Crear lead y cambiar etapa desde el hilo | MOB-14 |
| Etapas y Etiquetas | CRUD y orden | Solo elegir | MOB-15 |
| Campañas | Resumen, progreso, métricas, pausar, reanudar, cancelar, reprogramar | No | MOB-16 |
| Reportes | Cuatro páginas con Recharts | No | MOB-17 |
| Usuarios | Panel, cupo, solicitudes de borrado | No | MOB-18 |
| Asistente IA › Reportes | Lista y revisión (MOB-07) | Solo reportar | MOB-19 |

### Alcance por historia

**MOB-10 — Navegación, campana, latido y Ajustes.** Pestañas Bandeja · Leads · Organizador · Más; «Más»
filtra sus entradas con las constantes de `@sofiapp/core/roles`, como `nav-config.ts` de la web.
Campana con lista, no leídas, marcar una o todas, tiempo real y toque que abre la conversación (o
Usuarios para una solicitud de borrado). Latido mientras la app está en primer plano. «Cambiar mi
contraseña» en Ajustes. Instala los módulos nativos de la ola (`@expo/ui` y `expo-linear-gradient`)
para recompilar una sola vez.
Lo que decidió la spec: pestañas de JavaScript (no nativas), pantallas provisionales para los
módulos sin historia (cada historia reemplaza la suya y MOB-09 verifica que no quede ninguna) y un
endpoint móvil para la contraseña (`POST /api/auth/mobile/password`), que deja el teléfono con
sesión. La fecha y la hora de MOB-12 y MOB-13 van con `@expo/ui` en vez de
`@react-native-community/datetimepicker` (§2 de `apps/mobile/CLAUDE.md`).

**MOB-11 — Conversación completa.** Toggle de Sofi en la cabecera del hilo y filtro «Sofi activa»;
franja de intención con «Aplicar semáforo»; avisos de traspaso y de horario de envío; «Reintentar» en
la media fallida.
Lo que decidió la spec: sin rutas nuevas (todas existían); los tipos del overview y del horario de
envío pasan a `@sofiapp/shared` (`/inbox` y la subruta nueva `/send-window`), la frase de reapertura y
las etiquetas del traspaso a `@sofiapp/core`, y las cuatro llamadas a `@sofiapp/api-client`, con la web
migrada. El interruptor pide confirmación en los dos sentidos y es optimista, con reversión si el API lo
rechaza; la cabecera del hilo sale del overview (funciona al abrir desde un push); los avisos van en
tono neutro y, fuera de horario, el compositor se bloquea (si el estado no se puede leer, decide el 423
del API). Sin háptico: `expo-haptics` exigiría un build nativo nuevo.

**MOB-12 — Ficha de contacto.** Datos, etiquetas, catálogos, campos personalizados, lead e historial;
los tres estados del dato sensible (en claro, oculto por permiso, vacío); edición; «Extraer datos» con
confirmación campo a campo y «Generar resumen»; notas con «Marcar como pendiente», fecha, hora y
anticipación del aviso.
Lo que decidió la spec: los tipos de la ficha, notas, catálogos, extracción y resumen pasan a la
subruta nueva `@sofiapp/shared/contacts`; la validación del formulario, el diff del PATCH y los textos
de la extracción a `@sofiapp/core` (`contact-form`, `contact-extraction`); las llamadas a
`createContactsApi` y sus hooks en `@sofiapp/api-client`, con la web migrada sin cambio visual. La
ficha es una ruta propia (`/contacts/[id]`) que se abre tocando el nombre en la cabecera del hilo, y la
edición otra a pantalla completa (`/contacts/[id]/edit`) que pide confirmación al salir con cambios. El
dato sensible se pinta tal cual lo manda el backend (nunca se desenmascara en el cliente). Crear
opciones y campos del catálogo sigue en la web; en el móvil solo se eligen. El selector de fecha y hora
es el de `@expo/ui` en diálogo.

**MOB-13 — Organizador y recordatorios.** Pendientes con filtros y conteos, activos, historial,
cerrar con motivo, posponer, reabrir y switch del Organizador; recordatorio en la app. **Backend
nuevo:** push `pendiente.due` con texto fijo («Tienes un pendiente por atender») y solo IDs, agendado
con un job retrasado de la cola `push` al crear o posponer y cancelado al cerrar.
Lo que decidió la spec: **no hay job retrasado**. El push lo encola el barrido del Organizador que ya
emitía `pendiente:vencido` (cada 60 s), con id determinista `due-<tenantId>-<pendienteId>-<ms>`:
posponer vuelve a avisar a la hora nueva y cerrar, eliminar o reabrir no dejan nada que cancelar. El
switch apagado y la empresa no habilitada cortan el push. Los tipos del Organizador pasan a la subruta
nueva `@sofiapp/shared/organizer`, la lógica pura a `@sofiapp/core` (`organizer`) y la API y los hooks
a `@sofiapp/api-client` (`createOrganizerApi`, `createOrganizerHooks`), con la web migrada sin cambio
visual. Los tipos de push pasan a `@sofiapp/shared/notifications` (`PushData` discriminado por tipo).
Endpoint nuevo `GET /organizador/pendientes/:id` para abrir el pendiente desde el push. En el móvil:
pestaña con segmentos por estado y conteo, filtros en hoja, vista «Historial», detalle
`/organizer/[id]`, hojas de cerrar y posponer compartidas (montadas una vez en el layout), y el
recordatorio en la app sobre `GET /activos` (sondeo de 60 s en primer plano, el socket solo adelanta).
Con la app abierta, `pendiente.due` no muestra franja: lo muestra el recordatorio.

**MOB-14 — Leads y Embudo.** Lista con búsqueda y filtros, detalle (etiquetas, historial de semáforo,
campañas), crear, editar, cambiar estado y eliminar. Embudo con una etapa por página deslizando en
horizontal y «Mover a…»; si `GET /pipeline` trae las columnas completas, se agrega paginación por
etapa.
Lo que decidió la spec (`docs/specs/MOB-14-leads-embudo/`): `GET /pipeline` ya traía la primera
página y el `total` real por etapa, así que **no** hubo paginación nueva en el backend: «cargar más»
usa `GET /leads?estado=`. Lo único nuevo del API es `?q=` (nombre o teléfono) en `/leads` y
`/conversations`, con tests de aislamiento; la web de Leads ganó el campo de búsqueda. «Editar» es
etapa y semáforo, como la web; el lead se crea eligiendo una conversación. Contratos en
`@sofiapp/shared/leads`, lógica en `@sofiapp/core` (`leads`) y API, claves, hooks y
`applyLeadEvent` en `@sofiapp/api-client`, con la web migrada. «Mover a…» es optimista; el tiempo real
hacia la web ya existía (`lead:stage-changed`). Sin conexión, todo queda en lectura.

**MOB-15 — Etapas y Etiquetas.** CRUD de etapas (color, activo, eliminar con reasignación, orden con
«Subir» y «Bajar») y de etiquetas.
Lo que decidió la spec (`docs/specs/MOB-15-etapas-etiquetas/`): el backend no reasignaba, así que
`DELETE /api/estados/:id` acepta ahora `?moveTo=<id>` (mueve los leads con su historial, sin contar
conversión de campaña) con tests de aislamiento, y la web ganó el mismo selector de destino en su
diálogo. Sin tiempo real nuevo: el Embudo del teléfono se actualiza al instante y la web al refrescar.
Contratos en `@sofiapp/shared/catalog`, lógica (orden, destinos, paleta y contraste AA de los colores
de la empresa) en `@sofiapp/core` (`catalog`) y API, claves e hooks en `@sofiapp/api-client`, con la
web migrada. El teléfono ofrece solo los 8 colores de la web (sin hex libre) y nada de arrastrar.

**MOB-16 — Campañas: seguir y controlar.** Lista con estado y progreso, detalle con métricas, audiencia
y actividad diaria; pausar, reanudar, cancelar y reprogramar.
Lo que decidió la spec: **backend sin cambios**. Los tipos de lectura y control pasan a la subruta
nueva `@sofiapp/shared/campaigns` (lo del asistente de creación se queda en la web); la lógica pura a
`@sofiapp/core` (`campaigns`: etiquetas, tasas, `campaignActions`, `campaignProgress`, audiencia) y la
API, las claves, los hooks y `applyCampaignProgress` a `@sofiapp/api-client`, con la web migrada sin
cambio visual. El horario de envío **lo valida el servidor**: reprogramar fuera de él responde 422 con
`siguienteApertura` y la hoja ofrece «Usar <apertura>»; el móvil no copia la política. Cada acción pide
confirmación (cancelar en rojo) y un 409 se explica y se refresca. `campaign:progress` mueve la barra
en la lista y el detalle; al reconectar y al volver a primer plano se refresca. La actividad diaria es
una lista por día, sin librería de gráficos. Nunca se muestra el `presupuesto` (tier de Meta), costos
ni cupos.

**MOB-17 — Reportes.** Productividad por asesor, tasa de escalamiento, productos más consultados y
horas pico, con el mismo filtro de periodo y zona horaria del tenant. Gráficos con
`react-native-gifted-charts`, colores de los tokens y los valores también en texto.

*Lo que decidió la spec (`docs/specs/MOB-17-reportes/`):* periodos iguales a los de la web (7 días,
30 días, este mes y personalizado; por defecto 30 días) y **la zona del teléfono**, como la web usa la
del navegador; el periodo es uno solo para los cuatro reportes (store en memoria). DTOs en
`@sofiapp/shared/reports`, lógica en `@sofiapp/core` (`reports`) y API, claves y hooks en
`@sofiapp/api-client`; la web se migró sin cambio visible. Índice `/reports` con los cuatro reportes en
los mismos slugs de la web. Productividad con los tres filtros «rol + persona» de la web y el detalle
en tarjetas ordenables. Barras horizontales dibujadas con vistas (nombres largos y valores en la misma
fila); gifted-charts para el tiempo activo apilado, la dona y las barras por hora y día. Cada gráfico
lleva sus valores en texto y queda oculto para el lector de pantalla. Como `advisor-activity` por día
supera los 100 KB con un rango largo, `/api/reports` responde comprimido.

**MOB-18 — Usuarios.** Lista agrupada por rol, cupo sin mencionar el plan, crear, editar, cambiar rol,
restablecer contraseña, desactivar, reactivar, eliminar, equipo del coordinador y solicitudes de
borrado. Las acciones de cada fila salen de `acciones` del backend.

*Lo que decidió la spec (`docs/specs/MOB-18-usuarios/`):* el backend no cambia de comportamiento:
ya calcula `acciones`, cierra las sesiones al desactivar, eliminar, cambiar el rol o restablecer la
contraseña, y pide con un 409 resolver conversaciones y equipo. Contratos y esquemas de los cuerpos en
`@sofiapp/shared/users` (el backend los compone), lógica en `@sofiapp/core` (`users`: cupo, secciones
por rol, `rowActions`, alcance del coordinador, texto del límite) y API, claves y hooks en
`@sofiapp/api-client`; la web se migró sin cambio visible. El cupo muestra «Usuarios activos: X de Y»
y «Administradores: X de Y»; al llegar al límite, el 429 con `metric` de usuarios o administradores se
muestra como «Llegaste al límite de usuarios activos. Desactiva o elimina a alguien para dar de alta a
otra persona.», sin sugerir ampliar nada. Desactivar y eliminar confirman con un diálogo destructivo y,
ante el 409, una hoja pide a dónde van las conversaciones y el equipo; reactivar es directo. Crear y
editar datos van a pantalla completa (`/users/new`, `/users/[id]/edit`); el rol se cambia en su propia
hoja, que resuelve el equipo de un coordinador.

**MOB-19 — Asistente IA › Reportes.** Pendientes y Revisados, «Abrir conversación» y «Marcar como
revisado».

*Lo que decidió la spec (`docs/specs/MOB-19-asistente-reportes/`):* el backend no cambia (su aislamiento
ya estaba probado). La API pasa a `@sofiapp/api-client` (`createMessageReportsApi`, `messageReportsKeys`
con la raíz de la web y hooks con la página de la web y la lista infinita del móvil) y las etiquetas, la
fecha y la línea «Reportado por… / Revisado por… el…» a `@sofiapp/core`; la web se migró sin cambio
visible. Los tres roles de empresa ven la pantalla, como en la web. Pestañas con `Chips`, tarjetas con el
texto de Sofi seleccionable, «Abrir conversación» al hilo y «Marcar como revisado» sin confirmación.

### Transversal

- **Anti-billing:** el `429 «Límite del plan alcanzado…»` de `usage.service.ts` gana
  `code: 'USAGE_LIMIT'` (MOB-08) y el móvil lo muestra como «Tu empresa alcanzó el límite de uso.
  Contacta al administrador.».
- **Accesos:** Usuarios solo para administrador y coordinador; el resto, los tres roles (ADR 0018).
- **Sin conexión:** las lecturas muestran la última caché; solo los envíos de mensajes se encolan
  (MOB-07); las demás acciones se deshabilitan sin red.
- **Código nativo nuevo:** `expo-notifications` y `@sentry/react-native` (MOB-08);
  `@expo/ui` (fecha y hora, en lugar de `@react-native-community/datetimepicker`) y
  `expo-linear-gradient` (MOB-10). Dos recompilaciones del dev build.
- **Configuración externa:** Firebase (FCM v1), clave APNs, `projectId` de EAS y Sentry (DSN y token
  para source maps); la política de privacidad debe nombrar a Expo y Sentry como encargados.

### Preguntas abiertas de la ola

- ¿Confirmar fuera del móvil: Flujos, WhatsApp, Plantillas, Base de conocimiento, el resto de
  Asistente IA, Horarios de envío y Fuentes y contexto? Candidato a revisar: «Probar asistente».
- ¿PDF de pendientes en el móvil (`expo-sharing`, otro módulo nativo) o solo en la web?
- ¿Editar las reglas de semáforos en el móvil o solo verlas y aplicarlas?
- ¿Persistir la caché de lectura entre reinicios (MMKV, nativo) o basta en memoria?
- ¿Comparación de campañas en el móvil?
- Cuentas de Firebase, APNs y Sentry, y fecha del trámite D-U-N-S.

---

## 6. Controles y trazabilidad

| Riesgo | Control | Spec |
|---|---|---|
| La tienda rechaza la app por llamar a pagar | D6/D7, lint anti-billing en CI, textos revisados | MOB-04, MOB-05, MOB-09 |
| Robo de token en la web por exponerlo en el cuerpo | Login móvil separado; la web sigue con cookie | MOB-01 |
| Robo o reuso de refresh token | Hash, rotación y revocación de familia | MOB-01 |
| Empresa no habilitada sigue operando | 402 `SUBSCRIPTION_REQUIRED` en toda ruta de empresa (ADR 0025); el móvil lo traduce al mensaje de acceso | HU-BILL-10 (hecho), MOB-02, MOB-03, MOB-05 |
| Datos sensibles en la pantalla bloqueada o en un tercero de push | Payload solo con IDs | MOB-02, MOB-08 |
| Mensaje de WhatsApp duplicado por reintento | `Idempotency-Key` | MOB-07 |
| Clientes viejos rompen tras un cambio del API | `minAppVersion` y API retrocompatible | MOB-05, MOB-09 |
| Fuga entre empresas en `refresh_tokens`, `device_tokens` o consentimientos | Repositorio scoped y tests de aislamiento | MOB-01, MOB-02, MOB-05 |
| Metro no resuelve paquetes enlazados de pnpm | Validación temprana; `hoisted` solo si hace falta | MOB-04 |
| Dos instancias de React | Misma versión en web y móvil | MOB-03 |
| El push no llega | La bandeja se vuelve a pedir al abrir | MOB-06, MOB-08 |
| Un texto de plan llega al móvil (429 de límite de uso, cupo de usuarios) | `code: 'USAGE_LIMIT'` traducido a un mensaje neutro; cupo sin «plan» | MOB-08, MOB-18 |
| Un pendiente vence con la app cerrada | Push `pendiente.due` | MOB-13 |
| Regresiones en la web por las extracciones | Cada historia migra la web con build, lint y tests en verde | MOB-10…MOB-19 |

---

## 7. Preguntas abiertas

- ~~**ADR-0027:** ¿quién usa la app?~~ Todos los roles de empresa (D9, decidido el 2026-12-03).
- ~~**Suspensión:** ¿bloquea el acceso?~~ Sí: ADR 0025 la bloquea con el mismo 402 que sin plan o
  vencida.
- ~~**Suspensión:** ¿se guardan los entrantes sin IA ni flujos?~~ Sí: ADR 0025 decisión 5.
- **MOB-02:** ¿Expo Push Service o FCM/APNs directo?
- ~~**MOB-05:** ¿qué pasa con los datos al borrar una cuenta (asesor frente a usuario principal)?~~
  Resuelta en MOB-05 D1: solicitud que atiende un administrador con el borrado de AUTH-05
  (`02-movil.md` §7.1).
- **MOB-09:** nombre comercial y categoría en las tiendas (`02-movil.md` §7.3); fecha del trámite
  D-U-N-S (§7.4).
- ~~**Ubicación del plan.**~~ Movido a `docs/plans/07-app-movil.md` en ADR-0027.
