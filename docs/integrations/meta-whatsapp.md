# Integración Meta — WhatsApp / Instagram / Messenger (Tech Provider)

SofiApp opera como **proveedor de tecnología (Tech Provider)**: cada tenant conecta su propia cuenta
de WhatsApp Business API (WABA) mediante **Embedded Signup**, sobre la **única app de Meta que tiene
SofiApp** (con ese estado Tech Provider). Cada tenant es dueño de su Business Portfolio, su WABA y su
número — no los crea ni los administra SofiApp.

## 1. Webhook multi-tenant — resolución de tenant ANTES de autenticar

El webhook es **público** (no hay JWT: lo dispara Meta, no un usuario con sesión). El único
identificador del payload que ata el evento a una empresa es el **`phone_number_id`**. Como cada
tenant conecta su propio número, ese id es único por tenant.

### Flujo

```
POST /api/webhooks/whatsapp
  1. Validar firma HMAC (X-Hub-Signature-256) con el APP_SECRET.   → si falla, 403
  2. Responder HTTP 200 INMEDIATAMENTE (SLA de Meta).
  3. Extraer phone_number_id del payload.
  4. tenant = MetaIntegration.findOne({ phoneNumberId })           → lookup GLOBAL (excepción documentada)
       └─ si no existe → descartar (log) y terminar.
  5. Encolar job en BullMQ con { tenantId, payload }.              → NO procesar inline
  6. El WORKER procesa: upsert Cliente (dedupe por metaUserId+tenant),
     guarda Message (dedupe por metaMessageId), dispara IA/flujo.
```

> Esta lectura por `phone_number_id` es, junto con el `login`, **la única lectura permitida
> fuera del repositorio tenant-safe**. A partir del paso 5 el `tenantId` ya es conocido y todo
> vuelve a pasar por funciones `*Scoped`.

### Eventos de estado de plantillas — `message_template_status_update` (HT-WA-04)

El mismo endpoint recibe más de un `field`, y **solo `messages` trae `value.metadata.phone_number_id`**.
Los eventos de plantilla llegan con la WABA en `entry.id` y un `value` como
`{ event, message_template_id, message_template_name, message_template_language, reason }`.

- El controller ramifica por `change.field` (`webhook.service.encolarCambio`), con un `try` por
  cambio: uno roto o de un campo desconocido ya no corta el resto del payload (antes lanzaba
  `TypeError` y se perdían los mensajes que venían detrás).
- **Extensión documentada de la excepción de arriba:** el tenant se resuelve con
  `MetaIntegration.findOne({ wabaId })` (`resolveWebhookTenantByWaba`, índice `{ wabaId: 1 }`). Es la
  misma lectura global, por otra clave firmada por Meta (el HMAC ya se validó).
- Se encola `status-update` en la cola `whatsapp-templates`; el worker aplica
  `aplicarEstadoPlantilla` **scoped** al tenant por `metaTemplateId` y emite `template:status-updated`
  por Socket.IO. `REINSTATED` → `APPROVED`; `FLAGGED` no cambia el estado (sigue enviable);
  `PENDING_DELETION`/`DELETED` → `obsoleta: true`.
- **Respaldo:** un job repetible (`TEMPLATE_SYNC_INTERVAL_MS`, 30 min) sincroniza los tenants con
  plantillas `PENDING`/`IN_APPEAL`. Cubre el webhook perdido y el campo sin suscribir.
- **Paso manual en Meta (operador, una vez):** App Dashboard → WhatsApp → Configuration → Webhook
  fields → suscribir `message_template_status_update`. Sin eso, el estado solo cambia con el respaldo.

### Verificación inicial (GET)

`GET /api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...` →
comparar `verify_token` con `META_VERIFY_TOKEN` y devolver el `hub.challenge`. Token incorrecto o
ausente → 403 (no 401: es el código que ya usa `verifyChallenge`).

### Montaje y orden de middlewares (importante)

El router de este webhook (`features/webhook/webhook.routes.ts`) usa `express.raw({ type:
'application/json' })` porque la firma HMAC se calcula sobre los **bytes exactos** del cuerpo. Por
eso se monta en `app.ts` **antes** de `express.json()`: si el parser JSON global corriera primero,
`req.body` llegaría como objeto y la firma nunca calzaría con la que envía Meta — ver
`HT-WA-01-V2/spec.md` para el detalle del defecto que esto corrigió.

## 2. Embedded Signup (onboarding por empresa) — HT-WA-03

El admin del tenant pulsa **«Conectar con Facebook»** en `/settings/channels/whatsapp`, elige su WABA
y su número en el popup de Meta y queda operativo sin ver IDs, tokens ni PIN.

> **El Embedded Signup no entrega un access token al navegador.** `FB.login` devuelve un `code` de un
> solo uso (~30 s) y los ids llegan aparte por `postMessage`. El canje exige el App Secret, que solo
> vive en el backend: el token nunca pasa por el navegador.

```
FRONTEND
  1. Carga perezosa del SDK de JS (lib/facebook-sdk.ts) al montar la pantalla.
  2. FB.login({ config_id, response_type:'code', override_default_response_type:true,
                extras:{ setup:{}, sessionInfoVersion:'3' } })     → dentro del gesto del clic
  3. window 'message' de *.facebook.com (https) con type WA_EMBEDDED_SIGNUP:
       FINISH            → { waba_id, phone_number_id }
       FINISH_ONLY_WABA  → error: falta elegir número
       CANCEL            → vuelve al inicio, sin error
       ERROR             → mensaje de Meta
  4. Con code + ids → POST /api/channels/whatsapp/embedded-signup { code, wabaId, phoneNumberId }

BACKEND (connectViaEmbeddedSignup → activateChannel)
  5. GET /oauth/access_token?client_id&client_secret&code           → token de negocio
  6. Persistir MetaIntegration con token cifrado y activo:false      ← ANTES de lo que puede fallar
  7. POST /{wabaId}/subscribed_apps                                  → sin esto no llegan webhooks
  8. POST /{phoneNumberId}/register { messaging_product, pin }       → PIN propio de 6 dígitos
  9. GET /{phoneNumberId}?fields=display_phone_number,verified_name  (best-effort)
 10. activo:true + pinEnc cifrado; sonda de tier (best-effort, §8)
```

- **Por qué se persiste en el paso 6:** el `code` se gasta al canjearlo. Si la suscripción o el
  registro fallan, el canal queda `activo:false` con el token, y **`POST /activate`** reintenta los
  pasos 7–10 sin volver a abrir el popup. Es idempotente.
- **PIN transparente:** el backend lo genera (`crypto.randomInt`), lo guarda cifrado (`pinEnc`,
  `select:false`) y lo reutiliza en reactivaciones. Solo si Meta responde **`133005`** (el número ya
  tenía 2FA con otro PIN) se devuelve **422 `{ reason: 'pin_required' }`** y la UI pide ese PIN en
  línea; `POST /activate { pin }` termina. `133008/133009` (demasiados intentos) → 429.
- **Número de otra empresa:** el índice único global de `phoneNumberId` produce un E11000 que se
  traduce a **409**, sin consultar antes a los demás tenants.
- Errores de Meta → `AppError` con texto humano (code caducado 400, resto 502). El código crudo va
  al log, no a la UI.
- **Conexión manual** (`POST /connect`, IDs + token pegados): se conserva plegada para el número de
  prueba y soporte. No suscribe ni registra.
- **Timeout por llamada.** Cada llamada a la Graph API del onboarding (`exchangeCode`, `subscribeApp`,
  `registerPhone`, `getPhoneInfo`) lleva su propio `AbortSignal.timeout` (15 s, menor que los 45 s
  que el frontend le da a `/embedded-signup` y `/activate`). Si vence → 502 con texto legible;
  `getPhoneInfo` sigue sin lanzar nunca, un timeout suyo se trata igual que cualquier otro fallo
  (devuelve `null`).
- **Cambiar de número.** Reconectar con un `phoneNumberId` distinto al que ya tenía el tenant
  **reemplaza** el canal: se limpian el PIN, el nombre y el tier del número anterior (no tienen
  sentido para el nuevo), salvo el override manual del tier (`tierManual`), que es una decisión del
  admin y sobrevive. Si la activación del número nuevo falla, el canal queda `activo:false` — la UI
  pide confirmación antes de iniciar el cambio, porque el número anterior deja de operar mientras
  tanto.

### Modelo con Meta: quién paga

Tech Provider (a diferencia de Solution Partner/BSP) significa que **cada tenant le paga a Meta
directamente** el consumo de su WABA, con el método de pago que carga ahí. SofiApp no paga ni
revende ese consumo — cobra únicamente su plan SaaS (`docs/specs/HU-SAAS-02-planes-limites-uso/`).
No hay línea de crédito compartida ni facturación centralizada. La evolución a Solution Partner (con
margen sobre los mensajes) queda registrada como decisión futura en
`docs/adr/0010-modelo-tech-provider.md`.

### Prerrequisitos en Meta (operador de SofiApp, una sola vez)

- Business Portfolio de SofiApp verificado.
- App con estado **Tech Provider** y el producto WhatsApp; permisos `whatsapp_business_management` y
  `whatsapp_business_messaging` (Advanced Access, vía App Review).
- Una configuración de **Facebook Login for Business** del tipo *WhatsApp Embedded Signup* → su id es
  `VITE_META_CONFIG_ID`.
- *Login with the JavaScript SDK* = Yes, con dominios permitidos `localhost` (dev) y el de Vercel.

### Lo que necesita cada tenant

- Una cuenta de Facebook y un Business Portfolio (se puede crear dentro del mismo popup).
- Un número que **no** esté activo en la app de WhatsApp Business del celular: al conectarlo por la
  Cloud API deja de funcionar ahí, porque este flujo no cubre coexistencia.
- Volver a conectar cuando venza la autorización; SofiApp avisa antes si Meta informa la fecha.
- Decidir quién responde cuando un cliente pide una persona, y encender la transferencia.
- Un método de pago cargado en su WABA, porque **Meta le factura los mensajes pagos a él**, no a
  SofiApp.
- Verificar su negocio es recomendable (sube los límites de envío), pero no bloquea la conexión.

### Cuando la conexión deja de servir (META-05)

El webhook atiende `account_update`. En los eventos `PARTNER_*` la cuenta viene en
`value.waba_info.waba_id`; en los demás es `entry.id`. El evento **no se cree sin comprobar**:
`PARTNER_REMOVED` no dice qué proveedor fue retirado, así que el worker prueba la credencial de la empresa
y solo la marca si Meta la rechaza. Una restricción o infracción avisa a los administradores sin marcar la
conexión como rota. La misma prueba corre una vez al día y cuando un envío devuelve el error 190. El
vencimiento sale de `debug_token`. No hay renovación automática: el Administrador pulsa **Volver a
conectar** y elige la misma cuenta y el mismo número.

El campo `account_update` tiene que estar suscrito en la app de Meta (Webhooks); es requisito del
Embedded Signup.

## 3. Envío outbound — `MetaService`

- Funciones puras `sendText()` y `sendTemplate()` sobre Meta Graph API (v19+), resolviendo las
  credenciales del **tenant activo**.
- Reintentos con backoff exponencial; logging por canal.
- **Ventana de 24h:** fuera de la ventana de servicio solo se puede enviar **plantillas HSM**
  aprobadas. Dentro de la ventana, texto libre.
- **Horario de envío de la empresa (HU-CONF-01):** `sendOutbound` exige una `categoria` en su
  contexto y, tras `assertWithinQuota` y **antes** de cualquier llamada a la Graph API, aplica
  `assertVentanaEnvio`. Fuera de franja lanza 423 y no llama a Meta ni cuenta cuota. Cada llamador
  decide qué hacer con el 423 según su categoría (`docs/domain.md` §4ter). Es independiente de la
  ventana de 24 h: un mensaje puede estar dentro de una y fuera de la otra.

## 4. Plantillas HSM (HT-WA-02)

El catálogo local (`whatsapp_templates`, ver `data-model.md`) es un **espejo** del estado real en
Meta, nunca una fuente de verdad paralela: su cuerpo lo dicta Meta y cambiarlo exige re-aprobación.

```
GET  /api/templates        → catálogo local paginado, filtrable por status/category.
POST /api/templates/sync   → GET /{wabaId}/message_templates (metaTemplateClient.list, pagina por
                              paging.next hasta agotarla); upsert por {tenantId, name, language}:
                              crea las nuevas, actualiza status/components de las existentes, marca
                              obsoleta:true las que Meta ya no devuelve (nunca se borran).
POST /api/templates        → POST /{wabaId}/message_templates (crea en Meta); solo si Meta acepta
                              se persiste localmente en PENDING. Si Meta rechaza, no queda
                              documento local huérfano.
```

**`sendOutbound(tenantId, clienteId, contenido)`** (`message.service.ts`) es el **único** punto del
sistema que decide entre texto libre y plantilla HSM según `Cliente.ventana24hExpiraEn`:

- Ventana abierta → texto libre (`sendMessage`, la bandeja).
- Ventana cerrada → exige una plantilla `APPROVED`; sin ella, `AppError` 422 (mismo mensaje que
  usaba `sendMessage` antes de esta spec — no rompe el `WindowClosedBanner` del frontend).
- Enviar una plantilla es válido dentro **y** fuera de la ventana (Meta lo acepta siempre).

`HU-FLOW-02` (recordatorios antes de las 24 h) y la futura épica de Remarketing consumen
`sendOutbound`; ninguna reimplementa la regla de la ventana.

`buildTemplatePayload` (`whatsapp-template.service.ts`) valida, **antes** de llamar a la Graph API:
plantilla `APPROVED` (si no, 422) y número de parámetros exacto (`parametrosBody`, derivado al
persistir contando `{{n}}` consecutivos desde 1 en el `BODY`; si no calzan, 400 con
`{ esperados, recibidos }`).

### Plantillas con imagen de encabezado (HT-WA-04)

Hay **dos subidas distintas a Meta** y no son intercambiables:

| Momento | API | Devuelve | Uso |
|---|---|---|---|
| Crear la plantilla | Resumable Upload: `POST /{META_APP_ID}/uploads?file_length&file_type` → `{ id: 'upload:…' }`, luego `POST /{upload-id}` con `Authorization: OAuth <token>` y `file_offset: 0` | `{ h }` = `header_handle` | `example.header_handle` del `HEADER` que revisa Meta |
| Enviar la plantilla | `POST /{phoneNumberId}/media` | `media id` (~30 días) | `header.parameters[0].image.id` de cada mensaje |

```
POST /api/templates/media   (multipart `imagen`, JPG/PNG ≤ 5 MB → 415/413)
     → Resumable Upload a Meta (header_handle) → guarda en el bucket <tenantId>/templates/<uuid>
     → MediaUpload { proposito:'muestra-plantilla', headerHandle } → 201 { uploadId }
POST /api/templates { …, cabecera: { formato:'IMAGE', uploadId }, pie? }
     → consume el upload (un solo uso) → components = HEADER(IMAGE, header_handle) + BODY + FOOTER?
     → Meta → PENDING con imagenDefecto. Si Meta falla, el upload vuelve a quedar disponible.
```

- Imagen solo en `MARKETING` y `UTILITY` (400 en el borde para `AUTHENTICATION`).
- **Regla de resolución en el envío** (`buildTemplatePayload` / `prepararImagenCabecera`): imagen de
  reemplazo (campaña o envío) → `imagenDefecto` de la plantilla → 422 «La plantilla requiere una
  imagen y no hay ninguna disponible». Cambiar la imagen **no** reenvía la plantilla a aprobación.
- **Caché del `media id`** (`features/media/media-meta-cache.ts`, `asegurarMetaMediaId`): se guarda
  en el documento dueño de la imagen —la plantilla para la de por defecto, la campaña para la de
  reemplazo— y se renueva a los 25 días. Una campaña sube su imagen **una** vez.
- **Errores de Meta legibles** (`mapearErrorPlantilla`): nombre/idioma duplicado → 409; imagen o
  handle inválido → 422; límite de plantillas → 422; otro 4xx → 422 genérico; timeout/5xx → 502. Se
  detectan por subcódigo conocido (`2388024`, `2388023`, `2388047`) y, como Meta no publica la lista
  completa, también por el texto del error. El texto crudo va solo al log.
- La imagen de reemplazo no pasa por revisión de Meta, pero debe cumplir sus políticas: una que las
  incumpla puede bajar la calidad del número o pausar la plantilla. La UI lo avisa.

## 5. Campañas (implementado en HU-MARK-01)

- Las difusiones masivas reutilizan las mismas plantillas HSM aprobadas, y **consumen
  `sendOutbound`**: ni la regla de la ventana de 24 h ni la validación de la plantilla se
  reimplementan en el worker.
- **Dos límites distintos, ambos respetados.** La cuota del plan (`campanasMes`, `mensajesMes`) la
  impone SofiApp y responde `429`. El límite de Meta lo impone el tier del número y no devuelve un
  error: rechaza mensajes, baja la calidad y, en el extremo, suspende la WABA.
- **Pacing por tier y calidad.** `MetaIntegration` persiste `messagingTier`, `qualityRating` y
  `healthStatus`, refrescados con la sonda de §8 (que hasta HU-MARK-01 solo se usaba a mano para
  diagnosticar). El presupuesto del día se **deriva**, no se configura:

  ```
  limiteDiario = floor(destinatariosDelTier × CAMPAIGN_SAFETY_MARGIN × factorCalidad)
  disponible   = max(limiteDiario − destinatariosÚnicosDePlantillaEnLas24hRodantes, 0)
  intervaloMs  = max(CAMPAIGN_MIN_INTERVAL_MS, 86_400_000 / limiteDiario)
  ```

  `factorCalidad`: `GREEN` 1, `YELLOW` y `UNKNOWN` 0.5, `RED` **bloquea el lanzamiento** (`409`).
  El descuento de las 24 h cuenta **destinatarios únicos**, no mensajes —el tier de Meta mide
  conversaciones iniciadas por la empresa—, e incluye los recordatorios de HU-FLOW-02 y los envíos
  manuales de plantilla: salen del mismo número y gastan el mismo cupo.
- **Cola `campaign-broadcast`** con `concurrency: 1` (el pacing es secuencial por definición: dos
  lotes en paralelo se saltarían el intervalo) y un `limiter` de `CAMPAIGN_MAX_PER_SECOND` como red
  de seguridad frente al límite de ~80 msg/s de la Graph API. El backoff ante `429` ya lo hace
  `meta-whatsapp.client.ts`. Agotar el cupo del día **no es un error**: el job se reencola y la
  campaña sigue `en_curso` hasta que la ventana rodante libera capacidad.
- Registro de estado por destinatario (`campaign_recipients`), alimentado también por los `statuses`
  del webhook: `delivered` → `entregado`, `failed` → `fallido`, siempre resuelto **por tenant**.
- **Riesgo operativo:** una infracción de políticas puede suspender la WABA del tenant. Probar
  con números sandbox antes de producción. Por eso `Cliente.marketingOptOut` se excluye siempre del
  segmento: un reporte de spam degrada la calidad, que es justo lo que el pacing intenta proteger.
- **Campañas programadas con imagen (HU-MARK-03).** Fuera de la ventana de 24 h la única forma de
  mandar texto + imagen es una plantilla `APPROVED` con `HEADER.format = IMAGE`: la imagen concreta
  viaja **en el envío** como parámetro de cabecera, y el texto en los parámetros del `BODY`.

  ```json
  "components": [
    { "type": "header", "parameters": [{ "type": "image", "image": { "id": "<metaMediaId>" } }] },
    { "type": "body",   "parameters": [{ "type": "text", "text": "…" }] }
  ]
  ```

  Lo arma `buildTemplatePayload(…, cabecera?)`; sin el cuarto argumento el payload es el de siempre.
  La imagen se guarda en nuestro almacenamiento al programar y se sube a Meta (`POST
  /{phoneNumberId}/media`) **al arrancar**, una vez por campaña: el `media id` caduca a los 30 días,
  y se renueva a los 25 si el envío se alarga. Si la subida falla, la campaña queda `fallida` sin
  haber escrito a nadie. Desde HT-WA-04 la imagen de la campaña es **opcional**: sin ella sale la
  imagen por defecto de la plantilla (ver §4). Las cabeceras `DOCUMENT`/`VIDEO` siguen fuera de
  alcance.
- **Arranque exacto.** Programar encola un job con `delay` hasta la hora indicada
  (`campaign-start-<id>-<ms>`); el barrido de `CAMPAIGN_SWEEP_INTERVAL_MS` solo levanta las que
  Redis haya perdido. Job y barrido comparten la cola (`concurrency: 1`), así que nunca lanzan la
  misma campaña dos veces.

## 6. Media: descarga de entrantes y subida de salientes (HU-OMNI-06)

Meta **no manda el archivo** en el webhook: manda un **Media ID** que hay que canjear.

```
ENTRANTE
  1. El webhook trae `msg.image.id` (o video/audio/document/sticker) + mime_type, sha256,
     caption y, en documentos, filename.
  2. `processInboundJob` guarda el Message con `media.estado: 'pendiente'` y encola `media-ingest`.
     El mensaje aparece en la bandeja AL INSTANTE, con un esqueleto en lugar del archivo.
  3. El worker: GET /{mediaId} → devuelve una `url` que CADUCA EN ~5 MIN
                GET esa url con el MISMO Bearer → bytes
                → IMediaStorage.guardar() → media.estado: 'disponible' → `message:updated`.

SALIENTE
  1. POST /api/conversations/:id/messages/media (multipart).
  2. Se guarda en NUESTRO almacenamiento primero, y solo después
     POST /{phoneNumberId}/media → { id } (el media id vale 30 días).
  3. `sendOutbound({ modo: 'media' })` decide la ventana de 24 h y envía.
```

La URL de descarga **no se persiste jamás**: se resuelve en el momento de ejecutar el job. Por eso
un reintento a la hora sigue funcionando —Meta guarda la media unos 30 días— y por eso la caducidad
de 5 minutos no es argumento para descargar en línea con la ingesta.

**Clasificación de errores de descarga**, que es lo que evita que el hilo se quede girando:

| Situación | HTTP | Trato |
|---|---|---|
| Media ID caducado / no existe | 404, 410 | **Definitivo**: `media.estado: 'fallida'` en el primer intento, sin gastar reintentos |
| Excede el tamaño permitido | 413 | **Definitivo** |
| Rate limit o error de Meta | 429, 5xx | **Recuperable**: se relanza y BullMQ reintenta (5 intentos, backoff exponencial) |
| Agotados los reintentos | — | El listener `failed` de `worker.ts` marca `fallida` y publica el cambio |

### Límites y tipos admitidos

Verificado contra `developers.facebook.com/docs/whatsapp/cloud-api/reference/media` el **2026-09-16**.
Meta los ajusta sin avisar, así que la fecha importa tanto como los números.

| Tipo | Mimes | Límite de Meta | Tope efectivo |
|---|---|---|---|
| Imagen | `image/jpeg`, `image/png` | 5 MB | `MEDIA_MAX_BYTES_IMAGEN` |
| Video | `video/mp4`, `video/3gpp` | 16 MB | `MEDIA_MAX_BYTES_VIDEO` |
| Audio | `audio/aac`, `mp4`, `mpeg`, `amr`, `ogg` | 16 MB | `MEDIA_MAX_BYTES_AUDIO` |
| Documento | pdf, doc(x), xls(x), ppt(x), txt, csv | 100 MB | `MEDIA_MAX_BYTES_DOCUMENTO` (16 MB por defecto) |
| Sticker | `image/webp` | 100 KB estático / 500 KB animado | — |

Restricciones que producen rechazos opacos si se ignoran:

- `video/mp4` debe ser **H.264 + AAC con una sola pista de audio**. Un mp4 con AC-3 se rechaza.
- `audio/ogg` solo **Opus, mono**.
- El `caption` **solo lo aceptan `image`, `video` y `document`**; en audio o sticker, Meta responde 400.
- `filename` solo aplica a `document`: es lo que ve el destinatario al descargar.
- Caption máximo 1024 caracteres.

> **El tope de documentos es 16 MB y no los 100 MB de Meta a propósito.** El multipart entra en
> memoria (`multer.memoryStorage()`), y 100 MB × N subidas simultáneas es un OOM esperando. Subirlo
> exige pasar a `diskStorage`, no solo cambiar el número.

**`image/svg+xml` y `text/html` están fuera de la lista blanca**: servirlos `inline` desde nuestro
propio origen sería XSS almacenado con la cookie de sesión al alcance.

### Notas de voz (HU-OMNI-07)

Verificado contra `developers.facebook.com/docs/whatsapp/cloud-api/messages/audio-messages` el
**2026-09-26**.

- **Entrante:** el webhook marca con `audio.voice: true` el audio grabado en WhatsApp (nota de voz)
  frente a un archivo de audio reenviado. Se guarda como `media.esNotaDeVoz`. Meta **no** informa la
  duración: `media-ingest` la mide con ffprobe al descargar (ADR-0009).
- **Saliente:** `POST /api/conversations/:id/messages/audio`. El navegador graba en webm/opus
  (Chrome, Edge), mp4/aac (Safari) u ogg/opus (Firefox); el servidor transcodifica siempre a
  **`audio/ogg` Opus mono** y lo envía como:

  ```json
  { "type": "audio", "audio": { "id": "<media id>", "voice": true } }
  ```

  Sin `voice: true`, o con otro formato, Meta la entrega como **archivo de audio** y no como nota de
  voz, y su transcripción falla. `caption` y `filename` se filtran en el propio cliente
  (`meta-whatsapp.client.ts`) para el tipo `audio`, porque Meta responde 400.
- El límite por tenant (`Tenant.notasDeVoz`) se aplica antes de transcodificar (tamaño) y después
  (duración medida). La ventana de 24 h la decide `sendOutbound`, como para el resto de la media.

### Previsualización de enlaces

La Cloud API **no envía metadata Open Graph** en los webhooks entrantes: un mensaje con un link
llega como `text` a secas. Por eso la tarjeta del hilo muestra solo **dominio y URL**, derivados del
texto. La tarjeta rica sí la ve el cliente en su teléfono: los textos salientes se envían con
`preview_url: true` y la renderiza WhatsApp.

Sacar el título y la imagen exigiría descargar URLs arbitrarias escritas por terceros desde nuestro
servidor —superficie de SSRF— por una tarjeta más bonita. Descartado.

## 7. Normalización de canales

Payloads de Instagram Direct y Facebook Messenger se normalizan a un **modelo canónico interno**
de `Message` (ver `data-model.md`). Tests unitarios de parsing por canal.

## 8. Variables de entorno relevantes

```
META_APP_ID=                # canje del code del Embedded Signup (HT-WA-03) y Resumable Upload de la imagen de muestra (HT-WA-04). Opcional: sin ella esos endpoints dan 503
TEMPLATE_SYNC_INTERVAL_MS=1800000  # respaldo del webhook de estado de plantillas (HT-WA-04)
META_APP_SECRET=            # validación HMAC del webhook y canje del code — OBLIGATORIA fuera de NODE_ENV=test
META_VERIFY_TOKEN=          # verificación GET del webhook — OBLIGATORIA fuera de NODE_ENV=test
META_GRAPH_VERSION=v26.0    # confirmar la vigente en developers.facebook.com/docs/graph-api/changelog
TENANT_TOKEN_ENC_KEY=       # clave AES-256-GCM (64 hex) — OBLIGATORIA fuera de NODE_ENV=test

# Media de la conversación (HU-OMNI-06, ADR-0008)
MEDIA_DRIVER=local          # local | spaces
MEDIA_LOCAL_DIR=./var/media # solo driver local; va en .gitignore
MEDIA_URL_SECRET=           # HMAC de las URLs firmadas (64 hex) — OBLIGATORIA fuera de test
MEDIA_URL_TTL_S=3600        # vida del token que se pinta en el hilo
MEDIA_SIGNED_URL_TTL_S=300  # vida de la URL prefirmada de Spaces
MEDIA_INGEST_ENABLED=on     # on | off — kill-switch de la descarga de entrantes
MEDIA_MAX_BYTES_IMAGEN=5242880
MEDIA_MAX_BYTES_VIDEO=16777216
MEDIA_MAX_BYTES_AUDIO=16777216
MEDIA_MAX_BYTES_DOCUMENTO=16777216
SPACES_ENDPOINT= / SPACES_REGION= / SPACES_BUCKET= / SPACES_KEY= / SPACES_SECRET=

# Frontend (apps/frontend) — Embedded Signup (HT-WA-03). Sin APP_ID o CONFIG_ID, el botón
# «Conectar con Facebook» se desactiva y solo queda la conexión manual.
VITE_META_APP_ID=
VITE_META_CONFIG_ID=
VITE_META_GRAPH_VERSION=v26.0
```

> Las cinco `SPACES_*` son **obligatorias solo si `MEDIA_DRIVER=spaces`** (`superRefine` en
> `env.ts`): con el driver `local` por defecto, el entorno de desarrollo arranca sin credenciales.
> `MEDIA_INGEST_ENABLED` es un enum y no un booleano porque `z.coerce.boolean()` convierte la cadena
> `"false"` en `true`, que es el fallo que un interruptor de emergencia no se puede permitir.

> **Nota:** Meta deprecia versiones antiguas de Graph API cada pocos meses; confirma la vigente
> antes de fijar `META_GRAPH_VERSION`. Las otras tres variables **no** tienen fallback: el proceso
> aborta al arrancar si faltan fuera de `test` (`HT-WA-01-V2`, tras un incidente donde arrancaba
> sin ellas y todo webhook fallaba en silencio).

## 9. Diagnóstico de envíos rechazados con `403 (#131005) Access denied`

Cuando `sendMessage` falla con `403 (#131005)` y el token **sí** está vigente, la causa suele ser
que la cuenta sandbox de Meta está **`BLOCKED` para conversaciones business-initiated**, no un bug
de SofiApp.

### Síntoma típico

Un mismo tenant envía bien a algunos números y falla con `403` a otros. La diferencia: los que
funcionan tienen **ventana de 24h abierta** (el contacto escribió primero); los que fallan son
envíos *fuera de ventana* (business-initiated) contra una WABA bloqueada.

### Verificar el estado real (nunca adivinar)

```bash
GET https://graph.facebook.com/v26.0/{phone_number_id}?fields=health_status,quality_rating,messaging_limit_tier
Authorization: Bearer {access_token}
```

Respuesta relevante: `health_status.can_send_message` puede ser `AVAILABLE`, `LIMITED` o `BLOCKED`,
con un array `entities[].errors[]` que da el `error_code` y `possible_solution` exactos. Ver
[buildwithchirp.com/whatsapp/error-codes](https://docs.buildwithchirp.com/whatsapp/error-codes).

### Errores ya observados en el sandbox (09/2026)

| error_code | Entity | Significado | Solución |
|---|---|---|---|
| `141006` | WABA | Error en el método de pago; bloquea conversaciones business-initiated | Agregar método de pago válido (Business Settings → Payment) |
| `141010` | BUSINESS | El negocio no ha pasado *business verification* | Iniciar/resolver verificación en Business Settings |
| `131000` | BUSINESS | Perfil incompleto: faltan `Legal Name`, `Country`, `Website` | Completar perfil en Meta Business Suite → Settings → Business Info |
| `131030` | — | Destinatario no está en la lista permitida del sandbox (PTN) | Agregar el número como *test recipient* en el dashboard |
| `131005` | — | Permiso denegado: típica cuando la WABA está `BLOCKED` para business-initiated | Resolver los errores de `health_status` anteriores |

### Particularidades del número de prueba (Test Number `+1 555-...`)

- Solo puede enviar a **hasta 5 destinatarios de prueba verificados**; el resto da `131030`.
- Un destinatario que **sí** está en la lista pero recibe `403 131005` (no `400 131030`) apunta a la
  WABA bloqueada (pagos/verificación), no al destinatario.
- `messaging_limit_tier` `TIER_250` (sin verificación) → tope de 250 destinatarios únicos/24h.
- El token del dashboard es **de vida corta (< 24h)**: para producción usar un **System User** con
  permiso `whatsapp_business_messaging` y *expiration = Never*.

### Workaround rápido para pruebas en el sandbox

Hacer que el número destino **escriba primero**: abre la ventana de 24h y el `send` dentro de
ventana pasa aunque la WABA esté `BLOCKED`. Así funcionan los envíos a números con conversación
abierta mientras el resto sigue fallando.
