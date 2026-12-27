# MOB-21 — Build de iOS Simulator para probar en Appetize (spec ligero)

> SDD camino ligero: el QUÉ y las tasks en un solo archivo. Sin plan.md ni tasks.md.
> Solo toca configuración de `apps/mobile`: sin backend, sin frontend web, sin pantallas.

**Estado:** implementado

## Objetivo
Probar SofiApp en iOS desde Windows sin cuenta de Apple Developer: un build **autónomo para iOS
Simulator** hecho con EAS Build (`.tar.gz` con el `.app`), que se ejecuta en Appetize.io desde el
navegador. De paso, el proyecto queda vinculado para siempre a su proyecto de Expo y los builds de EAS
dejan de depender de carpetas `dist/` hechas a mano.

## Alcance
1. **Vinculación permanente con Expo** (`app.config.ts`): `owner: 'sofiapp01s-team'`, `slug: 'sofiapp'`
   y `extra.eas.projectId` = `373e2abf-b836-4ba4-94a7-d89e658c5421` por defecto en las tres variantes.
   `EAS_PROJECT_ID`, si viene con valor, sigue mandando.
2. **Paquetes del workspace en EAS** (`apps/mobile/package.json`): script `eas-build-post-install`
   que compila `@sofiapp/shared` → `@sofiapp/core` → `@sofiapp/api-client` (orden topológico de pnpm)
   antes de que Metro empaquete. Sin él, Metro no resuelve `./dist/index.js` en la nube.
3. **Perfil `ios-simulator`** en `apps/mobile/eas.json`, independiente (sin `extends`):
   `developmentClient: false`, `distribution: internal`, `ios.simulator: true`,
   `ios.buildConfiguration: Release`, `APP_VARIANT=staging`, `SENTRY_DISABLE_AUTO_UPLOAD=true`, sin
   `EXPO_PUBLIC_SENTRY_DSN`. Fija `pnpm: 9.15.0` (el `packageManager` del repo): el builder trae
   pnpm 11 por defecto y con su instalación el paso «Bundle React Native code and images» de Xcode no
   resolvía `@babel/plugin-transform-react-jsx` (primer build, 2026-12-27).
4. **Dependencia fantasma de NativeWind:** `react-native-css-interop/babel` carga
   `@babel/plugin-transform-react-jsx` sin declararlo. Se declara como `devDependency` de
   `@sofiapp/mobile` con la versión exacta que ya estaba en el lockfile (`7.29.17`); el lockfile solo
   suma esa entrada del importador, sin cambiar ninguna otra versión.

**Fuera de alcance:** actualizar las 12 dependencias que señala `expo install --check` (tarea aparte),
`ios.config.usesNonExemptEncryption` (solo aplica a TestFlight/App Store), push en iOS (APNs exige
Apple Developer), cambiar los perfiles `development`, `staging` y `production`, y cualquier cambio de
backend.

## URL del backend
Decisión del equipo (2026-12-24): sin staging, la app usa la API de producción,
`EXPO_PUBLIC_API_URL=https://api.sofiapp.co/api`, con una **empresa exclusiva de pruebas** (sin canal
de WhatsApp ni datos de clientes). El backend desplegado ese día era `develop@9fa32c8` (2026-12-09),
anterior a las rutas móviles de MOB-05 en adelante (`/api/app/config`, `/api/account/*`,
`/api/message-reports`): antes del primer build hay que desplegar `develop` en el Droplet. Se desplegó
`develop@647aeb3` el 2026-12-27 (ver «Resultados verificados»). Requisitos:

- Certificado TLS válido (iOS rechaza autofirmados y caducados).
- Socket.IO por HTTPS en la raíz del dominio (el proxy deja pasar el *upgrade* a WebSocket).
- `minAppVersion.ios` ≤ `0.1.0`; si no, la app se queda en «Actualiza la app».
- Una empresa y un usuario **de prueba**, sin datos de clientes reales.

## Limitaciones conocidas (simulador / Appetize)
Sin push (no hay APNs y `Device.isDevice` es falso), sin cámara, micrófono limitado, solo fotos de
muestra. Sirve para validar pantallas, flujos y la conexión con el API, no rendimiento ni gestos
reales. El `.app` es universal para simulador (arm64 y x86_64) y pide iOS 16.4 o superior.

## Criterios de aceptación
1. Sin `EAS_PROJECT_ID`, `eas project:info` responde `@sofiapp01s-team/sofiapp` y el ID del proyecto.
2. `expo config` resuelve `owner`, `slug` y `extra.eas.projectId` en las tres variantes; los tests de
   `app.config` lo cubren.
3. Con los `dist/` de `shared`, `core` y `api-client` ausentes, `eas-build-post-install` los genera en
   orden y sin errores.
4. `expo export --platform ios` y `--platform android` generan el bundle con la configuración del
   perfil `ios-simulator`.
5. El bundle no contiene secretos (sin DSN de Sentry, sin tokens ni claves).
6. Los perfiles `development`, `staging` y `production` de `eas.json` no cambian.
7. **Aislamiento:** no aplica (sin backend ni datos); la app sigue usando solo el `tenantId` del token.
8. `tsc --noEmit`, `lint` y `test` de `@sofiapp/mobile` en verde.

## Resultados verificados (2026-12-27)
Solo lo que se comprobó de verdad; lo pendiente queda en las tasks sin marcar.

- **Expo:** sin `EAS_PROJECT_ID`, `eas project:info` responde `@sofiapp01s-team/sofiapp` y el ID del
  proyecto; `expo config` da el mismo `owner` y `projectId` en las tres variantes y los paquetes
  Android `co.sofiapp.app.dev`, `co.sofiapp.app.staging` y `co.sofiapp.app` siguen iguales.
- **Calidad:** `typecheck`, `lint` y `test` de `@sofiapp/mobile` en verde sin caché (47 suites, 389
  tests).
- **Bundles locales:** `expo export --platform ios` y `--platform android` con el entorno del perfil;
  `expo export:embed --platform ios` (el mismo comando del paso de Xcode) genera el bundle con pnpm 9.
- **Build en EAS:** el primero (`5a099330`) falló en Xcode por la resolución de
  `@babel/plugin-transform-react-jsx` con pnpm 11; el segundo (`71a41b00`) terminó bien con los
  cambios 3 y 4 del alcance. El log del builder muestra `EXPO_PUBLIC_API_URL=https://api.sofiapp.co/api`
  y `eas-build-post-install` compiló `shared` → `core` → `api-client`.
- **Artefacto:** `.tar.gz` de 35 MB con `SofiAppStaging.app` («SofiApp (Staging)»,
  `co.sofiapp.app.staging`, 0.1.0 (1)), `main.jsbundle` incluido (sin Metro ni `expo-dev-client`), la
  URL de la API presente y ninguna URL `.invalid` ni `10.0.2.2`. Sin DSN de Sentry del proyecto.
- **Backend:** `develop@647aeb3` desplegado con respaldo local previo y sin snapshots. HTTPS válido,
  `/api/app/config` con `minAppVersion` `0.0.0`, rutas móviles en 401 sin token, Socket.IO por
  polling y WebSocket (101), web cargando.
- **Empresa de pruebas por API** (con el usuario QA y los mismos endpoints de la app): login móvil
  `platform: ios` (200), `/auth/me` sin `subscriptionRequired`, aviso de IA pendiente de aceptar, y 200
  en bandeja, contador, leads, embudo, etapas, etiquetas, notificaciones, Organizador, horario de
  envío, campañas, reportes, reportes del asistente y usuarios; renovación del token y cierre de
  sesión (204).
- **Appetize:** la app se subió y abrió en un iPhone 14 Pro con iOS 17.2 (reportado por el equipo).
  El recorrido de pantallas dentro de Appetize **no** está verificado todavía.

## Tasks
- [x] Vinculación permanente con Expo en `app.config.ts` y sus tests.
- [x] `eas-build-post-install` en `apps/mobile/package.json`.
- [x] Perfil `ios-simulator` en `apps/mobile/eas.json`.
- [x] Validar: `typecheck`, `lint`, `test`, `eas project:info`, `expo export` (iOS y Android),
      compilación de paquetes sin `dist/` y revisión de secretos en el bundle.
- [x] URL de la API en el perfil `ios-simulator` (`https://api.sofiapp.co/api`).
- [x] Desplegar `develop@647aeb3` en el backend de producción (2026-12-27; respaldo local en `~/deploy-backup`, sin snapshots).
- [x] Crear la empresa de pruebas «SofiApp QA (interna)» (`qa-ios@sofiapp.co`, sin WhatsApp, activación manual sin cobro del plan Enterprise, que sigue inactivo en el catálogo; vence 2027-01-27).
- [x] Build `ios-simulator` en EAS (2026-12-27, `71a41b00`; el primero falló por pnpm 11, ver Alcance 3 y 4).
- [x] Subir el `.tar.gz` a Appetize y abrirlo en un iPhone 14 Pro (iOS 17.2).
- [ ] Recorrer en Appetize: login, aviso de IA, bandeja, conversación, leads, embudo y cierre de sesión.
- [x] Documentar el perfil en `apps/mobile/CLAUDE.md` §9.
