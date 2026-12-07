# HU-BILL-04 — Plan técnico

> CÓMO se implementa `spec.md`. Respeta el `CLAUDE.md` raíz (reglas 1–8), `apps/backend/CLAUDE.md`
> (patrón de feature, cadena de middlewares, `config/` con Zod, logs sin PII), `docs/multi-tenancy.md`
> y los ADR 0005, 0020, 0021, 0022, 0023, 0024, 0025 y **0026** (manda). Rama `feat/HU-BILL-04`, que
> parte de `docs/ADR-0026`. Código nuevo en inglés; campos legados en el borde. Sin frontend y sin
> dependencias nuevas.

## 0. Lo que se verificó en la documentación de Wompi (2026-12-04)

Cierra los ⚠️ del ADR 0026 y de `docs/integrations/wompi.md` §12 que esta spec puede cerrar:

| Punto | Resultado | Efecto en el diseño |
|---|---|---|
| Crear la fuente | `POST /v1/payment_sources`, llave privada, `type: CARD`, `token`, `customer_email`, `acceptance_token`, `accept_personal_auth` (tokens obligatorios). Respuesta: `{ id, public_data: { type }, type, status }`. Token no aprobado → `UNPROCESSABLE` | El `POST` no trae los datos de la tarjeta: se lee la fuente con `GET` después |
| Estados de la fuente | `AVAILABLE`, `PENDING`, `DECLINED`, `ERROR`, `VOIDED` | Solo `AVAILABLE` se guarda |
| Datos de la tarjeta | `GET /v1/payment_sources/{id}` → `public_data` con `bin`, `last_four`, `exp_month`, `exp_year`, `card_holder`. **No hay `brand` documentado** | Marca derivada del `bin` (o de `brand` si viniera). `card_holder` y `bin` nunca se guardan |
| 3DS en la fuente | El `POST` queda `PENDING`; se consulta con `GET` cada 2 s hasta `AVAILABLE`/`DECLINED`/`ERROR`. El desafío (`CHALLENGE`) necesita al usuario. La activación la hace el equipo de fraude de Wompi; 3RI protege los cobros automáticos (Mastercard) | Consulta de 10 s; si sigue `PENDING`, ver la decisión pendiente de `spec.md` |
| Cobro con la fuente | `amount_in_cents`, `currency`, `reference`, `customer_email`, `payment_method.installments`, `payment_source_id`, `recurrent` (`true` = mismo monto periódico; COF solo Visa/Mastercard con procesador RBM, si no sale como no-COF). La firma aparece en el ejemplo normal; no se dice si es obligatoria con COF | Se envía **siempre** la firma, sin `expirationTime` |
| Eventos | Solo `transaction.updated`, `nequi_token.updated`, `bancolombia_transfer_token.updated` | Ninguno para fuentes de tarjeta: el webhook no cambia |
| Widget en modo tokenización | **No verificado** (`data-widget-operation="tokenize"`) | Sigue ⚠️ para HU-BILL-12; el backend solo recibe el token |

Queda ⚠️ para la prueba de contrato y HT-PAY-06: si Wompi exige que el `customer_email` del cobro
coincida con el de la fuente (esta spec usa el del principal para la fuente y el `billingEmail` del
perfil fiscal para el cobro) y qué devuelve un cobro no-COF que Wompi deriva a 3DS.

## 1. Archivos a crear / tocar

```
apps/backend/src/
├── config/
│   ├── renewal-env.ts                          # NUEVO: forma Zod de RENEWAL_*, LEGAL_RECURRING_*,
│   │                                           #        RATE_LIMIT_PAYMENT_METHOD_MAX + refine del reintento
│   ├── renewal-env.test.ts                     # NUEVO: defaults, rangos, refine
│   ├── env.ts                                  # TOCAR: ...renewalEnvShape y el refine
│   ├── rate-limits.ts                          # TOCAR: PAYMENT_METHOD_LIMIT { windowMs, prefix }
│   └── queues.ts                               # TOCAR: SUBSCRIPTION_RENEWAL_* + subscriptionRenewalQueue
├── integrations/payments/
│   ├── payment-provider.interface.ts           # TOCAR: tipos de fuente y las 3 operaciones nuevas
│   ├── wompi.http.client.ts                    # TOCAR: post() sin reintento; 400/422 → AppError 422
│   ├── wompi.signature.ts                      # TOCAR: expirationTime opcional ('' si falta)
│   ├── wompi.payment-source.ts                 # NUEVO: esquemas Zod de la fuente, mapeo de estado, brandFromBin
│   ├── wompi.provider.ts                       # TOCAR: createPaymentSource, getPaymentSource, chargePaymentSource
│   ├── stub-payment.provider.ts                # TOCAR: las 3 operaciones, deterministas, + helpers de test
│   └── *.test.ts                               # TOCAR/NUEVO: http (post), signature, provider, stub, payment-source
├── middlewares/
│   └── rate-limit.middleware.ts                # TOCAR: createPaymentMethodLimiter (clave = tenantId del token)
├── features/billing/
│   ├── billing.types.ts                        # TOCAR: IPaymentMethod*, PaymentOrigin, RenewalIssueCode,
│   │                                           #        IRenewalStatus, DTOs nuevos, CrearPagoPendienteDTO ampliado
│   ├── payment-method.model.ts                 # NUEVO: colección payment_methods
│   ├── payment.model.ts                        # TOCAR: origin, renewalFor, renewalAttempt, paymentMethodId,
│   │                                           #        aceptaciones condicional, índice único del ciclo
│   ├── subscription.model.ts                   # TOCAR: renewalIssue
│   ├── billing.validation.ts                   # TOCAR: savePaymentMethodSchema, autoRenewSchema
│   ├── payment-method.service.ts               # NUEVO: save / get / remove de la tarjeta, getActivePaymentMethod
│   ├── auto-renew.service.ts                   # NUEVO: setAutoRenew (transacción con la tarjeta)
│   ├── renewal.rules.ts                        # NUEVO: decideRenewalAction (pura), isFailedRenewal, cardExpiresBefore
│   ├── renewal.service.ts                      # NUEVO: listRenewalCandidates (global, solo ids), sweepRenewals,
│   │                                           #        chargeRenewal (scoped), getRenewalStatus
│   ├── billing-plan-price.ts                   # NUEVO: resolvePlanPrice(planId, period) compartido con createAttempt
│   ├── payment.service.ts                      # TOCAR: crearPagoPendiente acepta los campos de renovación
│   ├── billing-attempt.service.ts              # TOCAR: usar resolvePlanPrice; 409 ante renovación PENDIENTE
│   ├── subscription.service.ts                 # TOCAR: activateSubscriptionFromPayment pone renewalIssue: null
│   ├── billing-subscription.service.ts         # TOCAR: autoRenew + renewal en la respuesta
│   ├── billing.mappers.ts                      # TOCAR: origin en IPaymentResponse y en el historial; toPaymentMethodResponse
│   ├── billing.controller.ts                   # TOCAR: 4 controllers nuevos
│   ├── billing.routes.ts                       # TOCAR: 4 rutas (exentas, solo principal)
│   ├── payment-method.service.test.ts          # NUEVO
│   ├── auto-renew.service.test.ts              # NUEVO
│   ├── renewal.rules.test.ts                   # NUEVO
│   ├── renewal.service.test.ts                 # NUEVO
│   ├── renewal.isolation.test.ts               # NUEVO: A/B en endpoints y barrido
│   └── billing-payment-method.routes.test.ts   # NUEVO: HTTP, 403, 409, 429, sin 402
├── workers/
│   ├── subscription-renewal.processor.ts       # NUEVO: processRenewalSweepJob, processRenewalChargeJob
│   └── subscription-renewal.processor.test.ts  # NUEVO
├── worker.ts                                   # TOCAR: Worker de subscription-renewal + upsertJobScheduler
└── app.gating-inventory.test.ts                # TOCAR: 4 rutas exentas nuevas

docs/
├── api-contract.md                             # TOCAR: 4 filas nuevas; subscription, payments, attempts, exentas (l. 36)
├── data-model.md                               # TOCAR: detalle del pago renewal; aceptaciones condicional
├── multi-tenancy.md                            # TOCAR: §5 entrada 10 (barrido de renovación)
├── integrations/wompi.md                       # TOCAR: §8 (RATE_LIMIT_PAYMENT_METHOD_MAX), §9, §11, §12 (⚠️ cerrados)
├── 00-deploy.md                                # TOCAR: variables de renovación y legales recurrentes
└── architecture.md                             # TOCAR: cola subscription-renewal
apps/backend/CLAUDE.md                          # TOCAR: lista de exentas y tercer uso del limitador
```

`app.ts` no cambia: `/api/billing` ya está montado. `payment.aplicacion.ts`,
`reconciliation.service.ts` y `workers/payment-event.processor.ts` **no** cambian.

## 2. Contratos

### 2.1 Configuración (`config/renewal-env.ts`)

```ts
const LANDING = 'https://landing-page-sofiapp-final.vercel.app/#terminos';

// HU-BILL-04 (ADR 0026): automatic renewal and the recurring-charge authorization.
export const renewalEnvShape = {
  RENEWAL_DAYS_BEFORE: z.coerce.number().int().min(1).max(15).default(3),
  RENEWAL_RETRY_AFTER_HOURS: z.coerce.number().int().min(1).max(72).default(24),
  LEGAL_RECURRING_URL: z.string().url().default(LANDING),
  LEGAL_RECURRING_VERSION: z.string().min(1).default('2026-12'),
  RATE_LIMIT_PAYMENT_METHOD_MAX: z.coerce.number().int().positive().default(5),
} as const;

/** The retry must fit inside the window: otherwise the cycle expires before it. */
export function isRenewalRetryInsideWindow(e: { RENEWAL_DAYS_BEFORE: number; RENEWAL_RETRY_AFTER_HOURS: number }): boolean {
  return e.RENEWAL_RETRY_AFTER_HOURS < e.RENEWAL_DAYS_BEFORE * 24;
}
```

`env.ts`: `...renewalEnvShape` en `EnvSchema` y un `.refine(isRenewalRetryInsideWindow, …)` (o
`superRefine`) que nombra la variable sin imprimir valores.

Constantes de código (no de despliegue), en `renewal.service.ts`:
`RENEWAL_PAYMENT_TTL_MINUTES = 60`, `RENEWAL_SWEEP_EVERY_MS = 60 * 60_000`,
`RENEWAL_BATCH_SIZE = 100`; en `payment-method.service.ts`: `SOURCE_POLL_INTERVAL_MS = 2_000`,
`SOURCE_POLL_MAX_MS = 10_000`.

`rate-limits.ts`: `PAYMENT_METHOD_LIMIT = { windowMs: 10 * 60_000, prefix: 'rl:billing:payment-method:' }`.

### 2.2 Proveedor (`payment-provider.interface.ts`)

```ts
export type PaymentSourceStatus = 'AVAILABLE' | 'PENDING' | 'DECLINED' | 'ERROR' | 'VOIDED';

export interface PaymentSourceAcceptance {
  acceptanceToken: string;
  personalDataAuthToken: string;
}

export interface ProviderPaymentSource {
  id: string;                          // Wompi returns a number; stored as string
  /** `null` = status unknown to SofiApp. */
  status: PaymentSourceStatus | null;
  providerStatus: string;
  card: {
    bin: string | null;                // only to derive the brand; never persisted
    last4: string | null;
    expMonth: number | null;
    expYear: number | null;
    brand: string | null;              // only if Wompi ever sends it
  } | null;
}

export interface ChargePaymentSourceParams {
  paymentSourceId: string;
  reference: string;
  amountInCents: number;
  currency: 'COP';
  customerEmail: string;
  recurrent: boolean;
}

export interface IPaymentProvider {
  // ...existing operations
  /** POST, never retried. */
  createPaymentSource(token: string, customerEmail: string, acceptance: PaymentSourceAcceptance): Promise<ProviderPaymentSource>;
  /** GET, retried like the other reads. */
  getPaymentSource(id: string): Promise<ProviderPaymentSource>;
  /** POST, never retried. Returns the transaction as Wompi created it (usually PENDING). */
  chargePaymentSource(params: ChargePaymentSourceParams): Promise<TransaccionProveedor>;
}
```

**Wompi** (`wompi.provider.ts` + `wompi.payment-source.ts`):

- `createPaymentSource`: valida que el token empiece por `tok_test_`/`tok_prod_` según `cfg.env`
  (`AppError` 400) y hace
  `http.post('/payment_sources', { type: 'CARD', token, customer_email, acceptance_token, accept_personal_auth }, { headers: authPrivada })`.
  Respuesta: `z.object({ data: z.object({ id: z.union([z.number(), z.string()]), status: z.string(), public_data: z.record(z.unknown()).optional() }) })`.
- `getPaymentSource`: `http.get('/payment_sources/{id}')`; `public_data` con `bin`, `last_four`,
  `exp_month`, `exp_year` como `string | number` opcionales → normalizados (`expMonth` 1–12,
  `expYear` de 4 dígitos; fuera de rango → `null`).
- `chargePaymentSource`: valida referencia (`esReferenciaValida`), monto entero ≥ 1 y que
  `paymentSourceId` sea numérico (`/^\d+$/`, si no `AppError` 400). Cuerpo:
  `{ amount_in_cents, currency, reference, customer_email, payment_method: { installments: 1 }, payment_source_id: Number(id), recurrent, signature: firmarIntegridad({ reference, amountInCents, currency, integritySecret }) }`.
  Respuesta con `UnaTransaccionSchema` → `aTransaccion` (el mismo mapeo de siempre).
- `mapPaymentSourceStatus(raw)`: los cinco valores conocidos; otro → `null`.
- `brandFromBin(bin)`: `4…` → `VISA`; `51–55…` o `2221–2720…` → `MASTERCARD`; otro → `null`.

**Cliente HTTP** (`wompi.http.client.ts`): `post(ruta, body, { headers })` hace **un** solo intento
(`Content-Type: application/json`, mismo timeout). Mapeo: `200/201` → JSON; `400`/`422` →
`AppError('La pasarela rechazó la operación', 422)` (el servicio lo traduce a su mensaje); el resto
igual que `get` (`504`, `502`, `503`, `404`). Log `warn` solo con `{ ruta, status }`.

**Firma** (`wompi.signature.ts`): `expirationTime?: string`; sin ella la cadena es
`reference + amountInCents + currency + integritySecret`. Vector propio nuevo en el test y en
`wompi.md` §10.

**Stub**: `createPaymentSource` → `AVAILABLE` con `bin '424242'`, `last4 '4242'`, `12/2030`, salvo
tokens especiales (`tok_test_declined…` → `DECLINED`; `tok_test_pending…` → `PENDING`;
`tok_test_amex…` → `bin '378282'`). `getPaymentSource` devuelve lo guardado (helper
`setPaymentSourceStatus(id, status)` para simular el paso de `PENDING` a `AVAILABLE`).
`chargePaymentSource` crea y siembra una transacción con id nuevo y el estado de
`setNextChargeOutcome(status | 'throw')` (default `PENDING`), registra la llamada
(`chargeCalls`) para los tests.

### 2.3 Tipos (`billing.types.ts`)

```ts
export const PAYMENT_ORIGINS = ['checkout', 'renewal'] as const;
export type PaymentOrigin = (typeof PAYMENT_ORIGINS)[number];
export const RENEWAL_ISSUE_CODES = ['price_missing', 'plan_inactive'] as const;
export type RenewalIssueCode = (typeof RENEWAL_ISSUE_CODES)[number];
export const PAYMENT_METHOD_STATUSES = ['active', 'removed'] as const;
export type CardBrand = 'VISA' | 'MASTERCARD';

export interface IPaymentMethodAcceptance {
  recurringVersion: string;
  acceptedAt: Date;
  ip: string;
  wompiAcceptanceToken: string;
  wompiPersonalDataAuthToken: string;
}

export interface IPaymentMethod {
  tenantId: Types.ObjectId;
  provider: 'wompi';
  type: 'CARD';
  providerPaymentSourceId: string;
  brand: CardBrand;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  status: 'active' | 'removed';
  acceptance: IPaymentMethodAcceptance;
  createdBy: Types.ObjectId;
  removedAt: Date | null;
  removedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SavePaymentMethodDTO { cardToken: string; recurringAuthorizationVersion: string }
export interface SetAutoRenewDTO { enabled: boolean }

export interface IPaymentMethodResponse {
  id: string; brand: CardBrand; last4: string;
  expMonth: number | null; expYear: number | null; createdAt: string;
}
export interface IPaymentMethodView {
  card: IPaymentMethodResponse | null;
  legal: {
    recurring: { url: string; version: string };
    wompi: { termsUrl: string; personalDataUrl: string } | null;
  };
}

export interface IRenewalStatus {
  nextChargeAt: string | null;          // ISO
  nextChargeAmountCop: string | null;   // ADR 0005: money as string
  inProgress: boolean;
  lastFailure: { attempt: 1 | 2; failedAt: string; retryAt: string | null } | null;
  issue: RenewalIssueCode | null;
  cardExpiresBeforeNextCharge: boolean;
}

// ITenantSubscriptionResponse gains: autoRenew: boolean; renewal: IRenewalStatus
// IPayment / IPaymentResponse gain: origin, renewalFor, renewalAttempt, paymentMethodId;
//   `aceptaciones` becomes optional in IPayment (absent on renewal payments)
// ISubscription gains: renewalIssue: { code: RenewalIssueCode; detectedAt: Date } | null
// CrearPagoPendienteDTO becomes a union:
//   | { origin?: 'checkout'; aceptaciones: IAceptaciones; ...common }
//   | { origin: 'renewal'; renewalFor: Date; renewalAttempt: 1 | 2; paymentMethodId: string; ...common }

export type RenewalAction =
  | { kind: 'charge'; attempt: 1 | 2 }
  | { kind: 'not_due' | 'not_eligible' | 'in_progress' | 'already_paid' | 'retry_scheduled' | 'exhausted' };

export interface IRenewalCandidate { _id: Types.ObjectId; tenantId: Types.ObjectId }
export interface RenewalChargeJobData { tenantId: string; subscriptionId: string; renewalFor: string; attempt: 1 | 2 }
export type RenewalChargeOutcome =
  | 'charged' | 'charge_failed' | 'not_due' | 'suspended' | 'no_card' | 'issue'
  | 'no_fiscal_profile' | 'duplicate' | 'blocked_by_pending' | 'stale';
export interface IRenewalSweepSummary { checked: number; enqueued: number; skipped: number; failed: number }
```

`MESES_POR_PERIODO_COBRO`, `PERIODOS_COBRO` y `ESTADOS_PAGO` siguen saliendo de `@sofiapp/shared`.
Si HU-BILL-12 necesita `PaymentOrigin`, `RenewalIssueCode` o `IRenewalStatus` en el frontend, los
mueve a `shared` en su spec; aquí viven en el backend.

### 2.4 Modelos

**`payment-method.model.ts`** (colección `payment_methods`, exactamente `docs/data-model.md`):

```ts
const AcceptanceSchema = new Schema({
  recurringVersion: { type: String, required: true },
  acceptedAt: { type: Date, required: true },
  ip: { type: String, required: true },
  wompiAcceptanceToken: { type: String, required: true },
  wompiPersonalDataAuthToken: { type: String, required: true },
}, { _id: false });

const PaymentMethodSchema = new Schema<IPaymentMethodDocument>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  provider: { type: String, enum: ['wompi'], default: 'wompi', required: true },
  type: { type: String, enum: ['CARD'], default: 'CARD', required: true },
  providerPaymentSourceId: { type: String, required: true },
  brand: { type: String, enum: ['VISA', 'MASTERCARD'], required: true },
  last4: { type: String, required: true, match: /^\d{4}$/ },
  expMonth: { type: Number, min: 1, max: 12, default: null },
  expYear: { type: Number, min: 2000, max: 2100, default: null },
  status: { type: String, enum: PAYMENT_METHOD_STATUSES, default: 'active', required: true },
  acceptance: { type: AcceptanceSchema, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  removedAt: { type: Date, default: null },
  removedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true, collection: 'payment_methods', strict: 'throw' });

// One active card per tenant: the database enforces it even with two concurrent saves.
PaymentMethodSchema.index({ tenantId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
PaymentMethodSchema.index({ providerPaymentSourceId: 1 }, { unique: true });
```

`strict: 'throw'` hace que un intento de guardar un campo no previsto (el token, el `bin`, el
titular) falle en vez de descartarse en silencio.

**`payment.model.ts`**:

```ts
origin: { type: String, enum: PAYMENT_ORIGINS, default: 'checkout', required: true },
renewalFor: { type: Date, default: null },
renewalAttempt: { type: Number, enum: [1, 2, null], default: null },
paymentMethodId: { type: Schema.Types.ObjectId, ref: 'PaymentMethod', default: null },
aceptaciones: {
  type: AceptacionesSchema,
  // ADR 0026: a renewal payment relies on the acceptances of the card it is charged to.
  required(this: IPayment): boolean { return this.origin !== 'renewal'; },
},
// + validador de documento: origin 'renewal' ⇒ renewalFor, renewalAttempt y paymentMethodId no nulos.

// One charge per attempt and cycle (ADR 0026 §7). The subscription is unique per tenant, so
// tenantId identifies it. The guarantee lives here, not in the BullMQ jobId.
PaymentSchema.index(
  { tenantId: 1, renewalFor: 1, renewalAttempt: 1 },
  { unique: true, partialFilterExpression: { origin: 'renewal' } },
);
```

Los pagos anteriores no tienen `origin`: el índice parcial no los incluye y el mapper los lee como
`checkout` (`doc.origin ?? 'checkout'`). No hace falta migración.

**`subscription.model.ts`**:

```ts
renewalIssue: {
  type: new Schema({
    code: { type: String, enum: RENEWAL_ISSUE_CODES, required: true },
    detectedAt: { type: Date, required: true },
  }, { _id: false }),
  default: null,
},
```

El índice `{ estado: 1, vigenciaHasta: 1 }` (HT-PAY-03) sirve al barrido; no se crea otro.

### 2.5 Validación (`billing.validation.ts`)

```ts
export const savePaymentMethodSchema = z.object({
  body: z.object({
    cardToken: z.string().regex(/^tok_(test|prod)_[A-Za-z0-9_-]{1,120}$/),
    recurringAuthorizationVersion: z.string().min(1).max(40),
  }).strict(),
  params: z.object({}).strict(),
  query: z.object({}).strict(),
});

export const autoRenewSchema = z.object({
  body: z.object({ enabled: z.boolean() }).strict(),
  params: z.object({}).strict(),
  query: z.object({}).strict(),
});
// GET y DELETE usan el emptySchema existente.
```

### 2.6 Endpoints (`billing.routes.ts`)

Todos con el `base` actual (`authenticateJWT, authorize(['admin']), requireTenant,
requirePrincipal`), **sin `requireCurrentSubscription`** (ADR 0026 §10):

| Método | Ruta | Cadena | Respuesta |
|---|---|---|---|
| GET | `/payment-method` | `base, validate(emptySchema)` | `200 IPaymentMethodView` |
| POST | `/payment-method` | `base, createPaymentMethodLimiter(), validate(savePaymentMethodSchema)` | `201 IPaymentMethodResponse` |
| DELETE | `/payment-method` | `base, validate(emptySchema)` | `204` |
| PATCH | `/subscription/auto-renew` | `base, validate(autoRenewSchema)` | `200 ITenantSubscriptionResponse` |

El limitador es el tercer uso de la excepción de HT-PAY-05 (entre `requirePrincipal` y `validate`,
clave = `tenantId` del token, falla abierto si Redis cae). Los controllers son delgados:
`tenantId = req.user!.tenantId!.toString()`, actor `{ userId: req.user!.sub, ip: req.ip ?? 'unknown' }`.

### 2.7 Servicio de la tarjeta (`payment-method.service.ts`)

```ts
export async function getPaymentMethodView(tenantId: string): Promise<IPaymentMethodView>;
export async function savePaymentMethod(tenantId: string, actor: AttemptActor, dto: SavePaymentMethodDTO): Promise<IPaymentMethodResponse>;
export async function removePaymentMethod(tenantId: string, actorId: string): Promise<void>;
/** Used by the switch and the renewal; always scoped. */
export async function getActivePaymentMethod(tenantId: string, session?: ClientSession): Promise<PaymentMethodLean | null>;
```

`savePaymentMethod`, en orden:

1. `dto.recurringAuthorizationVersion !== env.LEGAL_RECURRING_VERSION` →
   `AppError('La autorización de cobro recurrente cambió; acéptala de nuevo', 409)`.
2. El prefijo del token debe corresponder a `WOMPI_ENV` (`tok_test_` en sandbox, `tok_prod_` en
   producción) → si no, `AppError('Token de tarjeta inválido', 400)`. (El stub corre como sandbox.)
3. Correo del principal: `findByIdScoped(User, tenantId, actor.userId).select('email')`.
4. `tokens = await provider.obtenerTokensAceptacion()`.
5. `source = await provider.createPaymentSource(dto.cardToken, email, { acceptanceToken, personalDataAuthToken })`.
   Un `AppError` 422 del proveedor → `AppError('No pudimos validar tu tarjeta. Revisa los datos o usa otra', 422)`.
6. Mientras `source.status === 'PENDING'` y no pasen 10 s: `sleep(2 s)` y `getPaymentSource(id)`
   (`sleep` y reloj inyectables para los tests). Final:
   - `DECLINED` | `ERROR` | `VOIDED` | `null` → `422` («No pudimos validar tu tarjeta…»);
   - `PENDING` → `422` («Tu banco pide una verificación adicional que aún no admitimos. Prueba con
     otra tarjeta») — **pendiente de decisión** (`spec.md`).
7. Si `source.card` no trae `last4`, `getPaymentSource(id)` (el `POST` solo trae `public_data.type`).
   `brand = normalizeBrand(card.brand) ?? brandFromBin(card.bin)`; sin marca admitida →
   `AppError('Solo aceptamos tarjetas Visa o Mastercard', 422)`. Sin `last4` → `502` genérico.
8. Transacción (`mongoose.startSession` + `withTransaction`):
   `findOneAndUpdateScoped(PaymentMethod, tenantId, { status: 'active' }, { $set: { status: 'removed', removedAt: now, removedBy } }, { session })`
   y `createScoped(PaymentMethod, tenantId, {...}, { session })`. Un `11000` del índice de activa
   (otro `POST` ganó) → `AppError('Ya se está guardando otra tarjeta; intenta de nuevo', 409)`.
9. Log `info` `billing: payment method saved` con `{ tenantId, paymentMethodId }`. Nunca el token,
   el correo ni el id de Wompi.

`removePaymentMethod`: transacción con `findOneAndUpdateScoped(PaymentMethod, …, { status: 'active' }, $set removed…)`;
si `null` → `AppError('No tienes una tarjeta guardada', 404)`; y
`findOneAndUpdateScoped(Subscription, tenantId, {}, { $set: { renovacionAutomatica: false } }, { session })`
(sin upsert: si no hay suscripción no hay switch).

`getPaymentMethodView`: tarjeta activa (lean, mapper) + `legal.recurring` de `env`; `legal.wompi` de
`obtenerTokensAceptacion()` en un `try/catch` que registra `warn` y devuelve `null` (es una lectura de
apoyo: no debe romper la pantalla). Solo se exponen los `permalink`, nunca los tokens.

`createScoped` ya acepta `SaveOptions` con `session` (AUTH-03): no hace falta tocar el repositorio
base.

### 2.8 Switch (`auto-renew.service.ts`)

```ts
export async function setAutoRenew(tenantId: string, enabled: boolean): Promise<ITenantSubscriptionResponse>;
```

- `enabled: false` → `findOneAndUpdateScoped(Subscription, tenantId, {}, { $set: { renovacionAutomatica: false } })`
  (sin upsert) y devuelve `getTenantSubscription(tenantId)`.
- `enabled: true`:
  1. `getFiscalSnapshot(tenantId)` → `null` ⇒ `AppError('Completa tus datos de facturación para activar el cobro automático', 409)`.
  2. Transacción: `getActivePaymentMethod(tenantId, session)` → `null` ⇒
     `AppError('Guarda una tarjeta para activar el cobro automático', 409)`;
     `findOneAndUpdateScoped(Subscription, tenantId, { estado: { $ne: 'sin_plan' }, planId: { $ne: null } }, { $set: { renovacionAutomatica: true } }, { session })`
     → `null` ⇒ `AppError('Necesitas un plan para activar el cobro automático', 409)`.
  3. Devuelve `getTenantSubscription(tenantId)`.
- La carrera con `DELETE` la resuelve Mongo: ambas transacciones escriben la suscripción, así que
  una aborta con `WriteConflict` y `withTransaction` la reintenta con la lectura nueva (si el
  `DELETE` ganó, la tarjeta ya no está y el `PATCH` responde 409).

### 2.9 Precio del plan compartido (`billing-plan-price.ts`)

```ts
export type PlanPriceResult =
  | { ok: true; planVersion: number; totalCop: string; amountInCents: number; tier: number | undefined }
  | { ok: false; reason: RenewalIssueCode };
/** `Plan` is a global catalog: it takes no scope. */
export async function resolvePlanPrice(planId: string, period: PeriodoCobro): Promise<PlanPriceResult>;
```

`plan_inactive` si no existe o `activo !== true`; `price_missing` si `precios[period]` es
`null`/`undefined`. `createAttempt` la usa y conserva sus mensajes 409 actuales.

### 2.10 Reglas puras (`renewal.rules.ts`)

```ts
export const FAILED_PAYMENT_STATES = ['RECHAZADO', 'ERROR', 'EXPIRADO', 'ANULADO'] as const;

export interface RenewalCycleInput {
  subscription: { estado: string; renovacionAutomatica: boolean; vigenciaHasta: Date | null };
  /** Renewal payments of this tenant with renewalFor === vigenciaHasta. */
  payments: { renewalAttempt: 1 | 2; estado: EstadoPago; finalizadoEn: Date | null }[];
  now: Date;
  daysBefore: number;
  retryAfterHours: number;
}

export function decideRenewalAction(i: RenewalCycleInput): RenewalAction;
export function nextChargeAt(vigenciaHasta: Date, daysBefore: number): Date;
export function cardExpiresBefore(expMonth: number | null, expYear: number | null, at: Date): boolean;
```

`decideRenewalAction`:

1. No `activa`, switch apagado, sin `vigenciaHasta` o `vigenciaHasta ≤ now` → `not_eligible`.
2. `now < vigenciaHasta − daysBefore` → `not_due`.
3. Algún pago `APROBADO` → `already_paid`; algún `PENDIENTE` → `in_progress`.
4. Sin intento 1 → `charge 1`.
5. Intento 1 fallido y sin intento 2: `now ≥ finalizadoEn + retryAfterHours` → `charge 2`, si no
   `retry_scheduled`.
6. Intento 2 fallido → `exhausted`.

`cardExpiresBefore`: la tarjeta vale hasta el último instante de su mes (`Date.UTC(expYear, expMonth, 1)`
exclusivo); `true` si ese instante es ≤ `at`; `false` si falta el mes o el año.

### 2.11 Barrido y cobro (`renewal.service.ts`)

```ts
/** Cross-tenant by nature (multi-tenancy.md §5, entry 10). Projects ONLY { _id, tenantId }. */
function listRenewalCandidates(now: Date, windowEnd: Date, afterId: Types.ObjectId | null, limit: number): Promise<IRenewalCandidate[]>;
// Subscription.find({ estado: 'activa', renovacionAutomatica: true, vigenciaHasta: { $gt: now, $lte: windowEnd }, ...afterId })
//   .select({ _id: 1, tenantId: 1 }).sort({ _id: 1 }).limit(limit)   — índice { estado, vigenciaHasta }

export interface RenewalDeps {
  provider: IPaymentProvider;
  now: Date;
  daysBefore: number;
  retryAfterHours: number;
  batchSize: number;
  enqueueCharge: (data: RenewalChargeJobData, jobId: string) => Promise<void>;
}

export async function sweepRenewals(deps: RenewalDeps): Promise<IRenewalSweepSummary>;
export async function chargeRenewal(data: RenewalChargeJobData, deps: Omit<RenewalDeps, 'enqueueCharge' | 'batchSize'>): Promise<RenewalChargeOutcome>;
export async function getRenewalStatus(tenantId: string, subscription: ISubscriptionResponse, now?: Date): Promise<IRenewalStatus>;
export function renewalJobId(subscriptionId: string, renewalFor: Date, attempt: 1 | 2): string;
// `renewal-${subscriptionId}-${renewalFor.getTime()}-${attempt}` — sin ':' (BullMQ)
```

`sweepRenewals`: pagina candidatas por `_id`; por cada una relee *scoped*
(`findOneScoped(Subscription, tenantId, { _id })`) y los pagos del ciclo
(`findScoped(Payment, tenantId, { origin: 'renewal', renewalFor: sub.vigenciaHasta })`), llama a
`decideRenewalAction` y, si es `charge`, `enqueueCharge(..., renewalJobId(...))`. Un fallo por
candidata se cuenta y no corta el lote.

`chargeRenewal` (todo *scoped* con `data.tenantId`):

1. Relee suscripción y pagos del ciclo; si `vigenciaHasta` ya no es `data.renewalFor` → `stale`; si
   `decideRenewalAction` no da `charge` con el mismo `attempt` → `not_due`.
2. `getTenantStatus(tenantId) === 'suspendido'` → `suspended` (**pendiente de decisión**).
3. `getActivePaymentMethod(tenantId)` → `null` → `no_card` (log `warn`; no toca el switch).
4. `resolvePlanPrice(sub.planId, sub.periodo)` → `ok: false` →
   `findOneAndUpdateScoped(Subscription, tenantId, { _id, $or: [{ renewalIssue: null }, { 'renewalIssue.code': { $ne: reason } }] }, { $set: { renewalIssue: { code: reason, detectedAt: now } } })`
   → `issue`.
5. `getFiscalSnapshot(tenantId)` → `null` → `no_fiscal_profile` (log `warn`; el switch exige el
   perfil, así que no debería ocurrir).
6. `crearPagoPendiente(tenantId, { origin: 'renewal', renewalFor, renewalAttempt, paymentMethodId,
   planId, planVersion, periodo, precioTotalCop, fiscalData, expiraEn: now + 60 min, intentadoPor:
   card.createdBy })`. Errores: duplicado de `renewalFor` → `duplicate`; `AppError` 409 «Ya hay un
   pago pendiente» → `blocked_by_pending`.
7. `findOneAndUpdateScoped(Subscription, tenantId, { _id }, { $set: { renewalIssue: null } })`.
8. `tx = await provider.chargePaymentSource({ paymentSourceId: card.providerPaymentSourceId, reference, amountInCents, currency: 'COP', customerEmail: fiscal.billingEmail, recurrent: true })`.
   Si lanza → log `warn` `{ tenantId, paymentId, reference, attempt, reason }` → `charge_failed`
   (el pago queda `PENDIENTE`; HT-PAY-03 lo resuelve).
9. `await aplicarTransaccionProveedor(tenantId, paymentId, tx, 'consulta')` → `charged`. Un `PENDING`
   solo completa `providerTransactionId`; un final lo cierra; un `APPROVED` activa y factura por la
   función de siempre. Si esta aplicación lanza, se registra y el pago queda para el webhook o la
   conciliación.

`getRenewalStatus`: con la suscripción ya leída, los pagos de renovación del ciclo vigente
(`findScoped`, `renewalFor = vigenciaHasta`), la tarjeta activa y `resolvePlanPrice` (solo si hay
switch y plan): arma `IRenewalStatus` con las reglas de §2.10. `retryAt` = `finalizadoEn` del
intento 1 + `retryAfterHours` si el intento 2 no existe y cabe antes de `vigenciaHasta`; `null` en
otro caso.

### 2.12 Cambios en piezas existentes

- `crearPagoPendiente`: acepta la unión de §2.3; con `origin: 'renewal'` guarda `renewalFor`,
  `renewalAttempt`, `paymentMethodId` y omite `aceptaciones`. Distingue el duplicado del índice del
  ciclo (`keyPattern` con `renewalFor` → `AppError('Ese cobro de renovación ya existe', 409)`) del
  de `estado` («Ya hay un pago pendiente»), para que el job sepa cuál fue.
- `createAttempt` → `resolvePreviousPending`: si el `PENDIENTE` previo es `origin: 'renewal'` →
  `AppError('Estamos procesando el cobro automático de tu plan. Espera unos minutos', 409)`, antes de
  cualquier reutilización, consulta o expiración. Usa `resolvePlanPrice`.
- `activateSubscriptionFromPayment`: añade `renewalIssue: null` a los campos que escribe (misma
  transacción de la aprobación). `applyManualActivation` no cambia.
- `aPaymentResponse` / `toPaymentHistoryItem`: `origin` (`?? 'checkout'`); el historial gana
  `origin`.
- `getTenantSubscription`: añade `autoRenew` (= `renovacionAutomatica`, `false` sin documento) y
  `renewal` (`getRenewalStatus`).

### 2.13 Worker y colas

```ts
// config/queues.ts
// HU-BILL-04 — automatic renewal (ADR 0026). Own queue: a slow Wompi charge never takes a slot from
// webhook events or from the reconciliation.
export const SUBSCRIPTION_RENEWAL_QUEUE_NAME = 'subscription-renewal';
export const RENEWAL_SWEEP_JOB = 'sweep';
export const RENEWAL_CHARGE_JOB = 'charge';
export const RENEWAL_SWEEP_SCHEDULER_ID = 'subscription-renewal';
export const RENEWAL_CHARGE_JOB_OPTS = { attempts: 1, removeOnComplete: 1000, removeOnFail: 5000 } as const;
export const subscriptionRenewalQueue = new Queue(SUBSCRIPTION_RENEWAL_QUEUE_NAME, { connection });
```

`workers/subscription-renewal.processor.ts`: `processRenewalSweepJob(overrides?)` (lee `env` y
`getPaymentProvider()`, `now` una vez, `enqueueCharge` = `subscriptionRenewalQueue.add(RENEWAL_CHARGE_JOB, data, { ...RENEWAL_CHARGE_JOB_OPTS, jobId })`,
log `info` de resumen solo si encoló o falló algo) y `processRenewalChargeJob(data, overrides?)`
(llama a `chargeRenewal`, registra el resultado sin PII, **nunca lanza** por un fallo de negocio o
del `POST`: un reintento de BullMQ sería un segundo cobro).

`worker.ts`: `Worker(SUBSCRIPTION_RENEWAL_QUEUE_NAME, …, { concurrency: 1 })` que despacha por
`job.name` (desconocido → `warn`), añadido a `workers`; y
`subscriptionRenewalQueue.upsertJobScheduler(RENEWAL_SWEEP_SCHEDULER_ID, { every: RENEWAL_SWEEP_EVERY_MS }, { name: RENEWAL_SWEEP_JOB, opts: { removeOnComplete: 100, removeOnFail: 100 } })`.

### 2.14 Contrato de la API (filas para `docs/api-contract.md`)

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/api/billing/payment-method` | principal | `{ card: { id, brand: 'VISA'\|'MASTERCARD', last4, expMonth, expYear, createdAt } \| null, legal: { recurring: { url, version }, wompi: { termsUrl, personalDataUrl } \| null } }`. `wompi` es `null` si Wompi no responde. Nunca tokens, `bin` ni id de Wompi (HU-BILL-04, ADR 0026). |
| POST | `/api/billing/payment-method` | principal | Body **estricto** `{ cardToken, recurringAuthorizationVersion }`. `400` token con formato o entorno inválido; `409` versión no vigente u otro guardado concurrente; `422` Wompi rechaza o no valida la tarjeta, no es Visa/Mastercard o pide 3DS; `429` límite por tenant. `201` con la tarjeta. Reemplaza la activa anterior; no enciende el switch. |
| DELETE | `/api/billing/payment-method` | principal | Borrado lógico y `renovacionAutomatica: false` en una transacción → `204`; `404` sin tarjeta activa. |
| PATCH | `/api/billing/subscription/auto-renew` | principal | Body estricto `{ enabled: boolean }`. `409` al encender sin tarjeta activa, sin plan o sin perfil fiscal completo. `200` con la forma de `GET /api/billing/subscription`. |

Cambios en filas existentes: `GET /api/billing/subscription` gana `autoRenew` y `renewal`
(`IRenewalStatus`); `GET /api/billing/payments` gana `origin` por fila; `POST /api/billing/attempts`
gana el `409` ante un cobro de renovación en curso; la línea 36 (exentas) suma las cuatro rutas.

### 2.15 `docs/multi-tenancy.md` §5, entrada 10

> **Barrido de renovación (HU-BILL-04)** — `features/billing/renewal.service.ts` consulta
> `Subscription.find({ estado: 'activa', renovacionAutomatica: true, vigenciaHasta: { $gt: now, $lte: now + RENEWAL_DAYS_BEFORE } })`
> sin `tenantId`: job `sweep` de la cola `subscription-renewal` (cada hora), cross-tenant por
> naturaleza (el disparador es el paso del tiempo). **Solo proyecta `{ _id, tenantId }`**; cada
> suscripción, sus pagos de renovación, la tarjeta y el perfil fiscal se releen con `*Scoped` y el
> `tenantId` de su fila, y el cobro usa solo la `payment_method` activa de ese mismo tenant. La
> sostiene `Subscription: { estado: 1, vigenciaHasta: 1 }`. La confirmación va por
> `aplicarTransaccionProveedor` (entradas 8 y 9). Test: `renewal.isolation.test.ts`.

## 3. Notas y riesgos

- **Por qué `aceptaciones` ausente y no copiada.** Copiar las versiones de términos del último pago
  inventaría una aceptación que el usuario no dio en ese momento. La evidencia real del cobro es la
  autorización recurrente de la tarjeta, enlazada por `paymentMethodId` (ADR 0026, «Precisión sobre
  ADR 0024»).
- **Por qué `EXPIRADO` y `ANULADO` cuentan como fallo.** Un `EXPIRADO` de renovación es un `POST`
  que no dejó transacción (timeout o 422): el cobro no ocurrió y el ciclo merece su reintento. Sin
  esto, un error de red en el intento 1 agotaría el ciclo sin aviso. Sigue siendo **un** reintento.
- **Por qué `expiraEn` de 60 min.** Debe superar con holgura el timeout del `POST` (8 s) para que la
  conciliación nunca expire un pago cuya transacción sí se creó, y ser corta para que un `POST`
  fallido libere pronto el índice de un solo `PENDIENTE` (que también bloquea el pago manual).
- **Por qué `aplicarTransaccionProveedor(..., 'consulta')` con la respuesta del `POST`.** Es la
  respuesta de la API con la llave privada, igual de confiable que un `GET`; aplicarla por la función
  única evita una segunda forma de mover el pago y adelanta el cierre de los cobros síncronos. El
  webhook y la conciliación siguen llegando y son idempotentes.
- **Cobro `PENDING` atascado.** Mientras Wompi lo tenga `PENDING`, bloquea otro intento del ciclo y
  el pago manual (409). Con 3RI no se espera; si ocurre en sandbox, HT-PAY-06 lo documenta. No se
  intenta anular la transacción.
- **Correo del cobro.** Se usa `fiscalData.billingEmail` (ya en el snapshot del pago) para no guardar
  el correo en `payment_methods`. ⚠️ Confirmar en sandbox que Wompi no exige el mismo correo de la
  fuente; si lo exige, se usa el correo actual del `createdBy` de la tarjeta (lectura *scoped*).
- **Tarjeta borrada con un cobro en curso.** El `POST` ya salió; su resultado se aplica normal. El
  siguiente ciclo no se cobra porque el switch quedó apagado.
- **Fuente en Wompi tras borrar.** Queda creada en Wompi; sin endpoint documentado para anularla. No
  sirve sin la llave privada de SofiApp.
- **Firma sin `expirationTime`.** La fórmula sin expiración es la documentada para transacciones por
  API; si la prueba de contrato muestra que Wompi rechaza la firma en COF, se quita detrás del mismo
  `chargePaymentSource`, sin tocar el resto.

## 4. Verificación

- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test`.
- Tests con `MongoMemoryReplSet` (las transacciones de HU-BILL-03 y de esta spec lo necesitan), el
  stub de HT-PAY-01 inyectado y reloj por `now`.
- Prueba de contrato opcional (`WOMPI_CONTRACT_TEST=1`, sandbox): crear fuente con un token de
  prueba, leer `public_data`, cobrar con `recurrent: true` y ver el `transaction.updated`. Registrar
  el resultado en `docs/integrations/wompi.md` §12.
- Checklist de PR de `docs/multi-tenancy.md` §9.
