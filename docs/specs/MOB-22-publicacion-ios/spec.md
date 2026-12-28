# MOB-22 — Publicación oficial de SofiApp en iOS: TestFlight y App Store (spec ligero)

> SDD camino ligero: el QUÉ y las tasks en un solo archivo. Sin plan.md ni tasks.md.
> Es sobre todo configuración, documentación y proceso. La única pieza con diseño es la empresa de
> demostración (tarea D); se acota con su propio criterio de aislamiento.

**Estado:** creado

## Objetivo
Dejar SofiApp lista para enviar a TestFlight y a revisión de App Store con el bundle `co.sofiapp.app`:
- el binario de producción configurado;
- la cuenta de revisión con datos ficticios;
- los textos legales y de soporte;
- la ficha comercial;
- el checklist de Apple completo y fechado.

Todo lo que no necesita la cuenta de Apple Developer se hace primero (bloque A). Lo que sí la necesita
queda preparado y descrito paso a paso para cuando se contrate (bloque B).

## Relación con MOB-09 (sin duplicar)
MOB-09 (`docs/plans/07-app-movil.md`) cubría las dos tiendas. Desde esta spec se reparte así:

| Tema | MOB-22 (iOS) | MOB-09 (sigue) |
|---|---|---|
| Perfil `production` de EAS y `submit.production` para iOS | ✅ | La parte de Android (`submit` de Play, AAB) |
| Firma de Apple, APNs, App Store Connect, TestFlight | ✅ | — |
| Ficha, capturas y App Privacy de App Store | ✅ | Ficha y Data Safety de Google Play |
| Alinear las 12 dependencias con SDK 58 | ✅ (afecta a las dos plataformas; se prueba Android) | — |
| Textos legales, soporte y borrado de cuenta | ✅ (sirven también para Play) | Solo los reutiliza |
| Cuenta demo para revisión | ✅ (la misma sirve para Play) | Solo la reutiliza |
| EAS Update/OTA, `runtimeVersion`, canales | — | ✅ |
| Builds firmados desde CI | — | ✅ |
| Prueba interna de Play y *target API level* | — | ✅ |

Al cerrar MOB-22 se actualiza la fila de MOB-09 en `07-app-movil.md` §4 para reflejar este reparto.

## Endpoints
Sin endpoints nuevos. Se usan los que ya existen:

| Método | Ruta | Uso en MOB-22 |
|---|---|---|
| GET | `/api/app/config` | Debe devolver `privacyPolicyUrl`, `supportEmail` y `accountDeletionUrl` reales. Son variables de entorno, no código. |
| POST | `/api/account/deletion-request` | Borrado desde la app (MOB-05). Solo se verifica. |
| GET/POST | `/api/account/ai-consent` | Consentimiento de IA (MOB-05). Solo se verifica. |

## Alcance
1. **EAS `production` con la API real.**
   - `EXPO_PUBLIC_API_URL=https://api.sofiapp.co/api`.
   - `pnpm: 9.15.0`, por la misma razón que en MOB-21.
   - `SENTRY_*` solo como secretos de EAS, nunca en el repo.
   - Se conservan `autoIncrement` y `appVersionSource: remote`.
2. **`submit.production`.** Va sin datos inventados. `ascAppId` y `appleTeamId` se agregan cuando App Store Connect los asigne; antes, el perfil se deja documentado y sin esos campos.
3. **Las 12 dependencias** que marca `expo install --check`, con `expo install --fix` en un commit propio. TypeScript 6 (`~6.0.3`) se evalúa aparte: si choca con el resto del monorepo (TS 5.x), se excluye con `expo.install.exclude` y se deja anotado.
4. **Compatibilidad Android:**
   - `typecheck`, `lint` y `test` en verde.
   - `expo export --platform android`.
   - `expo config` de las tres variantes sin cambios de `package`.
   - Prueba en el emulador del flujo principal.
5. **`co.sofiapp.app`:**
   - Se confirma en `app.config.ts`, variante `production`.
   - El registro del App ID (con la capacidad *Push Notifications*) queda para el bloque B.
6. **Cifrado y cumplimiento de Apple:**
   - `ios.config.usesNonExemptEncryption: false`. La app solo usa el cifrado estándar del sistema (HTTPS/TLS y Keychain); se revalida contra las preguntas de exportación de App Store Connect.
   - Se revisan las guías 2.1, 4.2, 4.8, 5.1.1(v) y 5.1.2(i), y la exigencia de Xcode 26 o superior, fechadas al enviar.
7. **APNs:**
   - Se verifica que `expo-notifications` agrega el *entitlement* `aps-environment`.
   - Se documenta el alta de la llave `.p8` en EAS (`eas credentials`) y la prueba en un iPhone real por TestFlight. El simulador no recibe push.
8. **Privacidad y tratamiento de datos.** Borrador de la política en `docs/legal/` (español), coherente con Habeas Data (Ley 1581) y BILL-02: datos tratados, finalidades, encargados (MongoDB Atlas, DigitalOcean, Expo Push, Sentry, Google Gemini), derechos del titular y canal de contacto. **Los datos legales de la empresa los aporta el equipo; no se inventan.** Se publica en la landing (proyecto aparte) y su URL va en `PRIVACY_POLICY_URL`.
9. **IA externa (Gemini).** La política y las notas al revisor declaran qué se envía al proveedor de IA y para qué. Se verifica que el aviso de la app (MOB-05) sale antes de la primera bandeja y que su versión coincide con `AI_DISCLOSURE_VERSION`.
10. **Soporte.** Contenido de la página de soporte (correo, horario y preguntas frecuentes de acceso) para la landing, y `SUPPORT_EMAIL` en el backend.
11. **Borrado de cuenta:**
    - Contenido de `sofiapp.co/eliminar-cuenta`, que explique la solicitud desde la app y el caso del usuario principal, y `ACCOUNT_DELETION_URL`.
    - Se verifica que el flujo de Ajustes funciona con la cuenta demo.
12. **Empresa de demostración para el revisor.**
    - Tenant propio, sin WhatsApp, con datos **ficticios**: conversaciones, mensajes, leads en varias etapas, notas con pendientes y una campaña de ejemplo, para que la revisión no vea pantallas vacías.
    - Se adapta `seed-inbox-demo.ts`, que hoy es solo de desarrollo, a un modo «review»:
      - solo escribe en el tenant indicado;
      - marca todo con el prefijo `demo-` y es idempotente;
      - **no crea usuarios con contraseña fija**: la del revisor se genera y se guarda en el gestor de contraseñas;
      - exige confirmación explícita para correr en producción.
    - La vigencia de la suscripción cubre toda la revisión.
13. **Suscripciones B2B.**
    - Se re-verifica el control anti-billing (`check-mobile-billing.mjs`) sobre el binario final.
    - Se escriben las notas al revisor de `02-movil.md` §4: CRM B2B contratado fuera de la app, sin compras y con acceso por credenciales de la empresa.
    - Se fecha en `02-movil.md` la lectura de 3.1.1 y 3.1.3.
14. **Manifiestos de privacidad:**
    - Inventario de los SDK nativos y de si traen `PrivacyInfo.xcprivacy`.
    - Las razones de APIs requeridas que falten se declaran en `ios.privacyManifests` de `app.config.ts`.
    - Con el primer *archive* (bloque B) se genera el *privacy report* de Xcode para llenar App Privacy.
15. **Información comercial**, en `docs/store/ios.md`:
    - nombre, subtítulo, categoría, palabras clave, descripción, URL de soporte y de marketing;
    - cuestionario de edad y respuestas de App Privacy;
    - lista de capturas: 6.9″ o 6.5″, generadas con la cuenta demo en el simulador.

    El nombre comercial y la categoría los decide el equipo (`02-movil.md` §7.3).
16. **Checklist de publicación y TestFlight.** El checklist de Apple en `02-movil.md` §4 completo y fechado, más el paso a paso del bloque B en `docs/store/ios.md`.

**Fuera de alcance:**
- contratar Apple Developer o cualquier gasto;
- enviar a revisión;
- Google Play, OTA y CI firmado (MOB-09);
- iPad (`supportsTablet: false`);
- cambios de producto o de pantallas, salvo los que exija una guía de Apple, cada uno anotado aquí.

## Datos que aporta el equipo (no se inventan)
Razón social, NIT y domicilio del responsable del tratamiento; correo y horario de soporte; D-U-N-S;
nombre comercial y categoría; países de distribución; quién es el titular de la cuenta de Apple
(organización, M6).

## Criterios de aceptación
1. `eas config --profile production --platform ios` resuelve `co.sofiapp.app`, la API real, `pnpm 9.15.0`, `usesNonExemptEncryption: false` y el proyecto `@sofiapp01s-team/sofiapp`.
2. `expo install --check` sin pendientes, o solo las exclusiones documentadas.
3. El build `ios-simulator` vuelve a pasar en EAS con las dependencias alineadas, y la app abre en Appetize.
4. **Android:**
   - `typecheck`, `lint` y `test` en verde.
   - `expo export --platform android` correcto.
   - `package` de las tres variantes sin cambios.
   - Flujo principal probado en el emulador.
5. Producción responde `GET /api/app/config` con `privacyPolicyUrl`, `supportEmail` y `accountDeletionUrl` en URLs de `sofiapp.co` que cargan con HTTPS. El cambio de entorno se hace con autorización.
6. La política declara a Gemini como encargado y qué datos recibe; el texto del aviso en la app concuerda con ella.
7. La cuenta demo entra en la app, ve conversaciones, leads, embudo y pendientes ficticios, y puede pedir el borrado de su cuenta.
8. **Aislamiento:** el seed de revisión solo escribe en el tenant demo indicado; un test prueba que no toca documentos de otro tenant ni datos sin prefijo `demo-`.
9. El control anti-billing pasa sobre el código final y las notas al revisor están escritas.
10. `docs/store/ios.md` y `02-movil.md` §4 completos y fechados, sin datos legales inventados.
11. `tsc --noEmit` en verde en `@sofiapp/mobile` y, si se toca el seed, en `@sofiapp/api` (con su test).

## Resultados verificados (2026-12-28)

- **Dependencias:** `expo install --check` sin pendientes (excluido `typescript`, el monorepo sigue en TS 5.x).
  Se declaran también `@expo/metro-runtime` y `expo-asset`. `expo-doctor`: 20 de 20. En el lockfile solo
  cambia el importador `apps/mobile`.
- **Calidad:**
  - `pnpm turbo run build typecheck lint`: 14 de 14.
  - Tests: móvil 396 de 396, web 147 archivos, core 22 y api-client 17.
  - API: `typecheck` en verde y `seed-review-demo.test.ts` 6 de 6 (la suite completa la corre el CI, con Redis).
- **Bundles de producción:** `expo export` de Android e iOS con `https://api.sofiapp.co/api`, sin `.invalid` ni `10.0.2.2`.
- **iOS** (build `ios-simulator` de EAS `ceeb04d3`, Release):
  - `ITSAppUsesNonExemptEncryption=false`;
  - sin `UIBackgroundModes`, Face ID ni red local;
  - solo micrófono, cámara y fotos;
  - ATS estricto;
  - `PrivacyInfo.xcprivacy` con las razones declaradas.
- **Android** (build de EAS `6317feb0`, APK `co.sofiapp.app.staging`, target 36):
  - compila con las dependencias nuevas;
  - salen `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` y el servicio de reproducción;
  - `package` sin cambios.
  - **No se recorrió el flujo en el emulador:** el sistema detuvo el emulador y Gradle por falta de memoria.
    Queda como pendiente manual.
- **Hallazgo previo, fuera del alcance:**
  - `expo-image-picker` con `microphonePermission: false` (desde MOB-07) agrega `RECORD_AUDIO` con
    `tools:node="remove"`, y el APK sale **sin permiso de micrófono**: las notas de voz en Android no pueden
    pedirlo.
  - Ya estaba en el `android/` anterior a MOB-22.
  - Se propone corregirlo en su propia tarea (MOB-09 o un fix aparte).

## Tasks (ejecutar con /sdd-implement)

### Bloque A — sin Apple Developer, sin gastos
- [x] **A1** Perfil `production` en `eas.json`: API real, `pnpm 9.15.0` y Sentry por secretos de EAS. Agregar `submit.production` sin datos de Apple.
- [x] **A2** `ios.config.usesNonExemptEncryption: false` en `app.config.ts`, con su test.
- [x] **A3** `expo install --fix` en un commit propio. Decidir lo de TypeScript 6 y anotarlo.
- [ ] **A4** Verificación Android completa (criterio 4) y build `ios-simulator` en EAS (plan Free). *Hecho todo menos el recorrido en el emulador: el equipo se quedó sin memoria con el emulador y Gradle a la vez (ver «Resultados»).*
- [x] **A5** Inventario de manifiestos de privacidad y `ios.privacyManifests` si falta alguno.
- [x] **A6** Revisar el *entitlement* de push en el `prebuild` de iOS (solo lectura, sin versionar `ios/`) y documentar APNs. *Con `expo config --type introspect`, sin prebuild de iOS.*
- [x] **A7** Borradores en `docs/legal/`: política de privacidad (con Gemini), soporte y eliminación de cuenta. Datos legales como marcadores `[POR DEFINIR]`.
- [x] **A8** Modo «review» del seed demo (sin contraseñas fijas, solo el tenant indicado, idempotente), con test de aislamiento.
- [x] **A9** `docs/store/ios.md`: ficha, App Privacy, cuestionario de edad, notas al revisor, capturas y paso a paso de TestFlight.
- [x] **A10** Completar y fechar `02-movil.md` §4 (Apple) y anotar en `07-app-movil.md` el reparto con MOB-09.
- [x] **A11** `typecheck`, `lint` y `test` de móvil (y de la API si cambia el seed) en verde.

### Bloque A′ — con autorización explícita (producción o landing, sin gastos)
- [ ] Publicar en la landing la política, el soporte y la eliminación de cuenta, con los datos que aporte el equipo.
- [ ] Configurar `PRIVACY_POLICY_URL`, `SUPPORT_EMAIL` y `ACCOUNT_DELETION_URL` en el backend.
- [ ] Crear la empresa demo de revisión y correr el seed en modo «review».

### Bloque B — al contratar Apple Developer (fuera de esta implementación)
- [ ] Cuenta de organización (D-U-N-S), App ID `co.sofiapp.app` con Push, app en App Store Connect (`ascAppId`).
- [ ] `eas credentials`: certificado de distribución, perfil y llave APNs `.p8`.
- [ ] `eas build --profile production --platform ios` y `eas submit` a TestFlight.
- [ ] Prueba en TestFlight con un iPhone real, incluido push.
- [ ] App Privacy desde el *privacy report*, cuestionario de edad, capturas y envío a revisión con aprobación del equipo.
