# SofiApp en App Store: ficha, privacidad, revisión y TestFlight (MOB-22)

> Preparado en MOB-22 (bloque A) sin cuenta de Apple Developer. Lo marcado **[POR DEFINIR]** lo decide
> o lo aporta el equipo; lo marcado **(propuesta)** es una sugerencia que se puede cambiar. Reglas de
> tiendas: `docs/plans/02-movil.md`. Re-verificar las guías de Apple antes de cada envío.

## 1. Estado

| Pieza | Estado |
|---|---|
| Bundle ID | `co.sofiapp.app` (variante `production` de `app.config.ts`). Sin registrar: falta la cuenta |
| Perfil de build | `production` de `eas.json`: API `https://api.sofiapp.co/api`, `pnpm 9.15.0`, `autoIncrement`, versión remota |
| Perfil de envío | `submit.production` vacío: se completa con `ascAppId` cuando App Store Connect cree la app |
| Cifrado | `ITSAppUsesNonExemptEncryption = NO` (`ios.config.usesNonExemptEncryption: false`), §5 |
| Manifiesto de privacidad | Razones de APIs declaradas en `app.config.ts` (`PRIVACY_ACCESSED_API_TYPES`), §4.2 |
| Capacidades | Push (`aps-environment`). Sin audio en segundo plano ni Face ID: la app no los usa |
| Política, soporte y eliminación | Borradores en `docs/legal/`, sin publicar (bloque A′) |
| Cuenta para el revisor | Seed `seed:review` listo; falta crear la empresa en producción (bloque A′) |

**Comprobado en un binario real** (build `ios-simulator` de EAS `ceeb04d3`, Release, 2026-12-27, con las
dependencias alineadas): `ITSAppUsesNonExemptEncryption = false`; sin `UIBackgroundModes`,
`NSFaceIDUsageDescription` ni `NSLocalNetworkUsageDescription`; solo los permisos de micrófono, cámara y fotos con
su texto en español; ATS sin cargas arbitrarias; `PrivacyInfo.xcprivacy` con las razones de §4.2;
iOS mínimo 16.4; el bundle apunta a `https://api.sofiapp.co/api`.

## 2. Ficha de la tienda

| Campo | Valor |
|---|---|
| Nombre (30 caracteres) | **[POR DEFINIR]**. Propuesta: «SofiApp» si está libre en App Store Connect |
| Subtítulo (30) | (propuesta) «Atiende y vende desde el móvil» |
| Categoría principal | (propuesta, `02-movil.md` §7.3) Negocios |
| Categoría secundaria | (propuesta) Productividad |
| Precio | Gratis, sin compras dentro de la app |
| Disponibilidad | **[POR DEFINIR]** países |
| URL de soporte | **[POR DEFINIR]**, propuesta `https://sofiapp.co/soporte` (`docs/legal/soporte.md`) |
| URL de marketing | **[POR DEFINIR]**, propuesta `https://sofiapp.co` |
| URL de privacidad | **[POR DEFINIR]**, propuesta `https://sofiapp.co/privacidad` (`docs/legal/politica-privacidad.md`) |
| Copyright | **[POR DEFINIR]** (año y razón social) |
| Solo iPhone | Sí (`supportsTablet: false`) |

Los textos de la ficha no nombran marcas de terceros (WhatsApp, Gemini) en el nombre, el subtítulo
ni las palabras clave. En la descripción solo se nombran para explicar una integración.

**Texto promocional (170, propuesta):**
> Tu bandeja de clientes, tus leads y tus pendientes en el bolsillo. Con Sofi, el asistente que
> responde y califica por ti.

**Descripción (propuesta):**
> SofiApp es el CRM de tu empresa en el celular. Atiende a tus clientes, sigue tus oportunidades y no
> dejes ningún pendiente sin cerrar.
>
> • Bandeja: conversa con tus clientes, envía notas de voz, fotos y documentos, y usa plantillas
> aprobadas cuando la conversación está cerrada.
> • Sofi, asistente con IA: responde, sugiere respuestas, resume la conversación y califica a cada
> lead. Tú decides cuándo está activa.
> • Leads y embudo: crea leads desde una conversación y muévelos entre etapas.
> • Organizador: notas, pendientes con fecha y hora, y recordatorios.
> • Equipo: asigna conversaciones y, si administras, gestiona usuarios, etapas y etiquetas.
> • Reportes y campañas: sigue la productividad del equipo y el avance de tus campañas.
>
> SofiApp es para empresas que ya usan la plataforma. El administrador de tu empresa te entrega el
> acceso; la app no permite registrarse ni contratar el servicio.

**Palabras clave (100, propuesta):** `crm,ventas,clientes,leads,embudo,bandeja,asesor,pendientes,negocio,atención`

**Novedades de la versión 1.0 (propuesta):** «Primera versión de SofiApp para iPhone.»

## 3. Clasificación por edad

Respuestas del cuestionario, a confirmar en App Store Connect el día del envío (Apple cambia las
preguntas):

- Violencia, contenido sexual, lenguaje soez, drogas, apuestas, terror y temas médicos: **Ninguno**.
- Acceso libre a la web: **No**. La app solo abre las URL de su API y de sus archivos.
- Contenido generado por usuarios: los mensajes son de los clientes de cada empresa y solo los ve su
  equipo; no hay contenido público entre usuarios de la app. **[POR CONFIRMAR]** cómo lo pregunta el
  cuestionario vigente. Para la IA existe «reportar respuesta» (MOB-07).
- Resultado esperado: la clasificación mínima. La app no está dirigida a menores (`politica-privacidad.md` §10).

## 4. Privacidad

### 4.1 App Privacy (App Store Connect)

**Rastreo:** No. La app no usa IDFA, no tiene SDK de publicidad y no comparte datos con data brokers.

| Tipo de dato (Apple) | Se recoge | Vinculado a la persona | Para qué |
|---|---|---|---|
| Contacto › Nombre | Sí | Sí | Funcionalidad de la app |
| Contacto › Correo | Sí | Sí | Funcionalidad de la app |
| Contacto › Teléfono | Sí (de los contactos de la empresa) | Sí | Funcionalidad de la app |
| Contenido del usuario › Mensajes | Sí | Sí | Funcionalidad de la app |
| Contenido del usuario › Fotos o videos | Sí (adjuntos que envía el usuario) | Sí | Funcionalidad de la app |
| Contenido del usuario › Datos de audio | Sí (notas de voz) | Sí | Funcionalidad de la app |
| Contenido del usuario › Otro contenido | Sí (notas, documentos adjuntos) | Sí | Funcionalidad de la app |
| Identificadores › ID de usuario | Sí | Sí | Funcionalidad de la app |
| Identificadores › ID del dispositivo | Sí (ID de instalación y token push) | Sí | Funcionalidad de la app |
| Uso › Interacción con el producto | Sí (tiempo activo para Productividad) | Sí | Analítica de la empresa cliente; funcionalidad |
| Diagnóstico › Datos de fallos | Sí (Sentry, sin datos personales) | No | Funcionalidad de la app |
| Ubicación, salud, finanzas, contactos del teléfono, historial de navegación, compras | No | — | — |

Antes de enviar hay que confirmar esta tabla con el *privacy report* de Xcode (§4.2) y con la política
publicada: las dos deben decir lo mismo.

### 4.2 Manifiesto de privacidad (`PrivacyInfo.xcprivacy`)

- **Lo que declara la app** (`PRIVACY_ACCESSED_API_TYPES` en `app.config.ts`) es la unión de lo que
  declaran React Native 0.88 y los módulos de Expo en sus propios manifiestos. Se repite a nivel de app
  porque los pods estáticos pueden perder el manifiesto de una librería:
  - `UserDefaults`: `CA92.1`.
  - `FileTimestamp`: `C617.1`, `0A2A.1` y `3B52.1`.
  - `SystemBootTime`: `35F9.1`.
  - `DiskSpace`: `E174.1` y `85F4.1`.
- **Inventario** (2026-12-27, versiones del lockfile):
  - **Traen manifiesto propio:** `react-native`, `expo-application`, `expo-constants`, `expo-device`,
    `expo-notifications`, `expo-system-ui` y `expo-file-system`.
  - **Sin manifiesto en el paquete:** `@sentry/react-native` (el pod `Sentry` trae el suyo) y los
    módulos que no usan APIs con razón obligatoria: `@expo/ui`, `netinfo`, `expo-audio`,
    `expo-image`, `expo-image-picker`, `expo-video`, `expo-secure-store`, `react-native-screens`,
    `reanimated`, `worklets`, `safe-area-context` y `svg`, entre otros.
- **Al agregar un módulo nativo:** revisar su manifiesto y sumar sus razones a
  `PRIVACY_ACCESSED_API_TYPES`. El test `app.config.test.ts` exige que nunca falten las de React Native.
- **Con el primer *archive*** (bloque B): Xcode › Organizer › *Generate Privacy Report*, para cruzarlo
  con §4.1.

## 5. Cifrado (exportación)

`ITSAppUsesNonExemptEncryption = NO`, revisado en MOB-22:
- La app solo cifra con lo que trae iOS: HTTPS y WSS (`URLSession` y el WebSocket de React Native, ambos
  sobre el TLS del sistema) y el Keychain (`expo-secure-store`).
- `expo-crypto` se usa solo para generar UUID (`randomUUID`): ID de instalación y claves de
  idempotencia. No cifra nada.
- No hay criptografía propia ni librerías de cifrado (OpenSSL, libsodium, CryptoJS).

En App Store Connect: «¿Usa cifrado?» Sí, solo el exento (HTTPS estándar del sistema). Con la clave en
el `Info.plist`, Apple no vuelve a preguntar en cada build. Si algún día se agrega cifrado propio, la
clave pasa a `true` y hace falta la documentación de exportación.

## 6. Notificaciones push (APNs)

- `expo-notifications` agrega el *entitlement* `aps-environment`. `expo config --type introspect`
  muestra `development`. En los builds de tienda, la firma con el perfil de distribución lo deja en
  `production`, y se comprueba en el primer build de producción.
- **Bloque B:**
  1. En developer.apple.com: registrar el App ID `co.sofiapp.app` con la capacidad *Push Notifications*.
  2. `eas credentials --platform ios`, perfil `production`: dejar que EAS cree la llave APNs (`.p8`) o
     subir una. La llave vive en EAS, nunca en el repo.
  3. Probar en un iPhone real instalado desde TestFlight: permiso desde Ajustes › Notificaciones, un
     mensaje entrante con la app cerrada y el toque que abre la conversación (MOB-08). El simulador y
     Appetize no reciben push.
- El contenido no cambia por plataforma: título fijo, texto fijo y solo IDs (`docs/integrations/push.md`).

## 7. Revisión de Apple

### 7.1 Cuenta demo

- **Empresa:** una empresa interna de revisión, sin canal de WhatsApp. `seed:review` no siembra si la
  empresa tiene canal.
- **Datos:** `seed:review` siembra conversaciones, mensajes, leads en varias etapas y notas con
  pendientes, todo ficticio. Los teléfonos `570000000NNN` no son números válidos y no hay media.
  ```bash
  # En el servidor, con la build compilada (bloque A′, con autorización):
  node --env-file=<api.env> dist/seed/seed-review-demo.js --tenant=<id> --confirm="<nombre exacto>"
  ```
- **Usuario:** el administrador principal de esa empresa, con contraseña aleatoria guardada en el gestor
  de contraseñas del equipo. Nunca en el repo ni en el chat.
- **Vigencia:** la suscripción de la empresa debe cubrir toda la revisión con margen (activación
  manual sin cobro).
- Antes de enviar, entrar con esa cuenta en la app de TestFlight y recorrer: login, aviso de IA,
  bandeja, conversación, leads, embudo, organizador y cierre de sesión.

### 7.2 Notas al revisor (propuesta, en inglés para App Review)

> SofiApp is a B2B CRM. Companies subscribe to SofiApp outside the app, on our website; the app sells
> nothing and has no purchases or links to buy (guidelines 3.1.1 and 3.1.3(f)). Each company's
> administrator creates the accounts of their team, so there is no sign-up. Use the demo account
> below; it belongs to an internal test company with fictional data and no WhatsApp channel, so no
> message reaches a real person.
>
> The AI assistant ("Sofi") uses Google Gemini. Before the inbox is shown for the first time, the app
> explains which data is sent to Google and why, and asks the user to accept (guideline 5.1.2(i)).
> Account deletion: More › Settings › Delete account (guideline 5.1.1(v)).
>
> Demo account: [shared in App Store Connect, never in this repository]

### 7.3 Guías revisadas (2026-12-27)

| Guía | Cómo se cumple |
|---|---|
| 2.1 Completitud | Cuenta demo con datos; sin pantallas «Muy pronto» (MOB-09 verifica que no quede ninguna) |
| 2.5.4 Modos en segundo plano | Sin `UIBackgroundModes`: se quitó el audio en segundo plano que la app no usaba |
| 3.1.1 / 3.1.3(f) Compras | Cero billing en la app, con control en CI (`check-mobile-billing.mjs`) |
| 4.2 Funcionalidad mínima | App nativa (React Native), no una web envuelta |
| 4.8 Inicio de sesión con terceros | No aplica: solo correo y contraseña propios |
| 5.1.1(v) Eliminación de cuenta | Ajustes › Eliminar cuenta, más la página pública |
| 5.1.2(i) Datos a una IA de terceros | Aviso y consentimiento versionados antes de la primera bandeja (MOB-05) |
| Requisito de SDK | Desde el 28 de abril de 2026, Xcode 26 o superior. Los builds de EAS de MOB-21 usaron Xcode 27.1 |

## 8. Capturas de pantalla

App Store pide capturas de iPhone 6.9″ (1320 × 2868) o 6.5″ (1284 × 2778). Se generan en el simulador
de EAS o en Appetize con la cuenta demo, en modo claro, sin datos reales:

1. Bandeja con varias conversaciones y filtros.
2. Conversación con Sofi activa y la franja de intención.
3. Ficha del contacto con datos y notas.
4. Embudo con leads en varias etapas.
5. Organizador con pendientes.
6. Reportes.

Las capturas no son artefactos del repo: van a App Store Connect.

## 9. Bloque B paso a paso (cuando se contrate Apple Developer)

1. Cuenta de **organización** con D-U-N-S (M6). Costo: USD 99 al año, que requiere autorización.
2. App Store Connect › Mis apps › «+»: crear la app con el bundle `co.sofiapp.app`, el nombre y el
   idioma principal (español). Anotar el **Apple ID de la app** (`ascAppId`).
3. Completar `submit.production.ios` en `eas.json` con `ascAppId` y `appleTeamId`. Son públicos: no son
   secretos.
4. Variables de EAS del entorno `production`, con visibilidad *secret* (nunca en `eas.json`):
   - `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` y `SENTRY_PROJECT`, para subir los mapas de fuente;
   - `EXPO_PUBLIC_SENTRY_DSN`.
5. `cd apps/mobile && pnpm dlx eas-cli@latest build --profile production --platform ios`
   (EAS crea el certificado de distribución y el perfil la primera vez).
6. `pnpm dlx eas-cli@latest submit --profile production --platform ios --latest` → TestFlight.
7. TestFlight interno: instalar en un iPhone real y recorrer §7.1 y la prueba de push de §6.
8. Completar App Privacy (§4.1, cruzado con el *privacy report*), la clasificación por edad (§3), las
   capturas (§8) y las notas (§7.2).
9. Enviar a revisión **solo con aprobación del equipo**.

Los builds de TestFlight caducan a los 90 días (`02-movil.md` §6).
