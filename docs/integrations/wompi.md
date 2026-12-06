# Integración con Wompi (pasarela de pagos)

> Referencia técnica de HT-PAY-04 y de las specs que siguen (`docs/plans/01-pasarela.md`). Decisiones de
> negocio en ADR 0021; excepción de tenant del webhook en ADR 0022; cobro automático con fuente de pago
> en ADR 0026 (§12). Datos contrastados con `docs.wompi.co/docs/colombia/` el 2026-11-19 (§1–§11); lo
> que no se pudo confirmar va marcado.

## 1. Entornos y URLs

`WOMPI_ENV` = `sandbox | production`. Los endpoints son los mismos; cambian la URL base y las llaves.

| Entorno | API | Evento `environment` |
|---|---|---|
| sandbox | `https://sandbox.wompi.co/v1` | `test` |
| production | `https://production.wompi.co/v1` | `prod` |

- Widget: `https://checkout.wompi.co/widget.js`.
- Web Checkout (formulario GET): `https://checkout.wompi.co/p/`. Obligatorios: `public-key`,
  `currency` (`COP`), `amount-in-cents`, `reference`, `signature:integrity`.

## 2. Llaves

Una sola cuenta Wompi de SofiApp (D1). Viven en variables de entorno; nunca en Mongo ni en la UI.

| Llave | sandbox | production | Destino |
|---|---|---|---|
| Pública | `pub_test_…` | `pub_prod_…` | Frontend (`VITE_WOMPI_PUBLIC_KEY`) |
| Privada | `prv_test_…` | `prv_prod_…` | Solo backend |
| Secreto de eventos | `test_events_…` | `prod_events_…` | Solo backend (checksum del webhook) |
| Secreto de integridad | `test_integrity_…` | `prod_integrity_…` | Solo backend (firma del checkout) |

Los dos secretos se obtienen en el dashboard de Wompi (Mi cuenta → Secretos para integración
técnica). Los prefijos `test_events_` y `test_integrity_` salen de la lista de la página de ambientes,
no de un ejemplo. HT-PAY-01 hace fallar el arranque si el prefijo no corresponde a `WOMPI_ENV`.

## 3. Firma de integridad

SHA-256 en hexadecimal, calculada **en el servidor**, nunca en el frontend:

```
SHA256( reference + amountInCents + currency + expirationTime + integritySecret )
```

- Concatenación directa, sin separadores. `expirationTime` va como string ISO 8601 UTC
  (`2026-11-19T20:28:50.000Z`) y es **el mismo valor** que se envía al Widget/Checkout.
- SofiApp **siempre** firma con `expirationTime`, para que un checkout viejo no se reutilice (D4).
- Se envía en `signature:integrity` (Web Checkout) o `data-signature:integrity` (Widget).

## 4. Checksum de eventos (webhook)

```
SHA256( valores de signature.properties, en ese orden + timestamp + eventsSecret )
```

- Los `properties` (p. ej. `transaction.id`, `transaction.status`, `transaction.amount_in_cents`)
  salen de `data` del propio evento y **pueden variar**: no se asumen fijos.
- `timestamp` es el entero UNIX del evento. Sin separadores.
- El checksum llega en el header `X-Event-Checksum` y en `signature.checksum` del cuerpo. Se compara
  con `timingSafeEqual`.
- ⚠️ **No confirmado:** si la comparación debe ignorar mayúsculas/minúsculas (el ejemplo de Wompi lo
  muestra en mayúsculas). HT-PAY-02 debe normalizar ambos lados y probarlo en sandbox.
- Wompi exige responder **HTTP 200**; si no, reintenta (máx. 3 veces en 24 h).
- Campos del evento: `event`, `data`, `environment` (`test`/`prod`), `timestamp`, `sent_at`,
  `signature`.

**Recepción (HT-PAY-02)** — `POST /api/webhooks/wompi`, sin JWT, exento de CSRF y detrás del
limitador de HT-PAY-05:

1. Verifica el checksum (`verificarEvento`). Si no es válido, o el JSON es malformado → `401` sin
   detalle y no se encola nada.
2. **Primero encola y después responde `200`** (cola `payments`, job `wompi-event`). Si Redis falla
   responde `500` para que Wompi reintente: solo reintenta 3 veces en 24 h, así que un `200` sin
   encolar perdería la confirmación. (Difiere del webhook de Meta, que responde antes de encolar.)
3. Clave de idempotencia: `sha256(evento|transaccionId|estadoProveedor)` en hex; `jobId = wompi-<hex>`
   (sin `:`). El job lleva solo el `EventoProveedor`, nunca el body ni el `signature`.
4. El worker registra el evento en `payment_events` (un duplicado ya procesado es un no-op), resuelve
   el tenant por `reference` (ADR 0022), **re-consulta** la transacción (manda la API, no el evento)
   y aplica el resultado. Un fallo de red o 5xx al consultar relanza y BullMQ reintenta (5 intentos,
   backoff exponencial); los fallos de negocio quedan como `resultado` del evento.

## 5. Estados de la transacción y su mapeo

| Wompi (`status`) | `EstadoPago` de SofiApp | Nota |
|---|---|---|
| `PENDING` | `PENDIENTE` (sin cambio) | No es final. |
| `APPROVED` | `APROBADO` | Solo si monto, moneda y referencia coinciden (D4). |
| `DECLINED` | `RECHAZADO` | |
| `VOIDED` (solo tarjeta) | `ANULADO` si el pago estaba `PENDIENTE`; si ya estaba `APROBADO`, el estado **no cambia** y el evento queda `requiere_revision` | Estados terminales inmutables (ADR 0021). |
| `ERROR` | `ERROR` | |
| — | `EXPIRADO` | Nuestro: lo marca el barrido de HT-PAY-03 cuando `expiraEn` ya pasó y Wompi no tiene ninguna transacción para la referencia. Un `PENDING` de Wompi (PSE en curso) **no** se expira. |

⚠️ La página de seguimiento solo lista `PENDING` y los cuatro finales; no se confirmó ningún otro.
Un estado desconocido **no** debe mover el pago: se registra el evento con resultado `error`.

## 6. Aceptaciones y tokens de aceptación

**Desde ADR 0024 (HU-BILL-08).** SofiApp cobra con el **Widget / Web Checkout**, no crea
transacciones por API. Según la documentación de Wompi, en esos flujos el comercio no envía
`acceptance_token`: el pagador acepta los términos y la autorización de datos de Wompi **dentro del
checkout**. Por eso:

- El pago pide **dos** aceptaciones, ambas de SofiApp: Términos y Condiciones, y Privacidad y
  Tratamiento de Datos (Habeas Data).
- `POST /api/billing/attempts` valida solo `versionTerminosSofi` y `versionPoliticaDatos` (409 si no
  son las vigentes); ya no pide ni valida tokens de Wompi.
- `GET /api/billing/terms` devuelve solo los documentos de SofiApp con su versión y deja de consultar
  `/merchants/info`.
- En `payments.aceptaciones` los dos tokens de Wompi son **opcionales**: solo los tienen los pagos
  anteriores a HU-BILL-08.
- `obtenerTokensAceptacion()` sigue en `IPaymentProvider` (§9): la usan la sonda del panel y la
  creación de fuentes de pago (§12, ADR 0026).
- **Confirmado en sandbox el 2026-12-01: el Widget muestra y exige la aceptación de Wompi** sin
  tokens del comercio (CA 19 de HU-BILL-08, verificado por Johan). El respaldo de ADR 0024 (línea
  legal y tokens guardados en `payments.aceptaciones`) **no se aplica** al pago con Widget, y
  HT-PAY-07 se descarta (ADR 0026, decisión 1).
- **Fuente de pago (ADR 0026).** Crear una fuente por API sí exige los dos tokens de Wompi. Ese flujo
  muestra la línea legal con los `permalink` y guarda los tokens en `payment_methods.acceptance`, no
  en `payments` (§12).

Lo que sigue describe el endpoint de tokens y el contrato **anterior** (HU-BILL-02), vigente hasta
HU-BILL-08. El endpoint de tokens se reutiliza para las fuentes de pago.

- Endpoint vigente: `GET /merchants/info` con el header `x-merchant-public-key: <llave pública>`.
- ⚠️ **`GET /merchants/{public_key}` está en desuso** y, según la documentación, deja de estar
  disponible el 31 de octubre de 2026. No usarlo (la hoja de ruta lo citaba; HT-PAY-01 y HU-BILL-01
  deben usar `/merchants/info`).
- Respuesta: `data.presigned_acceptance` (`acceptance_token`, `permalink`, `type: END_USER_POLICY`) y
  `data.presigned_personal_data_auth` (`acceptance_token`, `permalink`, `type: PERSONAL_DATA_AUTH`).
- Al crear una transacción o fuente de pago se envían como `acceptance_token` y
  `accept_personal_auth`. SofiApp los guarda en `payments.aceptaciones`, junto con la versión de
  términos propia, la fecha y la IP.
- **Aceptaciones versionadas (HU-BILL-02; reemplazado por ADR 0024 en HU-BILL-08).** `GET /api/billing/terms` devuelve los dos tokens de
  Wompi (caché de 10 min por proceso) y los 3 documentos de SofiApp (términos, privacidad y
  tratamiento de datos) con su versión. `POST /api/billing/attempts` exige que `versionTerminosSofi` y
  `versionPoliticaDatos` sean las vigentes (`LEGAL_TERMS_VERSION` / `LEGAL_POLICY_VERSION`) y que
  los dos tokens sean los que Wompi devuelve hoy; si no, `409 «Los términos cambiaron; acéptalos de
  nuevo»` (antes de rechazar se refresca una vez la caché, porque los tokens rotan). La IP sale de
  `req.ip` (confiable por `TRUST_PROXY_HOPS`).
- **Retorno.** La URL de retorno que se firma es `WOMPI_REDIRECT_URL?ref=<reference>`
  (`CrearIntentoParams.redirectUrl`). La referencia es opaca y solo sirve como llave de búsqueda
  *scoped*; el `id` de transacción que agrega Wompi se ignora y ningún query param decide un estado
  (`GET /api/billing/attempts/:reference` consulta la pasarela, como máximo cada 5 s por pago).
- **Documentos legales.** `LEGAL_TERMS_URL`, `LEGAL_PRIVACY_URL` y `LEGAL_DATA_POLICY_URL`
  (default: `https://landing-page-sofiapp-final.vercel.app/#terminos`); cambiar de dominio no toca código.

## 7. Dónde se aplica en el código

| Pieza | Feature |
|---|---|
| Modelos, estados, referencia, centavos/IVA, resolución por referencia | HT-PAY-04 |
| `IPaymentProvider`, firma, cliente HTTP, validación de llaves en `env.ts` | HT-PAY-01 |
| Webhook, checksum, cola `payments` | HT-PAY-02 |
| `aplicarTransaccionProveedor` (`payment.aplicacion.ts`): único lugar que convierte una transacción en una transición (D4, mapa de estados, `ANULADO` sobre `APROBADO` → `requiere_revision`). Lo usa `workers/payment-event.processor.ts`; lo reutilizarán BILL-02 y PAY-03 | HT-PAY-02 |
| Conciliación y expiración: `reconciliation.service.ts` (consulta por referencia los `PENDIENTE` de más de `PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES`, aplica con `aplicarTransaccionProveedor(..., 'conciliacion')`, expira los vencidos sin transacción y marca `vencida` las suscripciones sin renovar); job `reconcile` de la cola `payments-reconcile` | HT-PAY-03 |
| Fuente de pago (`payment_methods`), switch de cobro automático y barrido de renovación (cola `subscription-renewal`); la confirmación reutiliza `aplicarTransaccionProveedor` (§12) | HU-BILL-04 (ADR 0026) |

## Panel de la integración (HU-BILL-01)

`GET /api/admin/billing/integracion` (solo superadmin) devuelve el proveedor, el entorno, las cuatro
llaves (`presente`, `formatoValido` según `PREFIJOS_WOMPI`, `mascara`), la URL de eventos y la de
retorno. De las llaves pública y privada se muestran el prefijo y los últimos 4 caracteres; de los
secretos, **solo** el prefijo. Nunca se devuelve una llave completa ni se muestra una con el prefijo
equivocado. `POST /api/admin/billing/integracion/prueba` sondea la conectividad
(`GET /merchants/info`) y responde `{ ok, latenciaMs, mensaje }` con un mensaje fijo por caso, nunca el
cuerpo de Wompi.

La URL de eventos sale de `API_PUBLIC_URL` + `/api/webhooks/wompi`; se registra a mano en el panel de
Wompi. Los periodos de cobro son cuatro (mensual, trimestral, semestral, anual; ADR 0023).

## 8. Variables de entorno (HT-PAY-01)

| Variable | Defecto | Nota |
|---|---|---|
| `PAYMENTS_PROVIDER` | `stub` | `wompi` activa el cliente real y vuelve obligatorias las llaves. |
| `WOMPI_ENV` | `sandbox` | `sandbox` \| `production`; fija la URL base y el prefijo esperado de las llaves. |
| `WOMPI_PUBLIC_KEY` | — | `pub_test_…` / `pub_prod_…` |
| `WOMPI_PRIVATE_KEY` | — | `prv_test_…` / `prv_prod_…` (Bearer de las consultas de transacciones). |
| `WOMPI_EVENTS_SECRET` | — | `test_events_…` / `prod_events_…` (checksum de eventos). |
| `WOMPI_INTEGRITY_SECRET` | — | `test_integrity_…` / `prod_integrity_…` (firma del checkout). |
| `WOMPI_REDIRECT_URL` | — | URL absoluta de retorno tras el checkout. |
| `WOMPI_HTTP_TIMEOUT_MS` | `8000` | Timeout por intento. |
| `LEGAL_TERMS_URL` · `LEGAL_PRIVACY_URL` · `LEGAL_DATA_POLICY_URL` | landing oficial `…/#terminos` | Documentos que acepta el admin al pagar (HU-BILL-02). |
| `LEGAL_TERMS_VERSION` · `LEGAL_POLICY_VERSION` | `2026-11` | Versión vigente; cambiarla obliga a reaceptar. |
| `BILLING_CHECKOUT_TTL_MIN` | `30` | Minutos de vigencia del intento firmado (entero de 5 a 120). |
| `LEGAL_RECURRING_URL` | landing oficial `…/#terminos` | Documento de la autorización de cobro recurrente (HU-BILL-04, ADR 0026). |
| `LEGAL_RECURRING_VERSION` | `2026-12` | Versión vigente de esa autorización. Cambiarla no invalida las tarjetas ya guardadas, y no se sube `LEGAL_TERMS_VERSION`. |
| `RENEWAL_DAYS_BEFORE` | `3` | Días antes de `vigenciaHasta` en que el barrido cobra la renovación (HU-BILL-04). |
| `RENEWAL_RETRY_AFTER_HOURS` | `24` | Horas hasta el único reintento de una renovación fallida (HU-BILL-04). Entero de 1 a 72 y menor que `RENEWAL_DAYS_BEFORE × 24`, o el arranque falla. |
| `RATE_LIMIT_PAYMENT_METHOD_MAX` | `5` | Guardados de tarjeta por tenant del token cada 10 min (HU-BILL-04). |

Con `PAYMENTS_PROVIDER=wompi` el arranque falla si falta cualquiera (salvo timeout) o si un prefijo no
corresponde a `WOMPI_ENV`; el mensaje nombra la variable pero nunca imprime su valor.
URL base: `https://sandbox.wompi.co/v1` o `https://production.wompi.co/v1`.

## 9. Contrato de `IPaymentProvider`

Código en `apps/backend/src/integrations/payments/`. Ninguna operación recibe `tenantId` ni toca Mongo.

| Operación | Wompi | Auth |
|---|---|---|
| `crearIntento({ reference, amountInCents, expiraEn })` | local: firma de integridad (sin red) | — |
| `obtenerTokensAceptacion()` | `GET /merchants/info` | `x-merchant-public-key` |
| `consultarTransaccion(id)` | `GET /transactions/{id}` (404 → `AppError` 404) | `Bearer` llave privada |
| `buscarPorReferencia(ref)` | `GET /transactions?reference=` (vacío/404 → `null`; varias → la más reciente) | `Bearer` llave privada ⚠️ por confirmar |
| `verificarEvento(body, checksumCabecera?)` | local, síncrona: checksum con `timingSafeEqual` | `WOMPI_EVENTS_SECRET` |
| `createPaymentSource(token, customerEmail, acceptance)` *(HU-BILL-04)* | `POST /payment_sources` (token de otro entorno → 400 sin red) | `Bearer` llave privada |
| `getPaymentSource(id)` *(HU-BILL-04)* | `GET /payment_sources/{id}`: estado y `public_data` (`bin`, `last_four`, `exp_month`, `exp_year`; `null` si faltan) | `Bearer` llave privada |
| `chargePaymentSource({ paymentSourceId, reference, amountInCents, currency, customerEmail, recurrent })` *(HU-BILL-04)* | `POST /transactions` con `payment_source_id` numérico, `installments: 1` y firma sin expiración | `Bearer` llave privada |

`crearIntento` exige referencia válida, monto entero seguro ≥ 1 y `expiraEn` entre 1 minuto y 24 h.
Las dos operaciones de HU-BILL-04 son `POST`: nacen **sin reintento** (ver la política de abajo) para
no duplicar una fuente ni un cobro.
El stub (`createStubPaymentProvider`) expone además `sembrarTransaccion` y `construirEventoFirmado`.

**Política de `POST` (HU-BILL-04):** un solo intento, nunca reintentado (ni timeout, ni red, ni 429, ni
5xx). `400`/`422` → `AppError` 422 «La pasarela rechazó la operación» (el servicio lo traduce a su
mensaje); el resto se mapea como en `GET`. Log solo `{ ruta, status }`.

**Política de reintentos:** solo `GET`; hasta 2 reintentos con backoff `250 · 2^n` ms ante error de
red, timeout, 429 y 5xx. Timeout final → 504; red/5xx/429 agotados y 4xx inesperado → 502;
401/403 → 503 genérico (llaves mal configuradas, se registra solo `{ ruta, status }`); 404 → 404. Los
mensajes nunca incluyen llaves, cuerpos, cabeceras ni query.

## 10. Vectores de prueba reproducibles

Propios, no de Wompi: validan la fórmula documentada, no su aceptación por Wompi.

- **Firma de integridad** — `reference=SOFI-AAAAAAAAAAAAAAAAAAAAAAAA`, `amountInCents=11900000`,
  `COP`, `expirationTime=2026-11-19T20:28:50.000Z`, secreto `test_integrity_secretodeprueba`:
  `printf '%s' 'SOFI-AAAAAAAAAAAAAAAAAAAAAAAA11900000COP2026-11-19T20:28:50.000Ztest_integrity_secretodeprueba' | sha256sum`
  → `4c0eb341acc4a19d56488b7e42fb5b37424b5790709d64202d777823a8722a39`.
- **Firma sin expiración** (cobro con fuente, HU-BILL-04) — `reference=SOFI-BBBBBBBBBBBBBBBBBBBBBBBB`,
  `amountInCents=11900000`, `COP`, secreto `test_integrity_VECTOR`:
  `printf '%s' 'SOFI-BBBBBBBBBBBBBBBBBBBBBBBB11900000COPtest_integrity_VECTOR' | sha256sum`
  → `bf3ba9d4a2905e11685f3ea987e6b3649f1f1ea558f1e73d43422b9532ea096f`.
- **Checksum de evento** — propiedades `transaction.id`, `transaction.status`,
  `transaction.amount_in_cents` = `1234-1668624786-37890`, `APPROVED`, `11900000`, `timestamp=1668624786`,
  secreto `test_events_secretodeprueba`:
  `printf '%s' '1234-1668624786-37890APPROVED119000001668624786test_events_secretodeprueba' | sha256sum`
  → `303b8490301963ee486c72006652759ea5b6d283070d3f97f3f0a21cf9789674`.

**Probar el webhook con el stub** (`PAYMENTS_PROVIDER=stub`): `sembrarTransaccion` + `construirEventoFirmado`
generan un `{ body, checksum }` válido. Con él:
`curl -X POST localhost:<port>/api/webhooks/wompi -H 'Content-Type: application/json' -H 'X-Event-Checksum: <checksum>' -d @evento.json`
→ `200`, y el job se ve procesado en el log del worker. (El stub vive en memoria de cada proceso:
para un flujo real de extremo a extremo se necesita Wompi sandbox.)

**Prueba de contrato** (`wompi.contract.test.ts`): opcional, con `WOMPI_CONTRACT_TEST=1` y llaves de
sandbox. Cierra las incógnitas pendientes (mayúsculas del checksum, autenticación de
`/transactions?reference=`, estados adicionales). Aún no se ha ejecutado.

## 11. Seguridad (HT-PAY-05)

**Cabeceras de la API.** `helmet` es el primer middleware de `app.ts`: CSP `default-src 'none'`,
`frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, HSTS de 180 días **sin** `includeSubDomains`
ni `preload` (eso lo decide Cloudflare/Nginx) y `Cross-Origin-Resource-Policy: cross-origin`, porque la
media se pide como `<img>` desde otro origen.

**IP real.** `TRUST_PROXY_HOPS` (0–5, defecto `1`) fija en cuántos proxies confía Express. `1` con
Nginx; `2` con Cloudflare proxied delante. Un valor mayor del real permite falsificar la IP con
`X-Forwarded-For`; uno menor deja a todos con la IP del proxy.

**Límites de peticiones** (`express-rate-limit` con store en Redis, conexión `ioredis` propia):

| Limitador | Clave | Ventana y máximo | Prefijo Redis |
|---|---|---|---|
| Webhook `/api/webhooks/wompi` | IP (`req.ip`) | 1 min · `RATE_LIMIT_WEBHOOK_PAGOS_MAX` (120) | `rl:pagos:webhook:` |
| Creación de intentos | `tenantId` **del token** | 10 min · `RATE_LIMIT_INTENTOS_MAX` (10) | `rl:pagos:intentos:` |
| Guardar tarjeta (HU-BILL-04) | `tenantId` **del token** | 10 min · `RATE_LIMIT_PAYMENT_METHOD_MAX` (5) | `rl:billing:payment-method:` |

El del webhook se monta antes de `express.json()` (corta el abuso sin parsear el cuerpo). El de
intentos va entre `authorize` y `validate` y solo lee `req.user`: ni cabeceras ni cuerpo cambian la
cubeta, y dos empresas detrás de la misma IP no se pisan.

**Fallo abierto.** Si Redis no responde, la petición **pasa** y se registra
(`Rate limit: store no disponible`, solo con el nombre del limitador). Wompi reintenta el webhook
solo 3 veces en 24 h: un 5xx por un Redis caído perdería confirmaciones de pagos reales. La defensa
real del webhook es el checksum (HT-PAY-02), no el límite.

**Redacción de logs.** `logger.info|warn|error` oculta con `[REDACTADO]` el valor de una lista cerrada
de claves (`authorization`, `cookie`, `token`, `secret`, `signature`, `checksum`, `email`, `phone`,
`documento`…; ver `utils/log-redaction.ts`), por **nombre exacto** y no por subcadena, y sustituye en
cualquier texto las llaves de Wompi, `Bearer …`, JWT y correos. Conserva `key`, `tokens`,
`phoneNumberId`, `reference` y `tenantId`. Es defensa en profundidad: la regla sigue siendo no
registrar PII ni secretos (no cubre `console.*` directo).

**CSP del SPA** (`apps/frontend/vercel.json`, modo bloqueo, sin `Report-Only`). Un test la comprueba
directiva por directiva. Orígenes admitidos:

| Origen | Por qué |
|---|---|
| `checkout.wompi.co` | `widget.js` (script), el iframe del Widget y el `<form>` GET del Web Checkout |
| `*.wompi.co` (connect) | el Widget consulta la API (`sandbox.`/`production.`/`checkout.`) |
| `connect.facebook.net` | `src/lib/facebook-sdk.ts` carga el SDK de Embedded Signup |
| `*.facebook.com`, `graph.facebook.com` | frames/popup y llamadas del SDK |
| `api.sofiapp.co` (https + wss) | `apiClient`, Socket.IO y la media de `/api/media/:id` |
| `*.digitaloceanspaces.com` | destino de la redirección prefirmada de la media |
| `cdn.jsdelivr.net` | `frimousse` descarga los datos de emojis |
| `blob:`, `data:` | notas de voz, previsualizaciones y SVG inlinados por Vite |
| `style-src 'unsafe-inline'` | Radix, `sonner` y `@xyflow/react` inyectan estilos; es el único `unsafe-inline` y no cubre scripts |

No se define `Cross-Origin-Opener-Policy` (el popup de Embedded Signup necesita `window.opener`). El
Widget puede cargar recursos propios fuera de esta lista: HT-PAY-06 la contrasta en sandbox. Los
frames anidados en el iframe de Wompi (3-D Secure) no los gobierna esta CSP.

**Solo la llave pública en el frontend.** `VITE_WOMPI_PUBLIC_KEY` es la única variable de Wompi
tipada. `pnpm --filter @sofiapp/web build` termina con `scripts/check-bundle-secrets.mjs`, que falla
(código 1, sin imprimir el valor) si el bundle contiene `prv_…`, `*_events_…` o `*_integrity_…`, o si
existe una `VITE_*` con `PRIVATE`, `SECRET`, `INTEGRITY` o `EVENTS` en el nombre.

## 12. Fuentes de pago y cobro recurrente (ADR 0026)

> Base del cobro automático (HU-BILL-04 backend, HU-BILL-12 UI). HU-BILL-04 la contrastó con la
> documentación vigente de Wompi el 2026-12-04 (plan de HU-BILL-04 §0). Quedan ⚠️ la
> verificación en sandbox del modo tokenización del Widget (§12.1), si el `customer_email` del cobro debe coincidir con el de la
> fuente y qué devuelve un cobro no-COF derivado a 3DS: los cierran la prueba de contrato y HT-PAY-06.

### 12.1 Tokenización con el Widget

- El principal escribe la tarjeta en el **Widget de Wompi en modo tokenización**
  (`https://checkout.wompi.co/widget.js`, con la llave pública). El Widget devuelve un **token de
  tarjeta de un uso** (`tok_test_…` / `tok_prod_…`) y no crea ninguna transacción.
- El SPA solo recibe ese token y lo manda a `POST /api/billing/payment-method`. El número, la fecha y
  el CVC nunca pasan por el SPA ni por el backend (PCI SAQ-A, ADR 0026 §2).
- **Prohibido:** un formulario propio de tarjeta y `POST /v1/tokens/cards` desde el SPA. Ese endpoint
  existe con la llave pública, pero pone el número en una página de SofiApp.
- **Respaldo**, si el Widget no ofrece el modo tokenización: el **Web Checkout** de Wompi, también
  alojado por Wompi. Nunca un formulario propio.
- **Modo elegido (HU-BILL-12, opción B).** El único modo de tokenización documentado es el embed
  `<form method="POST" action="…"><script src="https://checkout.wompi.co/widget.js" data-render="button"
  data-widget-operation="tokenize" data-public-key="pub_…"></script></form>`. `new WidgetCheckout({…})`
  (el de `openCheckout`, para pagar) no tokeniza. El SPA lo monta en `lib/wompi-tokenize.ts`
  (`tokenizeCard(publicKey)`) dentro de un contenedor oculto fuera del `Dialog`, pulsa el botón que
  pinta el script y **intercepta el envío** sin navegar.
- **Lo que hace el Widget (leído del bundle público `widget.js`, 2026-12-05).** Al terminar
  (`finishtokenization`) cierra su modal y agrega al formulario dos campos ocultos,
  `payment_source_token` (el token) y `payment_source_type`, y llama a `HTMLFormElement.submit()`, que
  **no dispara el evento `submit`**: por eso el adaptador sustituye `submit` en la instancia del
  formulario y además escucha el evento. Solo se lee `payment_source_token` y se valida con
  `^tok_(test|prod)_…`; lo demás se descarta. El botón del script lleva un `click` que abre el modal,
  así que un `click()` programático lo abre. No hay evento de cierre sin tokenizar: el adaptador
  detecta que el modal `.waybox-modal` vuelve a `hidden` (≈1 s después de cerrar) y resuelve `closed`.
- ⚠️ **Sin confirmar en sandbox (lo verifica Johan en el navegador):** el prefijo exacto del token de
  sandbox (se espera `tok_test_…`; si no cumple la regex, el adaptador lo rechaza), que el cierre se
  detecte como se describe y que el modo no cargue otros orígenes aparte de `checkout.wompi.co`. Si el
  modo tokenización cargara otro origen, se agrega a la CSP (§11) con su test.
- La CSP del SPA (§11) ya admite `checkout.wompi.co` y `*.wompi.co`.

### 12.2 Crear la fuente de pago

`POST /v1/payment_sources` con la llave privada (`Bearer`). Cuerpo:

```jsonc
{
  "type": "CARD",
  "token": "tok_test_…",                  // el del Widget; SofiApp no lo guarda
  "customer_email": "…",                   // correo del principal
  "acceptance_token": "…",                 // presigned_acceptance de GET /merchants/info
  "accept_personal_auth": "…"              // presigned_personal_data_auth (Habeas Data)
}
```

- **Los dos tokens de aceptación son obligatorios** en este flujo (ADR 0026 §3). El backend los toma
  de `obtenerTokensAceptacion()` (§6). El usuario los ve antes de guardar: el diálogo muestra «Al
  guardar tu tarjeta aceptas los términos y la autorización de datos de Wompi», con los dos
  `permalink`.
- Además, la **autorización de cobro recurrente** de SofiApp, en una casilla obligatoria:
  `LEGAL_RECURRING_URL`, `LEGAL_RECURRING_VERSION`, fecha e IP. Una versión distinta de la vigente
  responde 409.
- De la respuesta se guarda en `payment_methods` solo `id` (como `providerPaymentSourceId`), la marca,
  los últimos 4 y el vencimiento si viene. El resto se descarta (ver `docs/data-model.md`).
- **Verificado (2026-12-04):** la respuesta del `POST` es `{ id, public_data: { type }, type, status }`
  y **no** trae datos de la tarjeta; se leen con `GET /v1/payment_sources/{id}`, cuyo `public_data` trae
  `bin`, `last_four`, `exp_month`, `exp_year` y `card_holder`. **No hay `brand` documentado:** la marca
  se deriva del `bin` (Visa `4…`; Mastercard `51–55…` o `2221–2720…`; otra → `422`). `bin` y
  `card_holder` nunca se guardan. Estados: `AVAILABLE`, `PENDING`, `DECLINED`, `ERROR`, `VOIDED`; solo
  `AVAILABLE` se guarda. Si nace `PENDING` se consulta cada 2 s hasta 10 s; si sigue `PENDING` (desafío
  3DS al titular) responde `422` y no guarda nada (decisión 2026-12-05). Token no aprobado →
  `UNPROCESSABLE` → `422`. Con `exp_month`/`exp_year` la UI avisa si la tarjeta vence antes del
  próximo cobro (`cardExpiresBeforeNextCharge`).
- Es un `POST`: **sin reintento** automático (§9). Un timeout se reporta como error y el principal
  vuelve a intentarlo.

### 12.3 Transacción con la fuente (renovación)

`POST /v1/transactions` con la llave privada. Cuerpo esperado:

```jsonc
{
  "amount_in_cents": 11900000,             // del plan, nunca del cliente (ADR 0021 §3)
  "currency": "COP",
  "reference": "SOFI-…",                   // referencia nueva por intento (ADR 0021 §8, ADR 0022)
  "customer_email": "…",
  "payment_source_id": 12345,              // providerPaymentSourceId de la tarjeta activa del MISMO tenant
  "payment_method": { "installments": 1 },
  "recurrent": true,                       // cobro recurrente con tarjeta guardada (COF)
  "signature": "…"                         // firma de integridad (§3)
}
```

- La crea el barrido `subscription-renewal` (HU-BILL-04) después de guardar el `payment`
  `PENDIENTE` con `origin: 'renewal'`. La confirmación **no cambia**: `transaction.updated` por el
  webhook (§4), re-consulta y conciliación, todo por `aplicarTransaccionProveedor` (§7).
- Es un `POST`: **sin reintento** automático. El único reintento es el de negocio (ADR 0026 §8): una
  vez, `RENEWAL_RETRY_AFTER_HOURS` después, con una referencia nueva.
- **Verificado (2026-12-04):** `recurrent: true` marca el cobro como COF (mismo monto periódico),
  solo para Visa/Mastercard con procesador RBM; si no aplica, sale como no-COF. La firma aparece en el
  ejemplo y no se dice si es obligatoria con COF: SofiApp la envía **siempre**, sin `expirationTime`
  (vector en §10). El `customer_email` del cobro es el `billingEmail` del perfil fiscal congelado en el
  pago (`payment_methods` no guarda correos).
- ⚠️ Queda para la prueba de contrato / HT-PAY-06: si Wompi exige que ese correo coincida con el de la
  fuente (si lo exige, se usa el correo actual del `createdBy` de la tarjeta) y qué devuelve un cobro
  no-COF derivado a 3DS.

### 12.4 3-D Secure en fuentes de pago

- Un cobro desatendido no puede completar un desafío 3DS: no hay titular presente.
- El **3DS para fuentes de pago se activa con el equipo de fraude de Wompi**. Es un paso del checklist
  de salida a producción (HT-PAY-06).
- Un cobro que queda `PENDING` (3DS u otra espera) es «en curso» para el barrido: no crea otro
  intento, la conciliación nunca lo expira y lo cierran el webhook o la conciliación. Con 3RI
  (cobros iniciados por el comercio, Mastercard) no se espera desafío. Si nunca se resuelve y la
  vigencia pasa, aplica el vencimiento de siempre. Nunca se trata como aprobado sin la API.

### 12.5 Eventos

- La renovación se confirma con el mismo `transaction.updated` de siempre. Su `reference` resuelve el
  tenant (ADR 0022).
- Las fuentes de tarjeta se crean de forma síncrona. Los eventos de tokens que documenta Wompi para
  otros medios (Nequi, Bancolombia) quedan fuera: solo se aceptan tarjetas.
- **Verificado (2026-12-04):** Wompi solo emite `transaction.updated`, `nequi_token.updated` y
  `bancolombia_transfer_token.updated`; **ninguno** para fuentes de tarjeta. El webhook no cambia: los
  dos últimos siguen registrándose como no soportados.
- No hay endpoint documentado para anular una fuente: borrar la tarjeta es lógico en SofiApp y la
  fuente queda inservible sin la llave privada.
