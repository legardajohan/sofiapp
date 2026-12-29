# Modelo de Datos — SofiApp (MongoDB)

> Fuente de verdad de datos. Todos los esquemas (salvo `tenants` y el `User` global del
> Superadmin) llevan `tenantId` obligatorio e indexado. Tipos en notación conceptual; en código
> son schemas Mongoose tipados con `I<X>` / `I<X>Document`.

## Convenciones

- `_id`: `ObjectId`. `createdAt`/`updatedAt`: `ISODate` vía `{ timestamps: true }`.
- `tenantId`: `{ type: ObjectId, ref: 'Tenant', required: true, index: true }`.
- Índices compuestos `{ tenantId, <campo> }` para rendimiento y para reforzar el aislamiento.
- Campos sensibles (`passwordHash`, tokens) con `select: false` y/o cifrados at-rest.

---

## tenants
```js
{
  _id: ObjectId,
  nombre: String,                 // requerido
  slug: String,                   // único, referencia interna (ej. "acme")
  nit: String,                    // identificador fiscal (CO: NIT). opcional
  contacto: { email: String, telefono: String },
  estado: "activo" | "suspendido" | "prueba",   // default "prueba"
  planId: ObjectId,               // ref Plan
  // configuración de captura por IA específica del tenant
  camposCaptura: [ { key: String, label: String, tipo: "string"|"number"|"enum", opciones: [String] } ],
  kbVersion: Number,              // default 1. Contador de cambios de contenido en la KB; invalida
                                   // la caché exacta de respuestas de IA (HU-KB-03)
  // HU-FLOW-02: recordatorio de inactividad antes de que expire la ventana de 24 h. Política de
  // la empresa sobre TODAS sus conversaciones (no un paso de un flujo), así que también cubre las
  // que nunca entraron a un flujo activo. `activo` arranca en `false`.
  recordatorio: {
    activo: Boolean,               // default false
    antelacionMinutos: Number,     // default 120; Zod exige 15..1440 al escribir
    texto: String?,
    templateId: ObjectId?,         // ref WhatsAppTemplate; debe estar APPROVED
  },
  // HU-OMNI-07: límite de las notas de voz de los asesores. Opcional y SIN defaults en el schema:
  // un campo ausente significa "usa el default" (300 s, 16 MB). Lo edita el superadmin; el tope
  // efectivo nunca supera MEDIA_MAX_BYTES_AUDIO ni los 16 MB de Meta.
  notasDeVoz: {
    maxDuracionSegundos: Number?,  // Zod exige 5..900
    maxBytes: Number?,             // Zod exige 100 KB..16 MB
  }?,
  // HU-MARK-07: zona IANA de la empresa. Única fuente para resolver días de calendario del tenant
  // (rango personalizado de la audiencia «mensajes recientes»). La edita su admin con
  // PATCH /api/tenants/me/ajustes. Ausente en tenants anteriores = default.
  zonaHoraria: String,            // default "America/Bogota"
  // HU-BILL-02: datos para la factura DIAN, editados por el usuario principal con
  // PUT /api/billing/fiscal-profile. Opcional hasta que se guarda; con NIT sincroniza `nit`.
  fiscalProfile: {
    documentType: "NIT" | "CC" | "CE" | "PP",
    documentNumber: String,       // solo dígitos para NIT/CC; alfanumérico para CE/PP
    checkDigit: String | null,    // 1 dígito, solo NIT (módulo 11 DIAN)
    legalName: String, billingEmail: String, phone: String,
    address: String, state: String, city: String,   // texto libre (sin DIVIPOLA)
    taxResponsibilities: ("O-13" | "O-15" | "O-23" | "O-47" | "R-99-PN")[],   // ≥ 1
    updatedAt: Date
  }?,
  createdAt, updatedAt
}
// Índices: { slug: 1 } unique
```

## plans  (catálogo GLOBAL — sin tenantId, como tenants)
```js
{
  _id: ObjectId,
  nombre: String,                 // único. ej. "Básico", "Estándar", "Pro"
  limites: {
    usuarios: Number,             // total acumulado de usuarios del tenant
    mensajesMes: Number,          // mensajes OUTBOUND por periodo (YYYY-MM)
    leads: Number,                // total acumulado de clientes/leads del tenant
    campanasMes: Number           // campañas lanzadas por periodo
  },
  precio: Number,                 // USD, REFERENCIA del costeo (no es lo que se cobra)
  precios: {                      // COP con IVA incluido, Decimal128, todos opcionales (ADR 0023)
    mensual: Decimal128?, trimestral: Decimal128?, semestral: Decimal128?, anual: Decimal128?
  },                              // `pagable` (activo + algún precio) es derivado, no se persiste
  costoEstimado: Number?,         // para rentabilidad: margen = precio - costoEstimado
  activo: Boolean,                // default true
  tier: Number,                   // nivel, entero >= 1 (Starter 1, Pro 2, Enterprise 3); obligatorio
                                  // en los planes nuevos; ordena el catálogo (ADR 0024, HU-SAAS-04)
  featured: Boolean,              // default false; plan destacado (borde brillante). Uno solo (ADR 0024)
  createdAt, updatedAt
}
// Índices: { nombre: 1 } unique
//          { featured: 1 } unique parcial { featured: true }  (un solo destacado; red de seguridad
//          de la transacción que desmarca los demás)
```
> `savingsPct` por periodo (ahorro frente a pagar el mensual los mismos meses) es **derivado**: lo
> calcula el backend en el catálogo con `decimal.js`, redondeado hacia abajo, `null` en el mensual o
> sin precio mensual o si no hay ahorro. No se persiste (ADR 0024).

## tenant_usage  (contadores de consumo por empresa y periodo — HU-SAAS-02)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required, index
  periodo: String,                // 'YYYY-MM' (UTC). El cambio de periodo reinicia los contadores.
  mensajesMes: Number,            // default 0. $inc atómico en cada envío outbound
  campanasMes: Number,            // default 0. $inc atómico al lanzar una campaña
  createdAt, updatedAt
}
// Índices: { tenantId: 1, periodo: 1 } unique
// NOTA: usuarios y leads NO se guardan aquí; se derivan con countDocuments scoped al consultar.
```

## subscriptions  (suscripción del tenant — HT-PAY-04)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required; UNIQUE (una por tenant)
  estado: "sin_plan" | "activa" | "vencida",   // default "sin_plan"
  planId: ObjectId | null,        // ref Plan
  planVersion: Number | null,
  periodo: "mensual" | "trimestral" | "semestral" | "anual" | null,
  vigenciaDesde: Date | null,
  vigenciaHasta: Date | null,
  origen: "pago" | "manual" | null,
  ultimoPagoId: ObjectId | null,  // ref Payment
  renovacionAutomatica: Boolean,  // default false; switch «Cobro automático» (HU-BILL-04, ADR 0026).
                                  // Solo true con una payment_method activa; borrar la tarjeta lo apaga
  renewalIssue: {                 // ADR 0026 §9: motivo por el que el barrido NO creó el cobro
    code: "price_missing" | "plan_inactive",   // sin precio para el periodo vigente | plan inactivo
    detectedAt: Date
  } | null,                       // default null; se limpia al crear un cobro de renovación o al
                                  // aprobarse un pago de la suscripción
  activatedBy: ObjectId | null,   // ref User; superadmin en activación manual, null si fue por pago (HU-BILL-03)
  activatedAt: Date | null,       // cuándo se activó o renovó por última vez
  planChangedBy: ObjectId | null, // ref User (superadmin) del último «Cambiar plan» (ADR 0024, HU-SAAS-05)
  planChangedAt: Date | null,     // cuándo; «Cambiar plan» no toca periodo ni vigencia
  createdAt, updatedAt
}
// Índices: { tenantId: 1 } unique
//          { estado: 1, vigenciaHasta: 1 }  — barrido de HT-PAY-03 (marca `vencida`); cross-tenant,
//          NO empieza por tenantId: el barrido solo proyecta { _id, tenantId } (multi-tenancy.md §5)
```
> Lectura perezosa: un tenant sin documento está `sin_plan` y preguntarlo no escribe nada. La
> activación (HU-BILL-03) escribe el documento: un pago `APROBADO` (misma transacción que la
> transición del pago, idempotente por `ultimoPagoId`) o la activación manual del superadmin
> (`origen: "manual"`, no toca `ultimoPagoId`). El barrido de HT-PAY-03 (job `reconcile`, cola
> `payments-reconcile`) pasa `activa` → `vencida` cuando `vigenciaHasta < now`, con escritura condicional,
> sin cambiar nada más de la suscripción ni el `estado` del tenant. «Cambiar plan» del superadmin
> (HU-SAAS-05) solo reescribe `planId`, `planVersion` y la fotografía contratada del tenant, y anota
> `planChangedBy`/`planChangedAt`; sin documento responde 409 (ADR 0024).
> **Renovación (HU-BILL-04, ADR 0026):** el barrido `subscription-renewal` lee cross-tenant las
> `activa` con `renovacionAutomatica: true` y `vigenciaHasta` a `RENEWAL_DAYS_BEFORE` días o menos,
> proyectando solo `{ _id, tenantId }` (mismo índice `{ estado, vigenciaHasta }`). Nunca cambia
> `planId` ni `periodo`.

## payments  (intentos de pago — HT-PAY-04, ADR 0021)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  reference: String,              // "SOFI-<base32 de 24>", opaca y aleatoria; UNIQUE global
  providerTransactionId: String | null,   // id de la transacción en Wompi; UNIQUE parcial
  amountInCents: Number,          // entero >= 1: lo que se firma y se cobra
  currency: "COP",
  planId: ObjectId, planVersion: Number,
  periodo: "mensual" | "trimestral" | "semestral" | "anual",
  precio: {                       // snapshot inmutable (no retroactividad)
    totalCop: Decimal128, baseCop: Decimal128, ivaCop: Decimal128, ivaPct: String   // "19"
  },
  estado: "PENDIENTE" | "APROBADO" | "RECHAZADO" | "ANULADO" | "ERROR" | "EXPIRADO",
  metodo: String | null,          // CARD, PSE, NEQUI…
  detalleProveedor: String | null,        // máx. 500
  aceptaciones: {                 // términos y Habeas Data de SofiApp (ADR 0024). Obligatorio salvo
                                  // en origin "renewal" (HU-BILL-04): ahí está AUSENTE
    versionTerminosSofi, versionPoliticaDatos, aceptadoEn: Date, ip: String,
    tokenAceptacionWompi?, tokenDatosPersonalesWompi?   // opcionales desde ADR 0024: la aceptación de
                                  // Wompi la recoge su Widget; solo los traen los pagos anteriores
  },
  // HU-BILL-02: copia del perfil fiscal al crear el intento (para la factura DIAN, HU-BILL-07).
  // Un cambio posterior del perfil no altera lo que se factura. Ausente en pagos anteriores.
  fiscalData: {
    documentType, documentNumber, checkDigit, legalName, billingEmail, phone,
    address, state, city, taxResponsibilities: [String]
  }?,
  expiraEn: Date,
  intentadoPor: ObjectId,         // ref User (usuario principal, AUTH-05)
  finalizadoEn: Date | null,
  origenTransicion: "webhook" | "conciliacion" | "consulta" | null,
  // ADR 0026 (HU-BILL-04): cobro automático. Campos nuevos en inglés (regla 8).
  origin: "checkout" | "renewal", // default "checkout"; los pagos anteriores se leen como "checkout"
  renewalFor: Date | null,        // solo renewal: la vigenciaHasta que se renueva (identifica el ciclo)
  renewalAttempt: 1 | 2 | null,   // solo renewal: 1 = cobro, 2 = único reintento tras cualquier final
                                  // no aprobado (RECHAZADO, ERROR, EXPIRADO o ANULADO)
  paymentMethodId: ObjectId | null,   // solo renewal: ref PaymentMethod con la que se cobró
  createdAt, updatedAt
}
// Índices: { reference: 1 } unique · { providerTransactionId: 1 } unique parcial ($type: string)
//          { tenantId: 1, createdAt: -1 }
//          { tenantId: 1, estado: 1 } UNIQUE parcial { estado: 'PENDIENTE' } (un PENDIENTE por tenant)
//          { estado: 1, expiraEn: 1 }  (barrido de HT-PAY-03; cross-tenant, no empieza por tenantId)
//          { tenantId: 1, renewalFor: 1, renewalAttempt: 1 } UNIQUE parcial { origin: 'renewal' }
//              (un cobro por intento y ciclo: dos workers nunca cobran dos veces, ADR 0026 §7)
```
> Los estados terminales son inmutables: la transición es una escritura condicional sobre
> `estado: 'PENDIENTE'`. `amountInCents` y `precio.*` salen del mismo string COP con `decimal.js`.
> Un pago `renewal` cobra el mismo plan y periodo de la suscripción al precio actual (snapshot en
> `precio`), y se confirma por el mismo camino que un `checkout` (`aplicarTransaccionProveedor`). El
> **Detalle del pago `renewal` (HU-BILL-04):** `expiraEn` = creación + 60 min (constante
> `RENEWAL_PAYMENT_TTL_MINUTES`: supera con holgura el timeout del `POST` y libera pronto el índice de un
> solo `PENDIENTE`); `intentadoPor` = `createdBy` de la tarjeta con la que se cobra; `aceptaciones`
> **ausente** (el cobro se apoya en la autorización recurrente de la tarjeta, enlazada por
> `paymentMethodId` → `payment_methods.acceptance`; copiar las del último pago inventaría una
> aceptación); `fiscalData` = copia del perfil fiscal vigente al crear el pago, como el `checkout`. Un
> `POST` a Wompi fallido deja el pago `PENDIENTE` y la conciliación lo expira tras `expiraEn`; ese
> `EXPIRADO` cuenta como fallo para el reintento. Un intento manual nunca reutiliza ni expira un
> `renewal` `PENDIENTE` (409).

## payment_methods  (tarjeta guardada para el cobro automático — HU-BILL-04, ADR 0026)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index; solo por el repositorio scoped
  provider: "wompi",
  type: "CARD",                   // solo tarjetas (Nequi, PSE y Bancolombia fuera de alcance)
  providerPaymentSourceId: String,    // id de la fuente en Wompi (POST /v1/payment_sources)
  brand: String,                  // marca que reporta Wompi (VISA, MASTERCARD)
  last4: String,                  // 4 dígitos
  expMonth: Number | null,        // 1–12, si Wompi lo devuelve (aviso de tarjeta por vencer)
  expYear: Number | null,         // 4 dígitos, si Wompi lo devuelve
  status: "active" | "removed",
  acceptance: {                   // ADR 0026 §3; evidencia del consentimiento
    recurringVersion: String,     // LEGAL_RECURRING_VERSION aceptada
    acceptedAt: Date,
    ip: String,                   // req.ip (TRUST_PROXY_HOPS)
    wompiAcceptanceToken: String,       // acceptance_token enviado a Wompi (obligatorio aquí)
    wompiPersonalDataAuthToken: String  // accept_personal_auth enviado a Wompi (obligatorio aquí)
  },
  createdBy: ObjectId,            // ref User (usuario principal)
  removedAt: Date | null,
  removedBy: ObjectId | null,     // ref User
  createdAt, updatedAt
}
// Índices: { tenantId: 1, status: 1 } UNIQUE parcial { status: 'active' } (una activa por tenant)
//          { providerPaymentSourceId: 1 } unique
```
> **Nunca** se guarda el token de la tarjeta (`tok_…`), el número, el CVC, el titular ni el cuerpo de
> la respuesta de Wompi. Guardar una tarjeta nueva marca la anterior `removed` en la misma
> transacción. Borrar es lógico (`removed`) y apaga `subscriptions.renovacionAutomatica` en la misma
> transacción. El aviso de «tarjeta vence antes del próximo cobro» se deriva al leer, no se guarda.

## invoices  (factura electrónica DIAN de cada pago aprobado — HU-BILL-07)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  paymentId: ObjectId,            // ref Payment; UNIQUE global (una factura por pago aprobado)
  status: "pending_issue" | "issued",
  provider: "manual",             // IInvoiceProvider (fase de crecimiento: proveedor con API)
  buyer: {                        // snapshot de payment.fiscalData; null en pagos previos a HU-BILL-02
    documentType, documentNumber, checkDigit, legalName, billingEmail, phone,
    address, state, city, taxResponsibilities: [String]
  } | null,
  issuer: { legalName, nit, checkDigit, address, city, email },   // snapshot de INVOICE_ISSUER_*
  concept: String,                // español, máx. 300: "Suscripción SofiApp — Plan <nombre> — <Periodo>"
  planId: ObjectId, planVersion: Number,
  period: "mensual" | "trimestral" | "semestral" | "anual",       // legado, copia de payment.periodo
  paymentReference: String, paidAt: Date,
  currency: "COP",
  vatRatePct: String,             // "19" (INVOICE_VAT_RATE_PCT, IVA incluido en el precio)
  baseAmount: Decimal128, vatAmount: Decimal128, totalAmount: Decimal128,   // base + IVA = total al centavo
  number: String | null,          // prefijo + consecutivo DIAN, en mayúsculas
  cufe: String | null,            // 96 hex en minúsculas
  pdfKey: String | null, xmlKey: String | null,   // DO Spaces privado; nunca salen del backend
  issuedAt: Date | null, issuedBy: ObjectId | null,   // issuedBy = userId del superadmin
  createdAt, updatedAt
}
// Índices: { paymentId: 1 } unique · { tenantId: 1, paymentId: 1 }
//          { number: 1 } y { cufe: 1 } unique parciales ($type: string; un solo emisor)
//          { status: 1, createdAt: 1 }  (cola del superadmin; cross-tenant, no empieza por tenantId)
```
> Nace `pending_issue` dentro de la transacción de activación por pago (upsert con `$setOnInsert`,
> idempotente por `paymentId`). La activación manual no factura. Pasa a `issued` con una escritura
> condicional sobre `status: 'pending_issue'` y ya no se modifica. Clave de los archivos:
> `<tenantId>/invoices/<invoiceId>/<uuid>.<pdf|xml>`.

## payment_events  (log GLOBAL append-only de eventos de Wompi — HT-PAY-04, ADR 0022)
```js
{
  _id: ObjectId,
  claveIdempotencia: String,      // UNIQUE; la deriva HT-PAY-02
  evento: String,                 // "transaction.updated"
  transaccionId: String | null,
  estadoReportado: String | null, // estado de Wompi tal cual (APPROVED…)
  reference: String | null,
  amountInCents: Number | null,
  currency: String | null,
  entorno: "test" | "prod" | null,
  recibidoEn: Date,
  tenantId: ObjectId | null,      // NO requerido: nulo hasta resolver el tenant por `reference`
  paymentId: ObjectId | null,
  procesadoEn: Date | null,
  resultado: "aplicado" | "sin_cambio" | "rechazado_transicion" | "monto_no_coincide"
           | "referencia_desconocida" | "requiere_revision" | "error" | null
}
// Índices: { claveIdempotencia: 1 } unique · { reference: 1, recibidoEn: -1 }
//          { tenantId: 1, recibidoEn: -1 } parcial { tenantId: { $type: 'objectId' } }
```
> Excepción documentada a "todo modelo lleva `tenantId` requerido" (ADR 0022). **No guarda el cuerpo
> crudo** del evento (trae correo y teléfono del pagador).

## users  (usuarios del panel)
```js
{
  _id: ObjectId,
  tenantId: ObjectId | null,      // null SOLO para Superadmin (global)
  nombre: String,
  email: String,
  passwordHash: String,           // select:false
  rol: "superadmin" | "admin",
  rolEmpresa: "administrador" | "coordinador" | "asesor",  // required si rol=admin (AUTH-04, ADR 0017); ausente en el superadmin
  coordinadorId: ObjectId | null, // ref User — solo asesores: su coordinador (equipo). null en el resto o sin coordinador
  // subrol (AUTH-02): retirado. `migrate:roles-empresa` lo traduce a rolEmpresa y `--unset-legacy` lo borra.
  activo: Boolean,                // default true
  esPrincipal: Boolean,           // default false — el que creó el superadmin con la empresa; uno por tenant (AUTH-05, ADR 0018)
  puedeGestionarAdministradores: Boolean, // default false — Administrador no principal que gestiona a otros admins; lo concede el principal
  eliminado: Boolean,             // default false — borrado lógico; un eliminado siempre está además inactivo
  eliminadoEn: Date, eliminadoPor: ObjectId,  // ref User — solo si eliminado
  emailOriginal: String,          // email antes de reescribirlo a `<id>.eliminado@invalid.sofiapp` (libera el original)
  createdAt, updatedAt
}
// Índices: { email: 1 } unique  (email único GLOBAL para usuarios de panel; login resuelve el tenant — ADR 0003)
//          { tenantId: 1, email: 1 }  (NO único; lookups scoped por tenant)
//          { rol: 1 }  (para localizar al/los superadmin)
//          { tenantId: 1, coordinadorId: 1 }  (equipo de un coordinador, AUTH-04)
//          { tenantId: 1, rolEmpresa: 1, activo: 1 }  (cuota `administradores`, último Administrador)
//          { tenantId: 1 } unique, partialFilterExpression { esPrincipal: true }  (un principal por empresa, AUTH-05)
```

### `session_revocations` (AUTH-03, ADR 0016)

```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required — tenant-scoped como el resto
  userId: ObjectId,               // ref User
  revokedAt: Date,                // todo JWT del usuario con iat <= revokedAt deja de valer
  expiraEn: Date                  // revokedAt + 7d (≥ JWT_EXPIRES_IN); lo borra el TTL
}
// Índices: { tenantId: 1, userId: 1 } unique · { expiraEn: 1 } TTL (expireAfterSeconds: 0)
```
> Se escribe al **desactivar**, **cambiar el rol** o **restablecer la contraseña** de un usuario.
> La ausencia de documento significa sesión válida: la colección vive casi vacía y desplegar no
> cierra la sesión de nadie. `authenticateJWT` y el handshake de Socket.IO la consultan.
> Desde MOB-01, escribir aquí (`revokeUserSessions`) también revoca los `refresh_tokens` del usuario.
> Desde MOB-02 también borra sus `device_tokens`, en la misma transacción.

### `refresh_tokens` (MOB-01, ADR 0027)

```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required — tenant-scoped; sale del refresh JWT firmado
  userId: ObjectId,               // ref User
  deviceId: String,               // uuid generado por la app
  platform: "ios" | "android",
  family: String,                 // uuid; todas las rotaciones de un mismo login
  tokenHash: String,              // sha256 hex del refresh JWT — nunca el token en claro
  expiresAt: Date,                // createdAt + MOBILE_REFRESH_TTL_DAYS; lo borra el TTL
  usedAt: Date | null,            // al rotar; un segundo uso es reutilización
  revokedAt: Date | null,         // reutilización, logout, re-login del dispositivo o ADR 0016
  createdAt: Date
}
// Índices: { tenantId: 1, tokenHash: 1 } unique · { tenantId: 1, userId: 1 } ·
//          { tenantId: 1, family: 1 } · { tenantId: 1, userId: 1, deviceId: 1 } ·
//          { expiresAt: 1 } TTL (expireAfterSeconds: 0)
```
> El refresh es un JWT (`typ: 'refresh'`, `aud: 'sofiapp-refresh'`, claims `sub`, `tenantId`, `fam`,
> `jti`). Rotar es una escritura condicional (`usedAt: null`, `revokedAt: null`): reusar un token
> usado revoca toda su `family`.

### `device_tokens` (MOB-02, ADR 0027 D8)

```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required — tenant-scoped; sale del access token
  userId: ObjectId,               // ref User
  deviceId: String,               // uuid de la instalación, el mismo del login móvil (MOB-01)
  platform: "ios" | "android",
  token: String,                  // token de Expo Push (ExponentPushToken[...]); la API no lo devuelve
  appVersion: String,             // semver de la app
  lastSeenAt: Date,               // se renueva en cada registro; lo borra el TTL a los 60 días
  createdAt, updatedAt
}
// Índices: { tenantId: 1, userId: 1, deviceId: 1 } unique · { tenantId: 1, token: 1 } unique ·
//          { lastSeenAt: 1 } TTL (expireAfterSeconds: 60 días)
```
> Un registro por usuario y dispositivo: registrar de nuevo actualiza. Dentro de una empresa un
> token pertenece a un solo registro: si otro usuario (o otra instalación) lo registra, se le quita
> al anterior. Se borra con el logout móvil (ese dispositivo), con `revokeUserSessions` (todos los
> del usuario) y cuando Expo reporta `DeviceNotRegistered`. Ver `docs/integrations/push.md`.

## meta_integrations  (conexión Tech Provider por tenant; resuelve el webhook)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  canal: "whatsapp" | "instagram" | "messenger",
  wabaId: String,
  phoneNumberId: String,          // ÍNDICE ÚNICO GLOBAL — lookup pre-auth del webhook
  accessTokenEnc: String,         // cifrado at-rest (AES-256-GCM). select:false
  igBusinessId: String?,          // si canal = instagram
  fbPageId: String?,              // si canal = messenger
  activo: Boolean,                // false = Embedded Signup a medias (token guardado, número sin activar)
  // Embedded Signup (HT-WA-03)
  pinEnc: String?,                // PIN 2FA del número, cifrado (AES-256-GCM). select:false. Lo genera el backend
  displayPhoneNumber: String?,    // "+57 300 …", para no mostrar IDs en la UI
  verifiedName: String?,          // nombre verificado del negocio en Meta
  // Capacidad de envío del NÚMERO (HU-MARK-01). Vive aquí y no en `tenants` porque es del número:
  // si la empresa cambia de número, su tier y su calidad se van con él.
  messagingTier: "TIER_50"|"TIER_250"|"TIER_1K"|"TIER_10K"|"TIER_100K"|"TIER_UNLIMITED",
  qualityRating: "GREEN"|"YELLOW"|"RED"|"UNKNOWN",   // UNKNOWN se trata como YELLOW al pacear
  healthStatus: "AVAILABLE"|"LIMITED"|"BLOCKED"|"UNKNOWN",
  tierSyncedAt: ISODate|null,     // último sondeo a la Graph API
  tierManual: Boolean,            // true = lo fijó una persona; la sonda no lo pisa
  // Estado de la credencial (META-05). Todo null por defecto = desconocido; sin migración.
  connectionIssue: { reason: "token_invalid"|"access_lost"|"account_deleted"|"account_offboarded", detectedAt }|null,
  tokenExpiresAt: ISODate|null,   // null = Meta no informó una fecha, NO «no vence»
  tokenCheckedAt: ISODate|null,
  expiryNoticeDays: Number|null,  // último umbral avisado (15, 7, 3, 1)
  createdAt, updatedAt
}
// Índices: { phoneNumberId: 1 } unique  (global, NO tenant-scoped: lo usa el webhook)
//          { tenantId: 1, canal: 1 }
```

> `messagingTier` es el techo de **destinatarios únicos** que Meta permite abrir en 24 h rodantes
> con conversaciones iniciadas por la empresa. No es un límite de mensajes: dos plantillas al mismo
> contacto el mismo día cuentan una vez. `TIER_250` es el valor por defecto porque es el de un
> número sin verificar — suponer más es acabar chocando con el límite real. Lo refresca
> `POST /api/channels/whatsapp/tier/sync` con la sonda de `integrations/meta-whatsapp.md` §8.

## clientes  (prospectos / leads)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  // identidad por canal
  metaUserId: String,             // sender_id de Meta
  telefono: String,
  nombre: String?,
  canalOrigen: "whatsapp" | "instagram" | "messenger" | "formulario" | "web",
  // datos declarados (core genérico)
  rolContacto: "decisor" | "usuario" | "desconocido",   // inferido por IA
  interesItemId: ObjectId?,       // ref CatalogItem (producto/servicio de interés)
  // señales inferidas por IA
  nivelInteres: "frio" | "tibio" | "caliente" | null,
  objecionPrincipal: "precio" | "tiempo" | "confianza" | "otra" | null,
  // comercial
  estadoComercial: "nuevo" | "en_gestion" | "pago_pendiente" | "pagado" | "perdido",  // default "nuevo"
  asesorId: ObjectId?,            // ref User (usuario admin asignado a la conversación; el nombre del campo describe la función, no un rol de login — AUTH-02)
  // datos verticales específicos del tenant (ej. colegio, grado en Pre-ICFES)
  customFields: { [key: String]: Mixed },   // SUPERADO por `atributos` (HU-CRM-02); ver nota abajo
  // datos sensibles registrados a mano por el asesor (HU-CRM-02) — EN CLARO (ver nota abajo)
  correoEnc: String?,             // sufijo `Enc` histórico; el cifrado en reposo está desactivado
  documentoEnc: String?,          // documento de identidad, igual
  atributos: [{                   // subdoc con _id: false; orden significativo (el que dio el asesor)
    key: String,                  // clave de un campo del catálogo `contact_fields` (HU-FLOW-05); estable
    label: String,                // 1..60; copiada del catálogo
    valor: String,                // 1..500; en claro (con `sensible` solo cambia quién puede leerlo)
    sensible: Boolean             // default false; copiado del catálogo
  }],
  tagIds: [ObjectId],             // ref Tag (HU-OMNI-04). Sustituye al antiguo `tags: [String]`
  // Baja de campañas (HU-MARK-01). El segmentador lo excluye SIEMPRE, no es un filtro opcional.
  // Se consulta con `$ne: true`, no con `false`: los contactos anteriores al campo no lo llevan,
  // y ausente significa "no ha pedido la baja", no "desconocido".
  marketingOptOut: Boolean,       // default false
  // Conversación de prueba del admin (HU-IA-08). Un `Cliente` más, pero SOLO existe para "Probar
  // asistente": su salida no va a Meta y queda fuera de bandeja, reportes, pipeline, cuota de leads,
  // segmentos de campaña y recordatorios (`filtroClientesReales`). Se consulta con `$ne: true`.
  esPrueba: Boolean,              // default false
  pruebaOwnerId: ObjectId?,       // ref User — dueño de la sesión; `metaUserId` = "prueba-<userId>"
  pruebaFlowId: ObjectId?,        // ref Flow — flujo a probar; null = el activo del tenant
  pruebaUltimaActividad: ISODate?,// el barrido de 7 días se guía por él
  // Bloqueado / inactivo (HU-MARK-07). Misma regla que el opt-out: fuera de TODA audiencia, con
  // `$ne: true`. Se alterna desde la ficha (PATCH /api/clientes/:id).
  bloqueado: Boolean,             // default false
  // Última clasificación de intención de compra por IA (HU-IA-05). Sin índice: se proyecta al abrir
  // la conversación, nadie filtra la bandeja por esto.
  semaforoIA: {                   // subdoc con _id: false; ausente si la IA nunca clasificó
    slug: "azul" | "rojo" | "naranja" | "verde",   // semáforo que sugiere
    confianza: Number,            // [0, 1] reportada por el modelo
    motivo: String,               // justificación en una frase, <= 240 chars, SIN datos de contacto
    nivelInteres: "frio" | "tibio" | "caliente",   // escala del LLM, NO el catálogo del tenant
    objecion: "precio" | "tiempo" | "confianza" | "otra" | null,
    at: ISODate,
    aplicado: "azul" | "rojo" | "naranja" | "verde" | null   // null = solo se propuso
  },
  // Tema de la conversación: producto de la KB que consulta el cliente (HU-REP-03, ADR 0012).
  // Sin índice: el reporte llega por $lookup desde `messages`. Único productor: ai-topic.service.
  temaIA: {                       // subdoc con _id: false; ausente = sin clasificar
    clave: String | null,         // nombre normalizado del producto; null = "otros"
    nombre: String | null,        // nombre tal como estaba en la KB al clasificar
    confianza: Number,            // [0, 1] reportada por el modelo
    at: ISODate,
    mensajesCliente: Number,      // freno de coste: mensajes del cliente al clasificar
    repeticiones: Number,         // veces seguidas con la misma clave (>= 2 = estable)
    catalogoVersion: String,      // hash de la lista de productos usada
    modelo: String
  },
  // Datos de contacto leídos de la conversación por la IA (HU-OMNI-03, ampliado por HU-IA-06).
  // Viven APARTE de `nombre`/`telefono`/`correoEnc` a propósito: son una sugerencia hasta que una
  // persona la confirma. Sin índice: se proyectan al abrir la ficha, nadie filtra por esto.
  datosExtraidos: {               // subdoc con _id: false; ausente si nunca se extrajo
    nombreCompleto: String?,
    correo: String?,              // mismo gate por rol que `correoEnc` al leerlo
    telefono: String,             // NUNCA null: cae al número de WhatsApp del contacto
    telefonoOrigen: "conversacion" | "whatsapp",
    interes: String?,             // <= 120 chars, texto libre: QUÉ pide, no cuánto le interesa
    confirmados: [String],        // campos ya APLICADOS a la ficha; [] = todo sugerido
    confirmadoAt: ISODate?,       // última confirmación, no una por campo
    confirmadoPor: ObjectId?,     // ref User
    extraidoAt: ISODate,
    modelo: String
  },
  ultimoMensajeAt: ISODate?,      // para ordenar la bandeja
  // bandeja única (HU-OMNI-01)
  // Handoff automático (HU-IA-03 · HU-IA-07). `handoffCondicion` solo viene cuando lo disparó una
  // condición propia del admin (`handoffMotivo: "custom"`); es `null` para las cuatro de fábrica.
  handoffAt: ISODate?,
  handoffMotivo: "explicit_request" | "keyword" | "custom" | "low_confidence" | "intent_purchase" | null,
  handoffCondicion: { key: String, nombre: String }? ,   // subdoc con _id: false
  noLeidos: Number,               // default 0; contador de no leídos, reseteado por PATCH /read
  iaHabilitada: Boolean,          // default true; toggle de Sofi (IA) por conversación
  // ventana de servicio de WhatsApp (HT-WA-01): se recalcula a `now + 24h` en cada inbound.
  // Fuera de esta ventana `sendMessage` rechaza el envío de texto libre con 422 — solo se puede
  // responder con plantilla HSM aprobada (HT-WA-02).
  ventana24hExpiraEn: ISODate?,
  // marca de idempotencia del recordatorio de inactividad (HU-FLOW-02): guarda el valor de
  // `ventana24hExpiraEn` para el que YA se envió. Como ese valor cambia con cada inbound, una
  // ventana nueva vuelve a ser candidata automáticamente, sin limpiar banderas a mano.
  recordatorioEnviadoParaVentana: ISODate?,
  createdAt, updatedAt
}
// `asesorId` es el único campo persistido; `asignadoA` (HU-OMNI-02) es el alias público del
// contrato HTTP (query, body de PATCH /assign, DTO) — mismo valor, sin migración de datos.
// Índices: { tenantId: 1, estadoComercial: 1 }
//          { tenantId: 1, asesorId: 1 }
//          { tenantId: 1, ultimoMensajeAt: -1 }
//          { tenantId: 1, telefono: 1 }
//          { tenantId: 1, nivelInteres: 1 }   (segmentación de campañas)
//          { tenantId: 1, marketingOptOut: 1 } (HU-MARK-01: está en TODOS los segmentos)
//          { tenantId: 1, bloqueado: 1 } (HU-MARK-07: idem)
//          { tenantId: 1, rolContacto: 1 }     (HU-MARK-01: uno de los tres ejes de segmentación)
//          { ventana24hExpiraEn: 1, iaHabilitada: 1 }   — índice sin tenantId como prefijo
//          (HU-FLOW-02): el barrido de recordatorios es cross-tenant por naturaleza (una sola
//          pasada para toda la plataforma). Documentado como excepción en `multi-tenancy.md`.
//          El otro es `{ estado, programadaPara }` en `campaigns` (HU-MARK-01), por lo mismo.
```
> **Decisión:** el historial de conversación NO se embebe aquí (evita el límite de 16MB y el
> crecimiento ilimitado del documento en chats activos). Se modela en `messages`.

> **El cifrado en reposo de estos campos está DESACTIVADO (HU-CRM-02).** `correoEnc`,
> `documentoEnc`, `textoEnc` de las notas y el `valor` de los atributos sensibles se guardan **en
> claro**. Dependían de `DATA_ENC_KEY`, una variable opcional, y sin ella cualquier guardado moría
> con un 500. Lo que protege el dato es el **control de acceso por rol de empresa** (`authorizeRolEmpresa` +
> enmascarado), que nunca dependió del cifrado; lo que se pierde es la protección ante un volcado de
> la base o un backup extraviado. Los valores escritos mientras estuvo activo llevan el prefijo
> `enc:v1:` y se siguen leyendo (`utils/field-crypto.util`), así que no hizo falta migrar.
>
> **Siguen sin indexarse ni buscarse.** No hay índice ni filtro sobre ellos: buscar por correo
> exigiría su propio feature (y volvería a chocar con el cifrado si se reactiva).

> **`atributos` supera a `customFields`.** `customFields` es un `Record<String, Mixed>` plano y no
> puede llevar el metadato `sensible` por campo sin anidar objetos (lo que rompería su propio tipo),
> ni conserva el orden. `atributos` sí. `customFields` **no se migra ni se elimina**: hoy vale `{}`
> en todos los documentos, así que no hay dato que mover; retirarlo del schema es una limpieza
> aparte.

## messages  (historial de conversación, colección separada)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  clienteId: ObjectId,            // ref Cliente
  canal: "whatsapp" | "instagram" | "messenger",
  direccion: "inbound" | "outbound",
  sender: "user" | "bot" | "agent",
  // Enum en español desde HU-OMNI-06 (migrado con `migrate:tipo-mensaje`). Durante la fase
  // `expand` el schema acepta además los 6 valores viejos; la fase `contract` los retira.
  // `enlace` = mensaje de texto que contiene una URL: SIGUE llevando texto (ver `esTipoConTexto`).
  tipo: "texto" | "enlace" | "imagen" | "video" | "audio" | "documento" | "sticker" | "plantilla" | "otro",
  texto: String?,                 // texto libre O el caption de un adjunto
  // Archivo del mensaje (HU-OMNI-06). Subdocumento y no campos planos: son 9 campos que solo
  // existen juntos, y el 95 % de los mensajes son texto.
  media: {
    estado: "pendiente" | "disponible" | "fallida",  // la descarga desde Meta es asíncrona
    mimeType: String,
    mediaKey: String?,            // clave en IMediaStorage — NUNCA sale al navegador
    metaMediaId: String?,         // id del media en Meta (entrante: para descargar)
    nombreArchivo: String?,
    tamanoBytes: Number?,
    sha256: String?,
    duracionSegundos: Number?,    // HU-OMNI-07: medida con ffprobe (ingesta o transcodificación)
    esNotaDeVoz: Boolean,         // HU-OMNI-07: default false. Entrante: audio.voice de Meta;
                                  // saliente: toda grabación del composer
    miniaturaKey: String?,        // declarado; hoy nunca se rellena (ADR-0008)
    intentos: Number,
    error: String?,               // motivo del fallo definitivo, se le muestra al asesor
    descargadaAt: ISODate?,
  }?,
  previewEnlace: { url: String, dominio: String }?,  // solo dominio: Meta no manda Open Graph
  attachmentUrl: String?,         // @deprecated HU-OMNI-06 — documentos previos y el seed de demo
  metaMessageId: String?,         // idempotencia con Meta, SCOPED por tenant (ver índice)
  // estado de entrega de Meta, actualizado por los `statuses` del webhook (HT-WA-01). Solo
  // AVANZA (HU-MARK-05): sent → delivered → read; `failed` no pisa `read`. Cada cambio publica
  // `message:updated` para los ticks en vivo.
  status: "sent" | "delivered" | "read" | "failed",   // default "sent"
  // HU-MARK-05 — envíos por plantilla. `texto` lleva el render (cabecera TEXT + BODY con los {{n}}
  // sustituidos + FOOTER) y `tipo` sigue siendo "plantilla" aunque haya imagen de cabecera: el
  // presupuesto de 24 h cuenta por ese tipo. La imagen va en `media` (reusa el mediaKey de la campaña).
  plantilla: { templateId: ObjectId, nombre: String, idioma: String, parametros: [String] }?,
                                  // foto del envío; `parametros` ya resueltos por destinatario
  origen: "campana"?,             // ausente en lo que no es campaña; la bandeja lo etiqueta "Campaña"
  campaignId: ObjectId?,          // ref Campaign
  createdAt: ISODate
}
// Índices: { tenantId: 1, clienteId: 1, createdAt: 1 }   (hilo de conversación)
//          { tenantId: 1, metaMessageId: 1 } ÚNICO, parcial sobre metaMessageId de tipo string
//                                                         (dedupe de webhooks, POR TENANT — nunca
//                                                          global: HT-WA-01-V2 cerró una fuga de
//                                                          aislamiento donde el dedupe y el update
//                                                          de `status` no llevaban `tenantId`.
//                                                          Único desde HU-MARK-05: cierra la carrera
//                                                          entre dos jobs con el mismo webhook. Antes
//                                                          de desplegarlo, `backfill:mensajes-campana
//                                                          --dry-run` reporta duplicados existentes)
//          { tenantId: 1, tipo: 1, createdAt: -1 }        (HU-MARK-01: consumo del tier en las
//                                                          últimas 24 h — destinatarios únicos de
//                                                          plantilla, se consulta antes de cada lote)
//          { tenantId: 1, 'media.estado': 1, createdAt: 1 } PARCIAL sobre media.estado='pendiente'
//                                                          (HU-OMNI-06: barrido de media atascada.
//                                                          Parcial a propósito: un índice completo
//                                                          pagaría por cada mensaje de texto)
//          { tenantId: 1, createdAt: 1 }                  (HU-REP-04: reportes por rango de fechas
//                                                          sin otro filtro —horas pico y los $match
//                                                          por createdAt de HU-REP-01/02/03—)
```

> HU-MARK-07: índice `{ tenantId: 1, direccion: 1, createdAt: -1 }` para la audiencia «mensajes recientes» (salientes del tenant en un rango, agrupados por contacto). Equivale al `{ tenantId, sentAt }` que pedía la HU: el instante de envío es `createdAt`.

## whatsapp_templates  (catálogo de plantillas HSM, espejo de Meta — HT-WA-02)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  metaTemplateId: String,         // id devuelto por Meta al crear/sincronizar
  name: String,                   // nombre aprobado por Meta (snake_case)
  language: String,               // 'es', 'es_CO', 'en_US'
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION",
  status: "APPROVED" | "PENDING" | "REJECTED" | "PAUSED" | "DISABLED",
  components: [{                  // tal y como los devuelve/espera la Graph API, íntegros
    type: "HEADER" | "BODY" | "FOOTER" | "BUTTONS",
    format: "TEXT" | "IMAGE" | "DOCUMENT" | "VIDEO",
    text: String?,
    buttons: [Mixed]?,
    example: { body_text: [[String]] }?,   // sets de ejemplo, para la vista previa
  }],
  parametrosBody: Number,         // nº de placeholders {{n}} del componente BODY, derivado al persistir
  syncedAt: ISODate,              // último sync (manual, POST /api/templates/sync) o alta
  obsoleta: Boolean,              // Meta dejó de devolverla en el último sync; NO se borra
  // HT-WA-04 — imagen de encabezado
  imagenDefecto: {                // null en las de solo texto y en las que llegan por sync desde Meta
    mediaKey: String,             // <tenantId>/templates/<uuid>.<ext>; nunca sale al cliente
    mimeType: 'image/jpeg'|'image/png',
    tamanoBytes: Number,          // ≤ 5 MB
    metaMediaId: String?,         // caché del media id de /{phoneNumberId}/media para el envío
    subidaMetaAt: ISODate?        // se renueva a los 25 días (Meta lo conserva 30)
  }?,
  motivoRechazo: String?,         // código de Meta (INVALID_FORMAT, PROMOTIONAL…) si REJECTED
  createdAt, updatedAt
}
// status: APPROVED | PENDING | REJECTED | PAUSED | DISABLED | IN_APPEAL
// components[].example admite body_text y header_handle (HT-WA-04).
// Índices: { tenantId: 1, name: 1, language: 1 } unique  (espejo local, coexisten homónimas entre tenants)
//          { tenantId: 1, status: 1 }
//          { tenantId: 1, metaTemplateId: 1 }   (webhook message_template_status_update, HT-WA-04)
```

## media_uploads  (subidas de imagen en dos pasos — HT-WA-04)
```js
{
  _id: ObjectId,                  // el `uploadId` opaco que maneja el cliente
  tenantId: ObjectId,
  proposito: 'muestra-plantilla' | 'cabecera-reemplazo',
  mediaKey: String,               // <tenantId>/templates/… o <tenantId>/uploads/…
  mimeType: 'image/jpeg'|'image/png',
  tamanoBytes: Number,
  headerHandle: String?,          // solo muestra-plantilla (Resumable Upload de Meta)
  usadaAt: ISODate?,              // un solo uso: el alta o el envío lo consume atómicamente
  expiraEn: ISODate,              // now + 24 h
  createdAt, updatedAt
}
// Índices: { tenantId: 1 }, { expiraEn: 1 } TTL (expireAfterSeconds: 0)
```
> Al consumirse, la imagen **se copia por referencia** al dueño (plantilla o campaña) y la subida no
> puede volver a usarse: dos campañas nunca comparten `mediaKey`, así que cambiar la imagen de una no
> toca a la otra ni a la plantilla. El objeto del bucket de una subida que caduca sin usarse queda
> huérfano (deuda conocida).
>
> `MetaIntegration` gana el índice `{ wabaId: 1 }` (resolución del tenant en el webhook de plantillas).
> La imagen de reemplazo de una campaña es `Campaign.contenido.imagen` (HU-MARK-03); desde HT-WA-04
> es opcional también con plantillas de imagen: `null` = la imagen por defecto de la plantilla.
> **La URL del archivo NUNCA se persiste.** El modelo guarda `media.mediaKey`, una clave opaca de
> `IMediaStorage` (`<tenantId>/<messageId>/<uuid>.<ext>`). La URL del DTO se deriva y se **firma**
> en cada lectura (`/media/<id>?t=<hmac>`): una URL guardada caducaría o filtraría el bucket. Ver
> `docs/adr/0008-almacenamiento-de-media.md`.

> **Por qué no es único global `metaTemplateId`:** dos tenants distintos conectan WABAs distintas
> y pueden tener plantillas homónimas; a diferencia de `MetaIntegration.phoneNumberId`, aquí el
> identificador de Meta no es único por construcción entre tenants.

## catalog_items  (catálogo genérico — antes "cursos")
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  nombre: String,
  descripcion: String?,
  precio: Number?,
  modalidad: String?,             // genérico/opcional (ej. "presencial","virtual")
  atributos: { [key: String]: Mixed },   // flexible por vertical
  fechaInicio: ISODate?,
  activo: Boolean,                // default true
  createdAt, updatedAt
}
// Índices: { tenantId: 1, activo: 1 }
```

## tags  (etiquetas de conversación — HU-OMNI-04)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  nombre: String,                 // 1..60 (HU-MARK-07; antes 30), único por tenant ignorando mayúsculas/acentos
  color: String,                  // "#RRGGBB" elegido por el admin: es DATO, no un token de diseño
  semaforo: "azul" | "rojo" | "naranja" | "verde" | undefined,
  origen: "manual" | "campana",   // HU-MARK-07. default "manual"; "campana" = la generó un envío
  campaignId: ObjectId|null,      // HU-MARK-07. campaña que la generó, si origen = "campana"
  createdAt, updatedAt
}
```
Índices:
- `{ tenantId: 1, nombre: 1 }` **unique** con `collation { locale: 'es', strength: 2 }` —
  "Urgente", "urgente" y "URGENTE" colisionan dentro del mismo tenant.
- `{ tenantId: 1, semaforo: 1 }` **unique** con `partialFilterExpression: { semaforo: { $exists: true } }`.
  Parcial y **no** `sparse`: en un índice compuesto, `sparse` incluye el documento si existe
  *cualquiera* de sus campos, y `tenantId` existe siempre — con `sparse` esto significaría
  "una sola etiqueta sin semáforo por tenant".

`semaforo` es el identificador estable de las cuatro etiquetas de sistema (ver `docs/domain.md`
§ Semaforización). El admin puede renombrarlas y recolorearlas; el slug no cambia, y es por él que
CRM-04, IA-05 y MARK-01 las resuelven.

## leads  (oportunidades comerciales — HU-CRM-01)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  nombre: String,                 // 1..120
  telefono: String,               // normalizado a solo dígitos; único por tenant
  correo: String?,
  clienteId: ObjectId,            // ref Cliente — el contacto ("¿con quién hablo?")
  origen: {                       // trazabilidad; subdoc con _id: false
    tipo: "conversacion",
    conversacionId: ObjectId,     // ref Cliente — la conversación ("¿de dónde salió?")
    convertidoPor: ObjectId,      // ref User
    convertidoAt: ISODate
  },
  responsableId: ObjectId,        // ref User; por defecto, quien convirtió
  estado: "nuevo" | "en_gestion" | "pago_pendiente" | "pagado" | "perdido",   // default "nuevo"
  semaforo: String | null,        // `key` del catálogo `semaforos`; default null (HU-CRM-04)
  esPrueba: Boolean,              // HU-IA-08: nació de la conversación de prueba; fuera de listados y conteos
  createdAt, updatedAt
}
```
Índices:
- `{ tenantId: 1, telefono: 1 }` **unique** — un teléfono, un lead por empresa. Es la única defensa
  real contra dos conversiones simultáneas (entre el `find` y el `create` cabe otra petición); el
  service traduce el `E11000` a un `409` que adjunta el `leadId` existente. Es único **por tenant**:
  dos empresas pueden tener el mismo número.
- `{ tenantId: 1, clienteId: 1 }` — responde "¿esta conversación ya se convirtió?" en lote, para la
  bandeja y la ficha del contacto (`leadId`).
- `{ tenantId: 1, createdAt: -1 }` — orden por defecto del listado (HU-CRM-03).
- `{ tenantId: 1, estado: 1, createdAt: -1 }` — `GET /api/leads?estado=`.
- `{ tenantId: 1, responsableId: 1, createdAt: -1 }` — `GET /api/leads?asesor=`.
- `{ tenantId: 1, semaforo: 1, createdAt: -1 }` — `GET /api/leads?semaforo=` (HU-CRM-04).

> **Búsqueda por texto (MOB-14).** `GET /api/leads?q=` y `GET /api/conversations?q=` buscan por
> `nombre` (regex escapada, sin distinguir mayúsculas) o por los dígitos de `telefono`. **Sin índice
> nuevo**: la consulta va acotada por `tenantId` (prefijo de todos los índices) y paginada. Si las
> métricas lo pidieran, se evaluaría un índice de texto por tenant.

> **Los cuatro índices del listado cierran con `createdAt: -1`**, que es como ordena la tabla,
> para que Mongo resuelva filtro y orden con el mismo índice en vez de ordenar en memoria.

> **`semaforo` SÍ es un campo del lead desde HU-CRM-04.** Antes el filtro `?semaforo=` pasaba
> por las etiquetas de la conversación y costaba dos consultas encadenadas sin índice propio;
> ahora es un match directo. `semaforo` guarda la `key` de un documento de `semaforos`, no un
> enum: el schema no lleva `enum`, igual que `estado`, y lo valida el service contra el
> catálogo del tenant. `null` = sin clasificar, que es como nace todo lead.

> **Borrado duro, no archivado.** `DELETE /api/leads/:id?motivo=…` elimina el documento; no hay
> `deletedAt` ni bandera de baja. La razón es el índice único de arriba: un lead marcado como
> borrado seguiría ocupando su teléfono y bloquearía con un `409` la reconversión de su propia
> conversación. Lo que sobrevive es el `AuditEvent` `lead.delete`, que guarda el lead completo en
> `antes` y el motivo (`duplicado` | `spam` | `prueba` | `sin_respuesta` | `no_interesado`) en
> `despues`. Un lead legítimo que se pierde no se borra: se mueve a `estado: "perdido"`.

> **`clienteId` y `origen.conversacionId` coinciden hoy** y no es redundancia por descuido: una
> conversación **es** un `Cliente` (ver `domain.md`), pero los dos campos responden preguntas
> distintas y el día que la conversación deje de ser un `Cliente`, el origen sobrevive.

> **No confundir con la métrica de cuota.** `plans.limites.leads` y `QuotaMetric = 'leads'` cuentan
> documentos de **`clientes`** vía `countScoped`, no esta colección. HU-CRM-01 no toca cuotas.

> `estado` guarda la **`key` de una etapa del catálogo `estados`** del tenant (HU-CRM-03), no un
> enum: el schema no lleva `enum` y lo valida el service contra el catálogo de la empresa. Las cinco
> claves sembradas coinciden con el antiguo `ESTADOS_COMERCIALES`, así que los leads anteriores
> siguen resolviendo su etiqueta sin migración.
>
> El lead **no** introduce etapas ni pipeline propio: el embudo de HU-PIPE-01 se dibuja sobre este
> campo y sobre `estados`, sin colección nueva. El tablero Kanban, que `product.md` §5 había
> descartado, se reincorporó en esa historia — ver `docs/adr/0007-tablero-kanban-pipeline.md`.

## campaigns  (remarketing — implementado en HU-MARK-01)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  nombre: String,                 // ≤120, solo lo ve la empresa
  filtros: {                      // segmentación; TODO opcional, se combinan en AND
    atributos: [{ key: String, valores: [String] }],  // "grado", "colegio"… (Cliente.atributos)
    rolContacto: [String],        // keys del catálogo `contact_options` tipo rol
    semaforoLead: [String],       // keys del catálogo `semaforos` → Lead.semaforo (eje COMERCIAL)
    intencionCompra: [String],    // frio|tibio|caliente → Cliente.semaforoIA.nivelInteres (IA, HU-IA-05)
    nivelInteres: [String], estadoComercial: [String], tagIds: [ObjectId]
  },
  templateId: ObjectId,           // ref WhatsAppTemplate — NO el `name` suelto (ver nota)
  parametros: [String],           // huecos del BODY; en los dinámicos es el texto de respaldo
  parametrosDinamicos: [{         // HU-MARK-05 — default []: todo fijo
    indice: Number,               // 0 = {{1}}
    campo: "nombre" | "telefono", // dato del Cliente que se pone por destinatario al enviar
  }],
  contenido: {                    // HU-MARK-03 — media que acompaña a la plantilla
    imagen: {                     // cabecera IMAGE de la plantilla; null = solo texto
      mediaKey: String,           // `<tenantId>/campaigns/<campaignId>/<uuid>.<ext>` (nuestro storage)
      mimeType: "image/jpeg" | "image/png",
      tamanoBytes: Number,        // ≤ 5 MB (límite de Meta)
      metaMediaId: String|null,   // caché de la subida a Meta; se pide AL ARRANCAR
      subidaMetaAt: ISODate|null  // se renueva a los 25 días (Meta lo conserva 30)
    } | null
  },
  estado: "borrador" | "programada" | "en_curso" | "pausada"
        | "completada" | "cancelada" | "fallida",
  programadaPara: ISODate|null,
  totales: { destinatarios, enviados, entregados, fallidos, omitidos },
  presupuesto: {                  // congelado al lanzar; auditoría de la cadencia elegida
    tier: String, calidad: String, limiteDiario: Number, intervaloMs: Number
  } | null,
  creadaPor: ObjectId,            // ref User
  iniciadaAt: ISODate|null, finalizadaAt: ISODate|null,
  retenidaHasta: ISODate|null,    // HU-CONF-01: en curso pero esperando la apertura del horario de envío
  motivo: String|null,            // por qué acabó `fallida` o `cancelada`
  // HU-MARK-07: filtro de audiencia aplicado, para trazabilidad. `desde`/`hasta` son instantes
  // RESUELTOS y congelados al crear; el envío materializa con ellos. Default { tipo: "segmento" }.
  audiencia: {
    tipo: "segmento" | "mensajes_recientes",
    rango: "1d" | "3d" | "7d" | "custom" | null,
    desde: Date|null, hasta: Date|null,
    zonaHoraria: String|null,
  },
  tagId: ObjectId|null,           // HU-MARK-07: etiqueta para los destinatarios enviados con éxito
  createdAt, updatedAt
}
// Índices: { tenantId: 1, createdAt: -1 } · { tenantId: 1, estado: 1, createdAt: -1 }
//          { estado: 1, programadaPara: 1 }  ← NO empieza por tenantId: ver nota
```

> **`templateId` y no `plantillaHSM: String`.** El boceto previo guardaba el nombre de la plantilla.
> Se cambió a una referencia al catálogo local por la misma razón que `Tenant.recordatorio.templateId`:
> el nombre es lo que Meta puede cambiar, y una campaña histórica tiene que seguir apuntando a la
> plantilla con la que realmente se envió.
>
> **`{ estado: 1, programadaPara: 1 }` es el segundo índice del proyecto que no empieza por
> `tenantId`,** y es deliberado: el barrido que levanta las campañas programadas es cross-tenant por
> naturaleza, como el de recordatorios de HU-FLOW-02. Solo devuelve identificadores (`tenantId`,
> `_id`); a partir de ahí todo vuelve a pasar por `*Scoped`. Documentado en `multi-tenancy.md` §5.
>
> **La imagen se guarda al programar y se sube a Meta al arrancar** (HU-MARK-03). El `media id` de
> Meta caduca a los 30 días: pedirlo al programar una campaña para dentro de seis semanas lo dejaría
> inservible. `metaMediaId` es una caché que los lotes reutilizan; si un envío largo supera los 25
> días desde la subida, el lote siguiente la renueva.
>
> **El segmento se congela al lanzar.** `totales.destinatarios` queda fijo en el instante del
> lanzamiento y los `campaign_recipients` se materializan ahí. Un contacto que empiece a cumplir los
> filtros a mitad del envío **no** se incorpora: si no, nadie podría decir a cuánta gente se escribió.

> HU-MARK-07: índice `{ tenantId: 1, tagId: 1 }` («campañas que generaron esta etiqueta»).

## campaign_recipients  (auditoría de envío por destinatario)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  campaignId: ObjectId,
  clienteId: ObjectId,
  telefono: String,               // copiado al materializar: es el número al que se escribió
  estado: "pendiente" | "enviado" | "entregado" | "fallido" | "omitido",
  metaMessageId: String|null,     // puente con los `statuses` del webhook
  error: String?,
  etiquetaAgregada: Boolean|null, // HU-MARK-07: true = la etiqueta la puso ESTE envío (para retirarla ante un `failed` tardío)
  enviadoAt: ISODate?,
  // HU-MARK-04 — eventos que alimentan las métricas. `null` = no ocurrió (o fila anterior a la
  // medición). Se escriben una sola vez: cada escritura va condicionada a que sigan en `null`.
  entregadoAt: ISODate|null,      // `status: delivered` (o implícito por un read/respuesta)
  leidoAt: ISODate|null,          // `status: read` — cota inferior: no llega si el contacto apagó las confirmaciones
  respondidoAt: ISODate|null,     // primer inbound dentro de CAMPAIGN_REPLY_WINDOW_HOURS (72 h), last-touch
  convertidoAt: ISODate|null,     // lead entra a una etapa `esConversion` dentro de CAMPAIGN_CONVERSION_WINDOW_DAYS (14 d)
  createdAt, updatedAt
}
// Índices: { tenantId: 1, campaignId: 1, estado: 1 }               ← "dame el próximo lote" y métricas
//          { tenantId: 1, campaignId: 1, clienteId: 1 } unique     ← un contacto, un envío
//          { tenantId: 1, metaMessageId: 1 } sparse                ← statuses del webhook
//          { tenantId: 1, clienteId: 1, enviadoAt: -1 }            ← atribución (HU-MARK-04)
```

> **Métricas (HU-MARK-04).** `GET /api/campaigns/:id/metrics` agrega estas marcas sobre
> `campaign_recipients`; no lee `Campaign.totales`, que sigue siendo solo el progreso en vivo. Una
> respuesta o una conversión se atribuye a la **última** campaña que le escribió al contacto
> (`enviadoAt` más reciente con `estado ∈ {enviado, entregado}`) dentro de su ventana; si esa ya la
> tiene marcada, no se cae a una anterior.

> `omitido` **no es un fallo**: es "no se le llegó a escribir" (la campaña se canceló antes de
> alcanzarlo). Distinguirlo de `fallido` importa porque un `fallido` es una señal de salud del
> número y un `omitido` no dice nada sobre él.
>
> El índice único `{tenantId, campaignId, clienteId}` —y no la comprobación previa del service— es
> la única defensa real contra el doble envío: entre leer los pendientes y marcarlos cabe otro
> proceso. El de `metaMessageId` va **encabezado por `tenantId`** a propósito: `HT-WA-01-V2` cerró
> una fuga donde ese id se resolvía sin tenant.

## flows  (constructor visual — implementado en HU-FLOW-01-V2)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  nombre: String,
  nodos: [ {
    id: String,
    nombre: String?,               // HU-FLOW-05 · nombre propio del nodo, 1..60; ausente = el título del tipo
    tipo: "mensaje" | "captura" | "condicion" | "intencion" | "kb" | "accion" | "handoff" | "espera" | "ia",
    posicion: { x: Number, y: Number },
    config: Object                 // unión discriminada por `tipo`, ver detalle abajo
  } ],
  aristas: [ { id: String, from: String, to: String, condicion: String? } ],
  entrada: String,                 // id del nodo por el que arranca la ejecución
  trigger: {                       // HU-FLOW-04 · cuándo ARRANCA el flow (ausente = 'siempre')
    tipo: "siempre" | "palabra_clave" | "primer_mensaje" | "horario",
    palabras: [String]?,           // solo palabra_clave (1..20), sin tildes/mayúsculas al comparar
    horario: { dias: [Number], desde: "HH:mm", hasta: "HH:mm", zonaHoraria: String }?  // solo horario; dias 0=dom..6=sáb, rango [desde, hasta)
  }?,
  version: Number,
  estado: "borrador" | "publicado",
  activo: Boolean,                 // solo UNA versión activa por tenant (índice parcial único)
  createdAt, updatedAt
}
// Índices: { tenantId: 1, activo: 1 } · { tenantId: 1 } único con partialFilterExpression: { activo: true }
```

`config` por tipo de nodo (validado por `flow.validation.ts` con `.strict()` en cada rama — una
clave extra es un 400, no un campo ignorado):

| `tipo` | `config` |
|---|---|
| `mensaje` | `{ texto?, templateId?, parametros? }` |
| `captura` | `{ campo, descripcion, tipoDato: "texto"\|"numero"\|"fecha"\|"booleano", pregunta, reintentos, destino?, saltarSiExiste?, sobrescribir? }` — HU-FLOW-05: `destino` = `{ tipo: "variable" }` (solo `FlowState.variables`, lo de siempre) \| `{ tipo: "contacto", campo: "nombre"\|"correo"\|"documento"\|"rolContacto" }` \| `{ tipo: "atributo", key }` (campo activo del catálogo `contact_fields`). Con destino de ficha el servicio fija `campo` = el campo fijo o la `key`, y `tipoDato` (texto o el del catálogo); `saltarSiExiste` (def. `true`) no pregunta si la ficha ya tiene el dato y `sobrescribir` (def. `false`) decide si se reemplaza. El valor queda siempre también en `var:<campo>`. Un flujo sin `destino` se lee como `variable`. |
| `condicion` | `{ variable: "ultimo_mensaje"\|"var:<nombre>", ramas: [{ operador: "igual_a"\|"contiene"\|"opcion_elegida", valor, nodoDestino }], ramaPorDefecto }` |
| `intencion` | `{ etiquetas: [{ etiqueta, descripcion, nodoDestino }], ramaPorDefecto }` |
| `kb` | `{ pregunta: "ultimo_mensaje"\|string, kSobrescrito?, siNoHayRespuesta }` — **sin** campo de texto de respuesta: delega en `AIService.chat()` |
| `accion` | `{ efecto: { tipo: "cambiar_estado", estado } \| { tipo: "aplicar_etiquetas", tagIds } \| { tipo: "crear_lead" } \| { tipo: "asignar_asesor", asesorId?, destino? } }` — AUTH-06: `destino` (`DestinoAsignacion`) manda; `asesorId` es el formato previo |
| `handoff` | `{ motivo?, notificarAsesorId?, destino? }` — AUTH-06: `destino` (`DestinoAsignacion`) manda; sin destino ni `notificarAsesorId`, usa el de `handoff_settings` |
| `espera` | `{ minutos }` — job diferido, HU-FLOW-02 |
| `ia` | `{ objetivo, salidas: [{ etiqueta, descripcion, nodoDestino }], ramaPorDefecto, maxTurnos, usarKb }` — conversa varios turnos con `AIService.extract()` (historial real, no solo el último mensaje) y retoma el flujo por la salida que la IA decide cumplida; `maxTurnos` (1-10) fuerza salida por `ramaPorDefecto` sin llamar de nuevo a la IA. HU-FLOW-03 |

`tipo: "api"` queda **reservado** en el vocabulario del constructor pero no tiene rama en la unión:
cualquier intento de guardarlo es un 400.

**Validación en tres niveles (HU-FLOW-05).** Guardar un flujo a medias no se pierde, pero activarlo
exige que esté completo:
- **Forma** (`400`, bloquea guardar): nombre vacío, ids de nodo repetidos, `entrada` inexistente,
  enums o tipos inválidos, campos no permitidos, topes numéricos fuera de rango. Es lo que no se
  puede persistir.
- **Conexión** (advertencia, no bloquea guardar): nodo huérfano; rama, salida o `ramaPorDefecto` sin
  destino (`''` se acepta) o con destino inexistente.
- **Contenido** (advertencia, no bloquea guardar): nodo a medias — pregunta, descripción o nombre del
  dato vacíos; `mensaje` sin texto ni plantilla; `condicion`/`intencion`/`ia` sin ramas, etiquetas o
  salidas; objetivo de `ia` de menos de 10 caracteres; `kb` sin pregunta o respaldo; `accion` sin
  etiquetas o asesor; `captura` a un campo personalizado sin elegir.
Las reglas de conexión y contenido viven en una sola función pura, `analizarGrafo`
(`@sofiapp/shared`), que usan el backend y el editor. Un flujo con advertencias **nunca queda
activo**. Una rama sin destino en un flujo en borrador (chat de prueba) termina el flujo sin romperlo.

## flow_states  (estado de ejecución del runtime — implementado en HU-FLOW-01-V2, HU-FLOW-02)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  clienteId: ObjectId,
  flowId: ObjectId,
  nodoActualId: String,
  variables: Object,               // contexto de la conversación
  esperandoRespuesta: Boolean,      // true = el flujo está parado (respuesta del cliente o resolución async)
  ultimoMetaMessageId: String?,     // idempotencia: no reavanza si se reprocesa el mismo mensaje
  // HU-FLOW-02: token del job diferido pendiente de un nodo `espera`. Se regenera cada vez que se
  // programa una espera y se limpia (`null`) en cualquier avance normal; al despertar, el job
  // compara este valor con el que llevaba y se descarta si no coincide — resuelve la carrera entre
  // "el cliente responde" y "el job diferido arranca" sin cancelar el job en BullMQ.
  esperaToken: String?,
  esperaHasta: ISODate?,            // HU-IA-08: cuándo vence la espera; el chat de prueba ofrece «Avanzar ahora»
  actualizadoAt: ISODate
}
// Índices: { tenantId: 1, clienteId: 1 } único · { tenantId: 1, flowId: 1 }
```

## kb_documents  (base de conocimiento — RAG, HU-KB-01 · HU-KB-01-V2)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  titulo: String,                 // requerido; único por tenant (re-subir = nueva versión)
  contenido: String,              // texto crudo (fuente para re-indexar); default "" (presets nacen vacíos)
  version: Number,                // incremental por documento (versionado del conocimiento por empresa)
  estadoIndexacion: "pendiente" | "procesando" | "indexado" | "fallido",  // default "pendiente"
  chunkCount: Number,             // nº de fragmentos indexados (0 hasta indexar)
  isPreset: Boolean,              // V2: documento base sembrado al crear el tenant (default false)
  obligatorio: Boolean,           // V2: preset mínimo para que la IA responda; NO se puede eliminar
  oculto: Boolean,                // HU-KB-06: soft-delete de un preset eliminado (default false)
  proposito: String?,             // V2: guía de qué escribir (placeholder), típico de los presets
  error: String?,                 // motivo si estadoIndexacion = "fallido"
  estructura: Mixed?,             // HU-KB-07: conocimiento capturado campo a campo (JSON opaco)
                                  // HU-REP-03: la de schemaId "productos" tiene un LECTOR en backend
                                  // (kb-productos.reader.ts, ids congelados por HU-KB-09; ADR 0012)
  createdAt, updatedAt
}
// Índices: { tenantId: 1, titulo: 1 } unique
//          { tenantId: 1, createdAt: -1 }
// Contenido tope 15.000 caracteres (validación Zod; 3.000 hasta HU-KB-07, 10.000 hasta HU-REP-05-V2),
// título 400 (200 hasta HU-REP-05-V2) y JSON de `estructura` 60.000 bytes. Sin `maxlength` en el
// modelo: los topes viven solo en Zod, así que cambiarlos no requiere migración. Editar (PATCH)
// re-versiona, limpia chunks y re-indexa solo si el contenido no está vacío. Los 5 presets se
// siembran vacíos al crear el tenant.
//
// HU-KB-06 — semántica de escritura:
//  · Guardar contenido equivalente al ya almacenado (comparación normalizada: trim + colapso de
//    whitespace, SIN bajar a minúsculas) es un NO-OP total: no re-versiona, no borra chunks, no
//    encola kb-index, no toca `updatedAt` ni `Tenant.kbVersion`.
//  · DELETE de un `obligatorio: true` → 400. DELETE de una de las 5 categorías predefinidas
//    (por título, no solo por `isPreset`) → soft-delete: borra sus chunks y marca `oculto: true`
//    con `contenido: ""`, sin borrar el documento. Un documento libre sí se borra de verdad.
//  · El listado SIGUE devolviendo los ocultos con su flag: el frontend los necesita para distinguir
//    "el preset nunca se creó" de "el admin lo eliminó" y no reponer la tarjeta. Re-crear ese
//    título es una re-alta sobre el mismo documento (`oculto: false`), nunca un duplicado.
//
// HU-KB-07 — campo `estructura` y su semántica de escritura:
//  · Forma: { schemaVersion: Number, schemaId: String, campos: { <id>: <valor> }, adicional: String }.
//    Cada valor lleva su propio discriminante `tipo` ("texto" | "lista" | "triestado" | "horario" |
//    "repetible"), de modo que se puede leer sin conocer el schema con que se guardó. `adicional` es
//    «Información adicional» y SIEMPRE está presente (puede ser "").
//  · El backend NO la interpreta ni deriva `contenido` a partir de ella: el frontend serializa y
//    envía ambos en el mismo POST/PATCH. Zod valida solo el sobre (las 4 claves) y un tope de 40.000
//    caracteres del JSON. Añadir campos nuevos NO requiere tocar el backend.
//  · `contenido` sigue siendo la fuente de verdad de indexación, chunkCount, versionado, isFirstFill
//    y retrieval. `estructura` lo es solo de la edición guiada del modal.
//  · Ausente en el DTO significa NO TOCAR, nunca borrar: guardar desde el modo legado no destruye la
//    estructura de un documento que ya la tenía. No hay camino de borrado.
//  · Contenido igual + estructura DISTINTA → se persiste solo `estructura`: sin $inc de version, sin
//    borrar chunks, sin encolar kb-index y sin bumpKbVersion (el texto que ve la IA no cambió).
//    `updatedAt` sí avanza, porque hubo escritura. Contenido igual + estructura igual sigue siendo el
//    NO-OP total de HU-KB-06.
//  · Retrocompatible: un documento sin `estructura` se comporta exactamente como antes de HU-KB-07.
```

## kb_chunks  (fragmentos + embeddings — Atlas Vector Search)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  documentId: ObjectId,           // ref KbDocument
  version: Number,                // versión del documento a la que pertenece el chunk
  chunkIndex: Number,             // orden dentro del documento
  texto: String,                  // fragmento recuperable como contexto (RAG)
  embedding: [Number],            // vector de dimensión KB_EMBED_DIM (768; gemini-embedding-001 con outputDimensionality=768)
  createdAt
}
// Índices (Mongoose): { tenantId: 1, documentId: 1, version: 1 }
// Índice vectorial (Atlas Search, NO Mongoose — src/scripts/create-kb-vector-index.ts):
//   name: KB_VECTOR_INDEX, type: vectorSearch
//   fields: [ { vector, path: embedding, numDimensions: KB_EMBED_DIM, similarity: cosine },
//             { filter, path: tenantId },   // OBLIGATORIO: aísla el $vectorSearch por tenant
//             { filter, path: version } ]
```
> **Aislamiento del `$vectorSearch`:** la agregación no pasa por el `base.repository`. Se blinda en
> `features/kb/kb.repository.ts` (`vectorSearchScoped`), que inyecta SIEMPRE `filter: { tenantId }`
> del argumento + un `$match { tenantId }` defensivo. El campo `tenantId` como *filter* del índice
> es lo que hace posible ese aislamiento.

## audit_events  (auditoría genérica tenant-scoped — HU-OMNI-02)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  actorId: ObjectId,              // ref User — quién hizo el cambio
  accion: String,                 // p.ej. "conversation.assign"
  entidad: String,                // p.ej. "cliente"
  entidadId: ObjectId,            // id de la entidad afectada
  antes: Mixed,                   // snapshot previo (p.ej. { asignadoA: <userId>|null })
  despues: Mixed,                 // snapshot posterior
  createdAt, updatedAt
}
// Índices: { tenantId: 1, entidad: 1, entidadId: 1, createdAt: -1 }
//          { tenantId: 1, accion: 1, createdAt: -1 }   (HU-REP-01: acciones por rango de fechas)
```
> Se estrena con `conversation.assign` (historial de reasignaciones, `GET
> /api/conversations/:id/assignments`); pensada para reutilizarse en futuros eventos auditables
> (cambios de `estadoComercial`, borrados, etc.).
>
> Acciones registradas hoy: `conversation.assign`, `lead.create` y `lead.delete` (HU-CRM-01);
> `cliente.update` y `contact-note.create` (HU-CRM-02); `lead.estado` (HU-PIPE-01); `lead.semaforo`
> (HU-CRM-04); `conversation.handoff` (HU-IA-03); `cliente.semaforo` (HU-IA-05); `cliente.extract` y
> `cliente.extract-confirm` (HU-IA-06); `cliente.tema` (HU-REP-03).
>
> **`cliente.tema`** (actor `null`) registra que la IA cambió el producto consultado de la
> conversación: `antes: { clave, nombre }` (vacío en la primera clasificación),
> `despues: { clave, nombre, confianza }`; `clave: null` = `otros`. Solo cuando la clave cambia.
>
> **`lead.estado`** registra el cambio de etapa del pipeline. Es acción propia, y no `lead.update`,
> para que el historial de etapa no tenga que colar las altas y las bajas; los cambios anteriores a
> HU-PIPE-01 quedaron como `lead.update` y **no se migran**, se consultan.
>
> **Fecha de venta (HU-REP-01).** El paso de un lead a la etapa `pagado` se fecha con el evento
> `lead.estado` (o `lead.update` legacy) cuyo `despues.estado` es `pagado`. `leads` no guarda esa
> fecha; el reporte por asesor la lee de aquí con el índice `{ tenantId, accion, createdAt }`.
> `recordAuditEvent` es *best-effort*: un evento perdido hace que esa venta no se cuente.
>
> **Historial de handoff (HU-REP-02).** `conversation.handoff` (actor `null`) es la fuente de la tasa
> de escalamiento: `clientes.handoffAt` solo guarda el estado actual y `setIaHabilitada(true)` lo
> borra. Se lee con el mismo índice `{ tenantId, accion, createdAt }`.
>
> **`lead.semaforo`** registra el cambio del semáforo comercial del lead (`antes`/`despues` con la
> `key` del catálogo, `null` = sin clasificar). Es otro eje que `cliente.semaforo`, que vive sobre la
> conversación: uno es la oportunidad, el otro el hilo.
>
> **`cliente.semaforo`** registra cada cambio del semáforo por clasificación de intención de compra:
> `antes: { semaforo }`, `despues: { semaforo, aplicado, confianza, motivo, nivelInteres, objecion }`.
> `actorId: null` cuando lo decidió el sistema; el id de quien pulsó cuando se aplicó una propuesta a
> mano. Solo se escribe cuando el slug sugerido **difiere** del vigente: un evento por mensaje
> inundaría la colección. El `motivo` viene recortado y la plantilla `classify` prohíbe que cite
> datos de contacto, por la regla de abajo.
>
> **`conversation.handoff`** lleva desde HU-IA-07 el nombre de la condición propia que lo disparó en
> `despues.condicion` (`null` para los cuatro disparadores de fábrica).
>
> **`cliente.extract`** registra que la IA escribió `datosExtraidos`: `antes`/`despues` con
> `{ nombreCompleto, correo, telefono, interes }`. `actorId: null` cuando lo disparó el worker; el id
> de quien pulsó «Extraer datos» cuando fue a mano. Solo se escribe cuando **algún valor cambia**:
> con la extracción automática corriendo por ráfaga, un evento por pasada inundaría la colección.
> **`cliente.extract-confirm`** registra el paso de esos datos a la ficha, con `aplicados` y
> `omitidos` en el `despues` — un campo se omite cuando su destino ya tenía un dato guardado, que
> nunca se sobrescribe. En las dos acciones el correo viaja como `[oculto]`, por la regla de abajo.
>
> En `lead.delete` el `antes` no es un snapshot parcial sino el lead **entero** — al ser borrado
> duro, es la única copia que queda — y el `despues` lleva solo `{ motivo }`.
>
> **La bitácora nunca guarda un valor sensible.** Esta colección no tiene control de acceso por
> rol, así que volcar aquí el antes/después de un campo sensible lo dejaría al alcance de quien
> no puede verlo en la ficha. En `cliente.update`, `correo`, `documento` y los
> atributos sensibles se guardan como la cadena `"[oculto]"` — queda constancia de **qué** cambió,
> nunca de **a qué**. `contact-note.create` registra el id de la nota y su `clienteId`, jamás el
> texto.

## notifications  (centro de notificaciones tenant-scoped — HU-NOTIF-01)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  userId: ObjectId,               // ref User — destinatario
  tipo: String,                   // "handoff" | "assignment" | "account_deletion_request" (MOB-05)
  conversacionId: ObjectId | null, // ref Cliente; obligatorio en handoff/assignment, null en account_deletion_request
  clienteResumen: String,         // snapshot: nombre ?? telefono al momento de crearse
  actorId: ObjectId | null,       // ref User; null = Sofi (handoff automático, HU-IA-03)
  actorNombre: String,
  mensaje: String,
  leidaAt: Date | null,           // null = no leída
  createdAt, updatedAt
}
// Índices: { tenantId: 1, userId: 1, createdAt: -1 }
```
> Persiste lo que `conversation:assigned` (HU-OMNI-02, HU-IA-03) ya notificaba en vivo por
> Socket.IO pero de forma efímera: se crea junto al mismo evento, solo cuando hay un destinatario
> **nuevo** al que avisar (mismos casos en los que hoy se emite `conversation:assigned` y no
> `conversation:updated`). `clienteResumen` y `actorNombre` son snapshots — igual criterio que
> `audit_events.antes/despues` — para no depender de un `populate` que saltaría el repositorio
> scoped ni de que la conversación o el actor sigan existiendo igual después.
>
> El filtro por `userId` —además del `tenantId` que ya impone el repositorio `*Scoped`— es lo que
> impide que un admin lea o marque como leída la notificación de **otro** admin del mismo tenant.
> `tipo` queda abierto a futuros disparadores. Escriben `handoffConversation()` y
> `assignConversation()` (`conversation.service.ts`) y, desde MOB-05, `requestAccountDeletion()`
> (`account.service.ts`): `account_deletion_request` va a los administradores activos y al usuario
> principal, sin conversación (`clienteResumen` y `actorNombre` = nombre de quien lo pide).

## ai_consents  (aceptación del aviso de IA del móvil — MOB-05)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  userId: ObjectId,               // ref User — quien acepta
  textVersion: String,            // AI_DISCLOSURE_VERSION de @sofiapp/shared/account al aceptar
  acceptedAt: Date,               // primera aceptación de esa versión (no se reescribe)
  platform: "ios" | "android",
  appVersion: String              // x.y.z de la app que aceptó
}
// Índices: { tenantId: 1, userId: 1, textVersion: 1 } único · { tenantId: 1, userId: 1, acceptedAt: -1 }
```
> Evidencia del consentimiento de Apple 5.1.2 (`docs/plans/02-movil.md` §4): qué versión del texto
> aceptó cada usuario y cuándo. Es por usuario, no por dispositivo. Al cambiar el texto se sube la
> versión y la app vuelve a pedirlo. Aceptar de nuevo la misma versión no crea otra fila.

## account_deletion_requests  (solicitudes de borrado de cuenta desde el móvil — MOB-05)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  userId: ObjectId,               // ref User — quien pide borrar su propia cuenta
  status: "pending" | "completed" | "dismissed",
  requestedAt: Date,
  source: "mobile",
  resolvedAt: Date | null,
  resolvedBy: ObjectId | null     // ref User — administrador que eliminó o descartó
}
// Índices: { tenantId: 1, userId: 1 } único parcial con status "pending" · { tenantId: 1, status: 1, requestedAt: -1 }
```
> Cierra la pregunta §7.1 de `02-movil.md` (MOB-05 D1). La solicitud no borra nada: la atiende un
> administrador en la web con el borrado lógico de AUTH-05, que la pasa a `completed` en la misma
> transacción. Se borran el acceso, el nombre en uso y el email; conversaciones, leads, notas y
> auditoría se quedan porque son datos de la empresa. El usuario principal no puede pedirla (`403`).

## message_reports  (reportes de respuestas de la IA — MOB-07)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  messageId: ObjectId,            // ref Message — siempre con sender "bot"
  clienteId: ObjectId,            // ref Cliente — para abrir la conversación desde la lista
  reportedBy: ObjectId,           // ref User — quien reporta (del token)
  reason: "offensive" | "incorrect",
  comment: String,                // opcional, ≤ 500
  status: "open" | "reviewed",    // default "open"
  reviewedBy: ObjectId,           // ref User — opcional
  reviewedAt: Date,               // opcional
  createdAt: Date,
  updatedAt: Date
}
// Índices: { tenantId: 1, status: 1, createdAt: -1 } · { tenantId: 1, messageId: 1, reportedBy: 1 } único
```
> Política de Google Play para contenido generado por IA: el móvil permite reportar una respuesta de
> Sofi como ofensiva o incorrecta y la empresa la revisa en la web (Asistente IA › Reportes). Un
> reporte por persona y mensaje; el segundo devuelve el primero.

## actividad_asesores  (tiempo activo del asesor por hora — HU-REP-06)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  userId: ObjectId,               // ref User — el asesor que latió
  hora: Date,                     // inicio de la hora UTC (min/s/ms a 0)
  segundosActivos: Number,        // suma del crédito de los latidos de esa hora
  primerLatido: Date,
  ultimoLatido: Date
}
// Índices: { tenantId: 1, userId: 1, hora: 1 } único · { tenantId: 1, hora: 1, userId: 1 } ·
//          TTL { hora: 1 } ~400 días
```
> Una cubeta por asesor y hora **UTC**, alimentada por `POST /api/activity/heartbeat`. Por hora y no
> por segmentos inicio/fin: el reporte reagrupa por día, semana o mes en la zona del visor sin partir
> segmentos en la medianoche local (error acotado en zonas con desfase de media hora). Un latido que
> cruza el cambio de hora reparte su crédito entre las dos cubetas.

## actividad_cursores  (último latido aceptado de cada asesor — HU-REP-06)
```js
{ _id: ObjectId, tenantId: ObjectId, userId: ObjectId, ultimoLatido: Date }
// Índices: { tenantId: 1, userId: 1 } único
```
> Serializa las pestañas: cada latido mueve el cursor con un `findOneAndUpdate` atómico (`$max`) y
> acredita solo lo transcurrido desde el anterior, venga de la pestaña que venga. Por eso dos
> pestañas abiertas no suman el doble.

## semaforos  (semaforización comercial de leads — HU-CRM-04)

Catálogo por tenant de cómo cada empresa clasifica sus oportunidades. Mismo patrón que
`estados`: nació como un enum de cuatro valores y se abrió a CRUD porque el vocabulario
comercial es de cada empresa, no del producto.

| Campo | Tipo | Notas |
|---|---|---|
| `tenantId` | ObjectId | Requerido e indexado. |
| `key` | string (≤40) | Slug estable derivado del `label`. **Es lo que se graba en `Lead.semaforo`**, así que no cambia al renombrar. |
| `label` | string (≤60) | Nombre visible, editable. |
| `color` | string | `#RRGGBB` elegido por la empresa. La UI lo pasa por el helper de contraste, nunca lo pinta crudo. |
| `orden` | number | Posición en la lista. Los cuatro de fábrica cuentan un recorrido: frío → potencial → cerrado, con el descarte al final. |
| `activo` | boolean | `false` = archivado: no se ofrece para clasificar, pero sigue resolviendo su etiqueta. |
| `esDefecto` | boolean | Uno de los cuatro sembrados. **No es informativo como en `estados`**: protege del archivado. |

Índices: `{ tenantId, key }` **único** (incluye los archivados, para no duplicar una clave que
los leads ya llevan grabada) y `{ tenantId, orden }` para la lectura del catálogo.

> Las cuatro claves sembradas (`azul`, `naranja`, `verde`, `rojo`) son **exactamente** los slugs
> de `Tag.semaforo`. Ver `docs/domain.md` §5 para los dos ejes de la semaforización y por qué
> estos cuatro no se archivan. La marca `Tenant.semaforosSeeded` registra que la siembra ya
> ocurrió, igual que `estadosSeeded`.

> **No hay borrado, ni siquiera para los que cree la empresa.** Los leads llevan la `key`
> grabada y borrarla dejaría filas mostrando una clave cruda. Se archiva con `activo: false`.

## contact_notes  (notas de seguimiento del contacto — HU-CRM-02)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  clienteId: ObjectId,            // ref Cliente — el contacto al que pertenece
  autorId: ObjectId,              // ref User — quién la escribió
  textoEnc: String,               // 1..2000; sufijo `Enc` histórico — se persiste en claro
  pendiente: Boolean,             // HU-PDF-01, default false; ausente en notas antiguas = false
  // HU-PDF-01 A1 — solo con `pendiente: true`; `null` en una nota normal:
  programadoDia: String | null,   // día civil "YYYY-MM-DD"; sin elegir = día del alta en la zona del usuario
  programadoHora: String | null,  // "HH:mm" de reloj; null = pendiente de todo el día
  estadoPendiente: "abierto" | "cerrado" | null,
  cerradoAt: Date | null,
  cerradoPorId: ObjectId | null,  // ref User — quién lo cerró
  // HU-PDF-02 — recordatorio del Organizador (todos opcionales; ausentes en notas antiguas):
  recordatorioAt: Date | null,    // instante UTC del aviso = programadoDia + (programadoHora ?? "08:00") en programadoTz
  programadoTz: String | null,    // zona IANA con que se agendó (legado: la del tenant, la rellena el barrido)
  notificadoPara: Date | null,    // recordatorioAt para el que ya se avisó; ≠ recordatorioAt ⇒ falta avisar
  vecesPospuesto: Number,         // default 0; > 0 con aviso futuro ⇒ estado POSPUESTO
  avisoAntesMin: 0 | 5 | 10,      // HU-PDF-02 A1 — «Recordarme N minutos antes»; default 0
  avisoAt: Date | null,           // instante en que se avisa = recordatorioAt − avisoAntesMin
  createdAt, updatedAt
}
// Índice: { tenantId: 1, clienteId: 1, createdAt: -1 }   (es exactamente la consulta de la tarjeta)
// Índices parciales (HU-PDF-01 A1), partialFilterExpression: { pendiente: true }:
//   { tenantId: 1, estadoPendiente: 1, programadoDia: 1, programadoHora: 1, createdAt: 1, _id: 1 }
//     (abiertos en orden de agenda y rango del PDF por día programado)
//   { tenantId: 1, estadoPendiente: 1, cerradoAt: -1, _id: -1 }   (historial de cerrados)
// Índices parciales (HU-PDF-02), mismo partialFilterExpression:
//   { tenantId: 1, estadoPendiente: 1, recordatorioAt: 1, _id: 1 }  (listados del Organizador por estado)
//   { tenantId: 1, autorId: 1, estadoPendiente: 1, avisoAt: 1 }  («activos» de un usuario, A1)
//   { tenantId: 1, estadoPendiente: 1, avisoAt: 1 }  (barrido por instante de aviso, A1)
```
> **Colección propia, no un subdocumento de `clientes`.** Mismo motivo que `messages`: el documento
> del contacto no debe crecer sin techo, y paginar o auditar notas sueltas desde un array embebido
> es incómodo.

> **La nota es sensible entera, no por campos.** Es prosa libre donde acaba cualquier cosa
> (condiciones de pago, datos de un tercero, un motivo personal) y no hay forma de enmascararla
> selectivamente. Por eso su gate va a nivel de **ruta** (`authorizeSubrol`) y no de campo: un
> `coordinator`/`secretary` recibe `403` tanto al leerlas como al crearlas. Consecuencia de producto
> asumida a conciencia.

> **Se edita y se borra desde HU-PDF-01.** Hasta entonces la nota solo se agregaba; la historia de
> pendientes necesita cambiar su texto, activar o quitar el pendiente y eliminarla
> (`PATCH`/`DELETE /api/clientes/:clienteId/notas/:notaId`). Cada cambio se audita
> (`contact-note.update|delete`) **sin el texto**. Sigue sin haber adjuntos.

> **El pendiente es un atributo de la nota, no una colección.** `pendiente: true` hace que la nota
> aparezca en la columna «Pendientes» del embudo y en su PDF. Así texto, vida y borrado son los de
> la nota y no hay copia que sincronizar (HU-PDF-01).

> **El recordatorio del Organizador también es la nota (HU-PDF-02).** Crear, editar o reprogramar
> un pendiente recalcula `recordatorioAt` en el mismo documento y rearma `notificadoPara`: nunca hay
> dos recordatorios para una nota. Los estados PENDIENTE / VENCIDO / POSPUESTO / CERRADO **no se
> guardan**: se derivan de `estadoPendiente`, `recordatorioAt`, `vecesPospuesto` y la hora actual
> (`organizador.estado.ts`). Ver ADR 0020.

## pendiente_eventos  (historial de los pendientes — HU-PDF-02)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  notaId: ObjectId,               // ref ContactNote — el pendiente
  clienteId: ObjectId,            // ref Cliente
  responsableId: ObjectId,        // ref User — autor de la nota al momento del evento
  tipo: "programado" | "reprogramado" | "vencido" | "pospuesto" | "cerrado" | "reabierto",
  actorId: ObjectId | null,       // null = el sistema (barrido del worker)
  at: Date,
  antes:   { dia, hora, recordatorioAt } | null,
  despues: { dia, hora, recordatorioAt } | null,
  motivo: String | null,          // justificación de un aplazamiento
  motivos: [{ key: String | null, motivoId: ObjectId | null, nombre: String }],  // cierre: snapshot
  otroMotivo: String | null,      // texto de «Otros motivos» (no entra al catálogo)
  comentario: String | null,
  tagIds: [ObjectId],             // etiquetas aplicadas al cliente en esa acción
  origen: "organizador" | "rapido" | "nota" | "sistema"
}
// Índices: { tenantId, notaId, at, _id } (historial de un pendiente) · { tenantId, at: -1, _id: -1 } (feed)
//          { tenantId, notaId, "despues.recordatorioAt" } UNIQUE parcial { tipo: "vencido" }
//          (un único «venció» por instante aunque dos barridos coincidan)
```
> **Append-only y sin el texto de la nota**, igual que `audit_events`: el historial se lee con el
> gate de notas, pero el texto ya vive en la nota y no se duplica.

## motivos_cierre  (catálogo de motivos de cierre del tenant — HU-PDF-02)
```js
{ _id, tenantId /* required + index */, nombre: String /* 3..80 */, creadoPorId: ObjectId, createdAt, updatedAt }
// Índice: { tenantId: 1, nombre: 1 } UNIQUE, collation { locale: "es", strength: 2 }
```
> Solo los **personalizados**: los nueve predefinidos viven en el código (`MOTIVOS_PREDEFINIDOS`)
> con una `key` estable. Compartidos por toda la empresa (decisión de producto).

## organizador_preferencias  (switch del Organizador por usuario — HU-PDF-02)
```js
{ _id, tenantId /* required */, userId: ObjectId, activo: Boolean, createdAt, updatedAt }
// Índice: { tenantId: 1, userId: 1 } UNIQUE. Sin documento ⇒ activo.
```

## contact_options  (catálogos de interés / objeción / rol — HU-CRM-02)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  tipo: "interes" | "objecion" | "rol",
  key: String,                    // 1..40, slug derivado del label AL CREARLA; NO cambia al renombrar
  label: String,                  // 1..60
  color: String,                  // "#RRGGBB": DATO del tenant, igual que en `tags`. default #475569
  orden: Number,                  // posición en el desplegable, la decide el admin (no alfabético)
  activo: Boolean,                // false = archivada
  esDefecto: Boolean,             // sembrada por el sistema; informativa, se edita como cualquier otra
  createdAt, updatedAt
}
```
Índices:
- `{ tenantId: 1, tipo: 1, key: 1 }` **unique**, incluidas las archivadas: si no, "crear" una con la
  clave de una archivada duplicaría el valor que los contactos ya llevan grabado.
- `{ tenantId: 1, tipo: 1, orden: 1 }` — la lectura del catálogo, siempre ordenada.

> **Estos tres campos dejaron de ser `enum` en `clientes`.** Eran un supuesto del vertical Pre-ICFES
> metido en el modelo: una inmobiliaria no objeta por "tiempo". Ahora son datos del tenant, y quien
> valida que una clave exista y esté activa es `assertOpcionesValidas`, no Mongoose.

> **`key` estable, `label` y `color` mutables.** `Cliente.nivelInteres` guarda la `key`, no una
> referencia: renombrar "Frío" a "Poco interés" o cambiarle el color debe conservar el vínculo con
> los contactos ya clasificados. Mismo criterio que `Tag.semaforo`.

> **Borrar archiva si está en uso.** Un `DELETE` de una opción que algún contacto tiene registrada
> la pone `activo: false` en vez de eliminarla, para que esas fichas sigan resolviendo su etiqueta en
> lugar de mostrar la clave cruda. La respuesta dice cuál de las dos cosas pasó.

> **El color de fábrica del interés es un semáforo térmico:** frío `#2563EB` (azul), tibio `#CA8A04`
> (ámbar), caliente `#DC2626` (rojo). Los hex salen de la misma gama que ofrece el selector de
> etiquetas, para que el CRM entero hable de "rojo" con un único rojo. La UI nunca los pinta crudos:
> pasan por `tagColors`, que garantiza 4.5:1 en claro y en oscuro.

## contact_fields  (catálogo de campos personalizados del contacto — HU-FLOW-05)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required + index
  key: String,                    // 1..40, slug derivado del label AL CREARLO; NO cambia al renombrar
  label: String,                  // 1..60
  labelNormalizado: String,       // sin mayúsculas, tildes ni espacios repetidos: hace única la etiqueta
  tipoDato: "texto" | "numero" | "fecha" | "booleano",   // default "texto"
  sensible: Boolean,              // default false; oculta el valor a quien no tenga el rol autorizado (ADR 0006/0017)
  orden: Number,
  activo: Boolean,                // false = archivado
  createdAt, updatedAt
}
```
Índices:
- `{ tenantId: 1, key: 1 }` **unique** y `{ tenantId: 1, labelNormalizado: 1 }` **unique**, incluidos los
  archivados: reutilizar la clave o la etiqueta de uno archivado duplicaría el valor que ya llevan
  los contactos. Crear uno con el nombre de un archivado lo **reactiva**.
- `{ tenantId: 1, activo: 1, orden: 1 }` — la lectura del catálogo.

> **Una sola clave por dato en toda la empresa.** Antes la `key` de cada atributo era un slug del
> texto que tecleaba cada asesor en cada contacto: «Colegio» e «Institución» eran dos atributos y
> ni los flujos ni la segmentación de campañas (`filtros.atributos[].key`) los juntaban. Ahora el
> campo se define una vez y lo comparten la ficha y el nodo `captura`. `Cliente.atributos[].key`
> **debe** existir en este catálogo (`PATCH /api/clientes/:id` → `400` si no); la etiqueta y
> `sensible` los fija el catálogo, no el body.

> **Claves reservadas.** `nombre`, `name`, `correo`, `email`, `documento`, `telefono`, `celular`,
> `rol`, `rolcontacto`, `nivelinteres` y `objecionprincipal` (normalizadas: sin tildes ni
> separadores) no pueden ser clave ni etiqueta de un campo personalizado: ya son datos fijos.

> **Backfill idempotente al arrancar** (`seed/backfill-contact-fields.ts`): por tenant, cada `key`
> presente en `Cliente.atributos` y ausente del catálogo se registra con el primer `label` y
> `sensible` por OR. Al editar una ficha antigua, los atributos heredados que aún no estén se
> registran en el momento.

## handoff_settings  (cuándo y a quién transfiere Sofi — HU-IA-03 · HU-IA-07)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required; índice ÚNICO: es configuración, no una colección
  activo: Boolean,                // default false: no cambia el comportamiento de nadie hasta que un admin lo encienda
  // A quién le llega la conversación (HU-IA-07). `asesorDestinoId` solo significa algo con "fijo".
  estrategiaDestino: "primero" | "menor_carga" | "fijo",   // default "primero"
  asesorDestinoId: ObjectId?,     // ref User (admin activo del tenant)
  // AUTH-06 (ADR 0019). Manda sobre los dos de arriba, que se siguen escribiendo un release.
  destino?: DestinoAsignacion,    // ver abajo; ausente en documentos previos → se deriva al leer
  mensajeTransicion: String,      // lo que lee el cliente al ser transferido
  reglas: {                       // los CUATRO disparadores de fábrica, objeto fijo
    explicitRequest: { activa: Boolean, frases: [String] },
    keyword:         { activa: Boolean, palabras: [String] },
    lowConfidence:   { activa: Boolean, umbral: Number | null },   // >= KB_MIN_SCORE
    intentPurchase:  { activa: Boolean, nivelMinimo: "tibio" | "caliente" }
  },
  // Condiciones que escribió el admin (HU-IA-07). Máx. 10; subdoc con _id: false.
  condicionesExtras: [{
    key: String,                  // slug derivado del nombre AL CREARLA; estable al renombrar
    nombre: String,               // 2..40; es lo que la bandeja pinta al transferir
    activa: Boolean,
    palabras: [String]            // 1..30, cada una de 2..80 caracteres
  }],
  announceHumanOption: Boolean,   // META-05, default false: la 1.ª respuesta de Sofi dice cómo pedir una persona
  createdAt, updatedAt
}
// Índices: { tenantId: 1 } unique
```
> **Un documento por empresa, no una colección de reglas.** Los disparadores de fábrica son cuatro y
> fijos, y su **orden es su prioridad** — la fija el producto, no cada empresa, para que dos tenants
> con la misma configuración se comporten igual. Por eso no hay campo `orden`.
>
> **Las condiciones propias son una lista dentro del mismo documento.** Mismo `PUT`, sin colección ni
> endpoints nuevos, y sin criterio de orden que inventar: el orden es el del array, que es el que ve
> quien las configura. Se evalúan **después** de las dos reglas de texto de fábrica y **antes** de
> `lowConfidence`/`intentPurchase`, porque son gratis: no llaman al modelo.
>
> **`DestinoAsignacion` (AUTH-06, `packages/shared/src/destino-usuarios.ts`):**
> `{ modo: "usuario", usuarioId, reserva }` | `{ modo: "grupo", grupo, criterio: "primero" | "menor_carga",
> soloEnLinea: Boolean, reserva }`. `grupo`: `{ tipo: "todos" }` | `{ tipo: "rol", rol, excluirPrincipal? }`
> | `{ tipo: "equipo", coordinadorId, incluirCoordinador? }`. `reserva`: `{ tipo: "cualquiera" }` |
> `{ tipo: "grupo", grupo }` | `{ tipo: "sin_asignar" }`. Se guarda como `Mixed`; la forma la valida
> Zod en el borde. Sin migración: un documento sin `destino` lo deriva de `estrategiaDestino`.
>
> **`estrategiaDestino` y `condicionesExtras` no necesitaron migración.** Los documentos guardados
> antes de HU-IA-07 no los traen, y el servicio los deriva al leer (`asesorDestinoId ? "fijo" :
> "primero"`, y `[]`). Un tenant que no abra esa pantalla se comporta exactamente igual que antes.

## send_window_configs  (horarios de envío por tipo de mensaje — HU-CONF-01)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,             // required; índice ÚNICO: un documento por empresa
  activo: Boolean,                // default false: sin documento, o apagado, todo sale a cualquier hora
  zonaHoraria: String,            // IANA; default "America/Bogota". Las franjas y fechas se leen en ella
  reglas: [{                      // una por categoría (las seis, sin repetir); subdoc _id: false
    categoria: "asesor" | "plantilla_manual" | "ia" | "flujo" | "recordatorio" | "campana",
    modo: "libre" | "restringido",
    franjas: [{                   // máx. 10; sin solapes en el anillo semanal
      dias: [Number],             // 0 = domingo … 6 = sábado
      desde: "HH:mm",             // 00:00–23:59
      hasta: "HH:mm"              // 00:00–24:00; desde > hasta = cruza la medianoche (pertenece al día en que empieza)
    }]
  }],
  excepciones: [{                 // máx. 200; fecha única
    fecha: "YYYY-MM-DD",          // en la zona del tenant
    tipo: "cerrado" | "franjas",
    franjas: [{ desde, hasta }]?, // solo con "franjas"; un solo día, sin cruzar la medianoche
    categorias: [String]?,        // vacío/ausente = todas
    motivo: String?,              // ≤ 80
    origen: "manual" | "festivo"?
  }],
  actualizadoPor: ObjectId|null,  // ref User
  version: Number,                // $inc en cada PUT
  createdAt, updatedAt
}
// Índices: { tenantId: 1 } unique
```
> **Una excepción manda sobre el día entero** (00:00–24:00), incluida la cola de una franja nocturna
> del día anterior. La política se evalúa en `send-window.policy.ts` (pura) y se cachea por proceso
> 60 s con clave `tenantId`; un `PUT` invalida la caché de web y worker por Redis
> (`send-window:invalidate`). Ver `docs/domain.md` §4ter y ADR 0014.

## prompt_templates  (system prompt por método y empresa — HT-AI-01 · HU-IA-01)
```js
{
  _id: ObjectId,
  tenantId: ObjectId | null,       // null = plantilla GLOBAL de fábrica (fallback del producto)
  method: "chat" | "extract" | "classify" | "summary" | "topic",   // topic: HU-REP-03
  version: String,                 // sube en cada guardado del admin; entra en la clave de caché
  systemPrompt: String,            // qué debe y qué no debe hacer el asistente
  tono: String | undefined,        // HU-IA-01 — opcional; undefined = tono por defecto del código
  isActive: Boolean,
  createdAt, updatedAt
}
// Índice: { tenantId: 1, method: 1, isActive: 1 }
```
> **`tenantId: null` es una excepción documentada** al aislamiento, análoga al login: es la
> plantilla de fábrica del producto, no el dato de ninguna empresa. `AIService.resolveTemplate`
> busca primero la del tenant (vía repositorio scoped) y solo cae a la global si no existe.
>
> **`tono` va separado de `systemPrompt` por una razón mecánica**, no estética: `generateReply`
> compone `Tono: ${tono}. ${instrucciones}`, así que meter el tono dentro del prompt lo enviaría
> dos veces y cobraría sus tokens dos veces.
>
> **Subir `version` en cada guardado es lo que invalida la caché** (la clave de IA es
> `template.version:kbVersion`): sin ese bump, cambiar el prompt seguiría sirviendo respuestas
> generadas con el anterior. Las globales `chat`, `summary`, `classify`, `extract` y
> `topic` (HU-REP-03) las siembra `seed-prompt-templates.ts` de forma idempotente; sin la de `chat`, el chatbot lanza `AppError(500)`.

## ai_usage_logs  (métricas de cada llamada a AIService — HT-AI-01)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  method: "chat" | "extract" | "classify" | "summary" | "topic",
  llmModel: String,               // p.ej. "gemini-1.5-flash" (env.GEMINI_MODEL)
  promptTokens: Number,
  completionTokens: Number,
  totalTokens: Number,
  cacheHit: Boolean,
  fromFaq: Boolean,                // respondida por cortocircuito de FAQ, sin generación (HU-KB-02)
  durationMs: Number,
  esPrueba: Boolean,               // HU-IA-08: consumo del chat de prueba (cuesta tokens reales); default false
  createdAt                        // { timestamps: { createdAt: true, updatedAt: false } }
}
// Índices: { tenantId: 1 }, { tenantId: 1, createdAt: -1 }
// TTL: { createdAt: 1 }, expireAfterSeconds: 7776000 (90 días) — ciclo de vida de MÉTRICAS
// operativas. La auditoría persistente vive aparte, en ai_response_contexts (sin TTL).
```
> Es la entidad "respuesta de IA" que expone `GET /api/ai/responses` y el `:id` de
> `GET /api/ai/responses/:id/context` (HU-KB-04): se crea una fila por cada llamada a
> `AIService.chat/extract/classify/classifyTopic/summarize`, exista o no trace de auditoría asociado.

## ai_response_contexts  (trazabilidad de fuentes/contexto — HU-KB-04)
```js
{
  _id: ObjectId,
  tenantId: ObjectId,
  usageLogId: ObjectId,            // ref AiUsageLog — 1:1, la llamada que este trace documenta
  promptSnapshot: {
    method: "chat" | "extract" | "classify" | "summary" | "topic",
    version: String,               // versión del PromptTemplate VIGENTE en el momento de generar
    systemPrompt: String,          // texto completo del prompt de sistema usado
  },
  retrievedChunks: [ { texto: String, documentId: String, score: Number } ],  // poblado desde HU-IA-01
  kbVersion: Number | null,        // Tenant.kbVersion en el momento de la llamada
  createdAt                        // { timestamps: { createdAt: true, updatedAt: false } }
}
// Índices: { tenantId: 1, usageLogId: 1 } unique
// SIN índice TTL: retención indefinida (auditoría). Política de expiración/compliance pendiente
// de una HU futura — ver docs/specs/HU-KB-04-contexto-ia/spec.md → Fuera de alcance.
```
> Se escribe fire-and-forget desde `AIService.chat()` (los tres caminos: hit de caché exacta, hit
> de FAQ y generación real), sin bloquear la respuesta al llamador. Desde **HU-IA-01**,
> `retrievedChunks` llega poblado en la rama de **generación real**: es el contexto que
> `searchKnowledge()` (RAG) recuperó y que sustentó la respuesta. En los hits de caché y de FAQ
> sigue persistiéndose vacío **a propósito**: ahí no hubo recuperación que auditar. `extract()`,
> `classify()` y `summarize()` no escriben `AiResponseContext` — solo `chat()` produce "respuestas"
> auditables en el sentido de esta HU.

---

## Relaciones (resumen)

```
Tenant 1──┬──N User
          ├──N MetaIntegration   (phoneNumberId único GLOBAL)
          ├──N Cliente ──N Message
          │        └──1 CatalogItem (interesItemId)
          │        └──1 User (asesorId)
          ├──N CatalogItem
          ├──N Campaign ──N CampaignRecipient ──1 Cliente
          ├──N KbDocument ──N KbChunk   (RAG: embeddings + Atlas Vector Search)
          ├──N AuditEvent ──1 User (actorId)   (auditoría genérica — HU-OMNI-02)
          ├──N AiUsageLog ──1 AiResponseContext (usageLogId, 1:1, sin TTL — HU-KB-04)
          └──N Flow ──N FlowState ──1 Cliente
Plan 1──N Tenant            (Plan es catálogo GLOBAL, sin tenantId)
Tenant 1──N TenantUsage     (uno por periodo YYYY-MM)
User(superadmin) tenantId=null  (global)
```

## `estados`

Catálogo por tenant de las **etapas del pipeline de leads** (HU-CRM-03). Antes eran el enum fijo
`ESTADOS_COMERCIALES`, igual para todas las empresas — el mismo supuesto de vertical que ya se sacó
del modelo en `contact_options`.

| Campo | Tipo | Notas |
|---|---|---|
| `tenantId` | ObjectId | Requerido e indexado. |
| `key` | string (≤40) | Slug estable derivado del `label`. **Es lo que se graba en `Lead.estado`**, así que no cambia al renombrar. |
| `label` | string (≤60) | Nombre visible, editable. |
| `color` | string | `#RRGGBB` elegido por la empresa. La UI lo pasa por el helper de contraste, nunca lo pinta crudo. |
| `orden` | number | Posición en el pipeline. El orden cuenta una historia; alfabético la rompe. |
| `activo` | boolean | `false` = archivado: no se ofrece para filtrar, pero sigue resolviendo su etiqueta. |
| `esDefecto` | boolean | Sembrado al crear el tenant. Informativo. |
| `esSalida` | boolean | Etapa terminal del embudo (HU-PIPE-01). **Descriptivo, no restrictivo**: marca qué columnas cierran el recorrido para que la UI las señale, sin bloquear ninguna transición. |
| `esConversion` | boolean | Cuenta como **conversión** en las métricas de campañas (HU-MARK-04): un lead que **entra** aquí (desde una etapa que no lo es) dentro de la ventana de atribución convierte para la última campaña que le escribió. De fábrica, `pagado` en tenants nuevos; los existentes lo marcan en `/etapas`. Descriptivo como `esSalida`. |

Índices: `{ tenantId, key }` **único** (incluye los archivados, para no duplicar una clave que los
leads ya llevan grabada) y `{ tenantId, orden }` para la lectura del catálogo.

> Desde HU-PIPE-01 se siembra además **`declinado`** («Declinado», `esSalida: true`), que convive
> con `perdido`: `perdido` es la oportunidad que se enfrió y `declinado` la que dijo que no. Los
> tenants anteriores la reciben por `backfillEstadoDeclinado()`, un backfill dirigido — la siembra
> general ya no pasa por ellos porque llevan `estadosSeeded: true`.
>
> Las cinco claves sembradas (`nuevo`, `en_gestion`, `pago_pendiente`, `pagado`, `perdido`) son
> **exactamente** los valores del enum anterior, así que el paso de enum a catálogo no necesita
> migrar un solo documento. `Lead.estado` deja de tener `enum` en el schema: lo valida el service
> contra el catálogo del tenant.
