# HT-PAY-03 — Plan técnico

> CÓMO se implementa `spec.md`. Respeta el `CLAUDE.md` raíz (reglas 1–8), `apps/backend/CLAUDE.md`
> (servicios scoped, `config/` con Zod, logs sin PII), `docs/multi-tenancy.md` y ADR 0020/0021/0022.
> Parte de `feat/HU-BILL-03`: usa sus nombres (`aplicarTransaccionProveedor` con la rama `APROBADO`
> en transacción, `activateSubscriptionFromPayment`, `transicionarPago(..., options?)`) y **no** los
> toca. Código nuevo en inglés; campos legados en el borde. Sin frontend, sin endpoints, sin
> dependencias nuevas.

## 1. Archivos a crear / tocar

```
apps/backend/src/
├── config/
│   ├── reconcile-env.ts                         # NUEVO: forma Zod de las 2 variables (testeable sin cargar env.ts)
│   ├── reconcile-env.test.ts                    # NUEVO: defaults 5/15; 0, negativos y no enteros fallan
│   ├── env.ts                                   # TOCAR: ...reconcileEnvShape en EnvSchema
│   └── queues.ts                                # TOCAR: PAYMENTS_RECONCILE_* + paymentsReconcileQueue;
│                                                #        corregir el comentario de la cola `payments`
├── features/billing/
│   ├── billing.types.ts                         # TOCAR: IReconcileCandidate, PendingReconcileOutcome,
│   │                                            #        IPendingReconcileSummary, ILapsedSummary,
│   │                                            #        IReconcileSummary, ReconcileDeps
│   ├── subscription.model.ts                    # TOCAR: índice { estado: 1, vigenciaHasta: 1 } (cross-tenant, comentado)
│   ├── reconciliation.service.ts                # NUEVO: lecturas globales (solo ids) + reconcilePendingPayment(s)
│   │                                            #        + markLapsedSubscriptions
│   ├── reconciliation.service.test.ts           # NUEVO: casos de pendientes, expiración, vencida, fallos, lotes, carreras
│   └── reconciliation.isolation.test.ts         # NUEVO: A/B, proyección de ids, escrituras scoped
├── workers/
│   ├── payments-reconcile.processor.ts          # NUEVO: processPaymentsReconcileJob (orquesta pasos 1 y 2, resumen)
│   └── payments-reconcile.processor.test.ts     # NUEVO: orden de pasos, defaults de env, el job no lanza por fallos de un pago
└── worker.ts                                    # TOCAR: Worker de `payments-reconcile` (concurrency 1) + upsertJobScheduler

docs/
├── multi-tenancy.md                             # TOCAR: §5 entrada 9 (barrido de conciliación)
├── data-model.md                                # TOCAR: subscriptions (índice nuevo; quitar la nota de "las escrituras llegan…")
├── integrations/wompi.md                        # TOCAR: §5 fila EXPIRADO; §7 fila "Conciliación y expiración"
├── 00-deploy.md                                 # TOCAR: fila de variables PAYMENTS_RECONCILE_*
└── architecture.md                              # TOCAR: cola `payments-reconcile` (y `payments` si falta) en el diagrama del worker
```

Ningún endpoint, ningún modelo ni colección nuevos, ningún cambio en `payment.aplicacion.ts`,
`payment.service.ts` ni `subscription.service.ts` (son de HT-PAY-02 y HU-BILL-03).

## 2. Contratos

### 2.1 Configuración (`config/reconcile-env.ts` + `env.ts`)

```ts
import { z } from 'zod';

// HT-PAY-03 (D6): sweep cadence and the age from which a PENDIENTE payment is checked on Wompi.
// Checkout expiry is NOT here: each payment stores its own `expiraEn` (BILLING_CHECKOUT_TTL_MIN).
export const reconcileEnvShape = {
  PAYMENTS_RECONCILE_EVERY_MINUTES: z.coerce.number().int().min(1).max(60).default(5),
  PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
} as const;
```

`EnvSchema = z.object({ ...existing, ...reconcileEnvShape })`. Se extrae a un módulo propio (como
`payments-env.ts`) porque `env.ts` parsea `process.env` al importarse y aborta el proceso: así el
test valida la forma con `z.object(reconcileEnvShape).safeParse(...)` sin efectos. Los topes (60 y
1440) son de cordura, no de negocio.

### 2.2 Cola y scheduler (`config/queues.ts`, `worker.ts`)

```ts
// HT-PAY-03 — periodic reconciliation (D6). Own queue with concurrency 1: two sweeps never overlap
// and a slow Wompi call never takes a slot from webhook events (`payments`).
export const PAYMENTS_RECONCILE_QUEUE_NAME = 'payments-reconcile';
export const PAYMENTS_RECONCILE_JOB = 'reconcile';
export const PAYMENTS_RECONCILE_SCHEDULER_ID = 'payments-reconcile';
export const paymentsReconcileQueue = new Queue(PAYMENTS_RECONCILE_QUEUE_NAME, { connection });
```

El comentario de la cola `payments` («HT-PAY-03 le agregará la conciliación») se corrige: D6 fija una
cola propia.

`worker.ts`:

```ts
const paymentsReconcileWorker = new Worker(
  PAYMENTS_RECONCILE_QUEUE_NAME,
  async (job) => {
    if (job.name === PAYMENTS_RECONCILE_JOB) {
      await processPaymentsReconcileJob();
      return;
    }
    logger.warn('payments-reconcile: unknown job', { name: job.name });
  },
  { connection: redisConnection, concurrency: 1 },
);
// …added to `workers` (shared `failed` logging)…

// inside mongoose.connect().then(...), same idempotent pattern as the other sweeps:
await paymentsReconcileQueue.upsertJobScheduler(
  PAYMENTS_RECONCILE_SCHEDULER_ID,
  { every: env.PAYMENTS_RECONCILE_EVERY_MINUTES * 60_000 },
  { name: PAYMENTS_RECONCILE_JOB, opts: { removeOnComplete: 100, removeOnFail: 100 } },
);
```

### 2.3 Tipos (`billing.types.ts`)

```ts
/** The ONLY shape the cross-tenant reads return (multi-tenancy.md §5). */
export interface IReconcileCandidate {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
}

export type PendingReconcileOutcome =
  | 'applied'        // a provider transaction moved the payment (APROBADO/RECHAZADO/ERROR/ANULADO)
  | 'expired'        // no transaction on Wompi and expiraEn passed → EXPIRADO
  | 'still_pending'  // Wompi PENDING (PSE) or not expired yet
  | 'unchanged'      // provider result that does not move it (amount mismatch, review, lost race)
  | 'skipped';       // no longer PENDIENTE when re-read (webhook/polling won)

export interface IPendingReconcileSummary {
  checked: number;
  applied: number;
  expired: number;
  stillPending: number;
  unchanged: number;
  skipped: number;
  failed: number;
}

export interface ILapsedSummary {
  checked: number;
  lapsed: number;
  failed: number;
}

export interface IReconcileSummary {
  pending: IPendingReconcileSummary;
  subscriptions: ILapsedSummary;
}

export interface ReconcileDeps {
  provider: IPaymentProvider;
  /** Sweep start: read ONCE, before any Wompi call (see §3 "Reloj"). */
  now: Date;
  pendingAfterMinutes: number;
  batchSize: number;
}
```

### 2.4 Dominio (`features/billing/reconciliation.service.ts`)

```ts
export const RECONCILE_BATCH_SIZE = 100;

/** Step 1. Pages PENDIENTE candidates by _id and reconciles each one; one failure never stops the batch. */
export async function reconcilePendingPayments(deps: ReconcileDeps): Promise<IPendingReconcileSummary>;

/** One payment, fully scoped with its own tenantId. Throws on provider/apply errors (caller counts `failed`). */
export async function reconcilePendingPayment(
  tenantId: string,
  paymentId: string,
  deps: Pick<ReconcileDeps, 'provider' | 'now'>,
): Promise<PendingReconcileOutcome>;

/** Step 2 (D7). Conditional `activa → vencida`; never touches the tenant. */
export async function markLapsedSubscriptions(
  deps: Pick<ReconcileDeps, 'now' | 'batchSize'>,
): Promise<ILapsedSummary>;
```

**Lecturas globales (internas, las únicas sin `*Scoped` del feature):**

```ts
// Cross-tenant by nature (multi-tenancy.md §5, entry 9): projects ONLY { _id, tenantId }.
// Served by the { estado: 1, expiraEn: 1 } index (HT-PAY-04); at most one PENDIENTE per tenant.
function listPendingCandidates(now: Date, createdBefore: Date, afterId: Types.ObjectId | null, limit: number) {
  return Payment.find({
    estado: 'PENDIENTE',
    $or: [{ createdAt: { $lte: createdBefore } }, { expiraEn: { $lte: now } }],
    ...(afterId ? { _id: { $gt: afterId } } : {}),
  })
    .select({ _id: 1, tenantId: 1 })
    .sort({ _id: 1 })
    .limit(limit)
    .lean<IReconcileCandidate[]>()
    .exec();
}

// Same pattern; served by the new { estado: 1, vigenciaHasta: 1 } index.
function listLapsedSubscriptions(now: Date, afterId: Types.ObjectId | null, limit: number) {
  return Subscription.find({
    estado: 'activa',
    vigenciaHasta: { $lt: now },
    ...(afterId ? { _id: { $gt: afterId } } : {}),
  })
    .select({ _id: 1, tenantId: 1 })
    .sort({ _id: 1 })
    .limit(limit)
    .lean<IReconcileCandidate[]>()
    .exec();
}
```

- `createdBefore = now − pendingAfterMinutes`. El `$or` con `expiraEn` cubre la configuración en la
  que el TTL del checkout es menor que X (un pendiente ya vencido se cierra aunque sea «joven»).
- **Paginación por `_id`** (`_id > último`, `sort _id`, `limit`), hasta una página incompleta. No se
  usa «repetir hasta vaciar»: los pendientes que siguen `PENDIENTE` (PSE, fallo de Wompi) volverían
  a salir en bucle. Tampoco un cursor abierto: con llamadas lentas a Wompi podría expirar.

**`reconcilePendingPayment(tenantId, paymentId, { provider, now })`:**

1. `obtenerPago(tenantId, paymentId)` (scoped, ya existente). Si `estado !== 'PENDIENTE'` →
   `'skipped'` (lo cerró el webhook, el polling o HU-BILL-02 entre la lista y aquí).
2. `const tx = await provider.buscarPorReferencia(payment.reference)`. Si lanza, el error sube.
3. **Con `tx`:** `const r = await aplicarTransaccionProveedor(tenantId, paymentId, tx, 'conciliacion')`.
   - `r.resultado === 'aplicado'` → `'applied'` (con `APROBADO`, la activación y el enganche de
     HU-BILL-07 ya ocurrieron dentro de la transacción de HU-BILL-03).
   - `r.resultado === 'sin_cambio' && r.estadoPago === 'PENDIENTE'` → `'still_pending'` (PENDING de
     Wompi: `aplicarTransaccionProveedor` ya completó `providerTransactionId`/`metodo`).
   - resto (`sin_cambio` sobre terminal, `rechazado_transicion`, `monto_no_coincide`,
     `requiere_revision`, `error`) → `'unchanged'` (`aplicarTransaccionProveedor` ya registra los
     que lo merecen).
4. **Sin `tx` y `new Date(payment.expiraEn) <= now`:** `transicionarPago(tenantId, paymentId,
   'EXPIRADO', { origen: 'conciliacion' })` (sin `session`, firma de HU-BILL-03). `'aplicada'` →
   `'expired'`; si no casa (otro proceso lo cerró) → `'skipped'`.
5. **Sin `tx` y sin vencer:** `'still_pending'`.

**`reconcilePendingPayments(deps)`:** por cada candidato de cada página, `try { outcome = await
reconcilePendingPayment(String(c.tenantId), String(c._id), deps) } catch (err) { failed++;
logger.warn('payments-reconcile: payment could not be reconciled', { tenantId, paymentId, reference?,
reason: err instanceof Error ? err.message : 'unknown' }) }`. La `reference` solo se loguea si ya se
leyó (no es PII: es opaca y ya se loguea en HT-PAY-02). Procesa secuencialmente (sin `Promise.all`):
es poco volumen y no conviene ráfagas contra Wompi.

**`markLapsedSubscriptions({ now, batchSize })`:** por cada candidato:

```ts
const updated = await findOneAndUpdateScoped(
  Subscription,
  candidate.tenantId,
  { _id: candidate._id, estado: 'activa', vigenciaHasta: { $lt: now } }, // D7: conditional
  { $set: { estado: 'vencida' } },
  { new: true },
).lean().exec();
if (updated) lapsed++;
```

Con `try/catch` por elemento, como el paso 1. Solo cambia `estado` (y `updatedAt`); no toca
`Tenant` (D6 del documento base).

### 2.5 Processor (`workers/payments-reconcile.processor.ts`)

```ts
export async function processPaymentsReconcileJob(
  overrides: Partial<ReconcileDeps> = {},
): Promise<IReconcileSummary> {
  const deps: ReconcileDeps = {
    provider: overrides.provider ?? getPaymentProvider(),
    now: overrides.now ?? new Date(),
    pendingAfterMinutes: overrides.pendingAfterMinutes ?? env.PAYMENTS_RECONCILE_PENDING_AFTER_MINUTES,
    batchSize: overrides.batchSize ?? RECONCILE_BATCH_SIZE,
  };
  const pending = await reconcilePendingPayments(deps);      // step 1 first: an approval extends validity
  const subscriptions = await markLapsedSubscriptions(deps); // step 2 with the same `now`
  logger.info('payments-reconcile: sweep finished', { ...counts });  // only when something happened
  return { pending, subscriptions };
}
```

- Primero los pendientes y luego `vencida`: un pago aprobado sin evento que se reconcilia en esta
  pasada deja la suscripción vigente antes de evaluarla. (Si fuera al revés el resultado de vigencia
  sería el mismo —`computeValidity` trata `activa` con vigencia pasada como «desde ahora»—, pero se
  evita un `vencida` transitorio).
- Un error de Mongo en una lectura global sí hace fallar el job (lo registra el `failed` común del
  worker) y el siguiente tick lo reintenta; los errores por elemento no.

### 2.6 Índice (`subscription.model.ts`)

```ts
// HT-PAY-03 sweep (active subscriptions whose validity passed): cross-tenant by nature, so it does
// NOT start with `tenantId`. The sweep only projects { _id, tenantId } (multi-tenancy.md §5).
SubscriptionSchema.index({ estado: 1, vigenciaHasta: 1 });
```

### 2.7 Entrada en `docs/multi-tenancy.md` §5 (borrador para la task de docs)

> 9. **Barrido de conciliación de pagos (HT-PAY-03)** — `features/billing/reconciliation.service.ts`
> consulta `Payment.find({ estado: 'PENDIENTE', $or: [{ createdAt ≤ corte }, { expiraEn ≤ now }] })`
> y `Subscription.find({ estado: 'activa', vigenciaHasta: { $lt: now } })` sin `tenantId`: job
> `reconcile` de la cola `payments-reconcile` (cada `PAYMENTS_RECONCILE_EVERY_MINUTES`), cross-tenant
> por naturaleza. Las dos lecturas **solo proyectan `{ _id, tenantId }`**; cada pago se relee con
> `findByIdScoped` y se mueve por `aplicarTransaccionProveedor` / `transicionarPago` con el `tenantId`
> de su fila, y cada suscripción se marca `vencida` con `findOneAndUpdateScoped`. Las sostienen
> `Payment: { estado: 1, expiraEn: 1 }` (HT-PAY-04) y `Subscription: { estado: 1, vigenciaHasta: 1 }`,
> documentados junto al índice. La consulta a Wompi va por referencia, que no contiene el tenant
> (ADR 0022). Test: `reconciliation.isolation.test.ts`.

## 3. Notas

- **Por qué el barrido cross-tenant es legítimo y no es una excepción de nuevo tipo.** El
  disparador («pasó el tiempo») es global: no hay token ni petición de la que nazca un `tenantId`.
  Es el mismo patrón ya aceptado para los barridos de HU-FLOW-02, HU-MARK-01, HU-IA-08 y HU-PDF-02
  (ADR 0020): lectura global que solo devuelve identificadores y escrituras scoped con el `tenantId`
  de cada fila. HT-PAY-04 y ADR 0022 ya preveían que este barrido documentara **su propia entrada**
  en §5 y dejaron su índice de `payments`. No hace falta ADR nuevo ni cambiar la regla 2.
- **Solo `buscarPorReferencia`.** Es la única consulta que responde «no existe ninguna transacción»,
  que es justo lo que decide `EXPIRADO`; además devuelve la más reciente de la referencia (un
  reintento del widget). `consultarTransaccion(id)` no aporta aquí: el webhook ya la usa con el id del
  evento, y el `providerTransactionId` guardado puede ser de un intento anterior. Es el mismo criterio
  que el polling de HU-BILL-02 y `resolvePreviousPending`.
- **Reloj.** `now` se lee una vez al empezar el barrido, **antes** de cualquier llamada a Wompi, y es
  con ese valor con el que se decide «vencido». Como la firma del checkout lleva `expirationTime =
  expiraEn` (HT-PAY-01), Wompi no acepta transacciones nuevas después de `expiraEn`; si `expiraEn <=
  now` y la consulta (posterior a `now`) no devuelve nada, no puede aparecer después una transacción
  creada a tiempo. **Riesgo residual:** que el listado por referencia de Wompi tarde en reflejar una
  transacción recién creada. En ese caso un `APPROVED` posterior sobre un pago ya `EXPIRADO` cae en
  la rama de terminales de `aplicarTransaccionProveedor` (`rechazado_transicion`, sin activar),
  queda registrado como resultado del evento en `payment_events` y requiere revisión manual. No se
  cambia ese mapeo aquí (HT-PAY-02, ADR 0021: terminales inmutables).
- **Concurrencia.** Barrido vs webhook/polling sobre `APROBADO`: los dos entran por
  `aplicarTransaccionProveedor`; la transacción de HU-BILL-03 (transición condicional sobre
  `PENDIENTE` + activación) y su CAS con `ultimoPagoId` garantizan una sola activación. `EXPIRADO`
  vs cualquier otro cierre: `transicionarPago` filtra por `estado: 'PENDIENTE'`, gana uno. `vencida`
  vs activación: el filtro `{ estado: 'activa', vigenciaHasta: { $lt: now } }` no casa si la
  activación ya extendió la vigencia; si el barrido escribe primero, el CAS de la activación no casa,
  relee (`vencida`) y calcula desde ahora. Un conflicto con la transacción en curso de la activación
  aparece como `WriteConflict` y `withTransaction` reintenta el callback entero.
- **Cola propia y `concurrency: 1`.** D6 nombra la cola `payments-reconcile`. Con una cola separada,
  dos barridos no se solapan aunque uno tarde más que el intervalo, y las llamadas a Wompi del
  barrido no ocupan los 5 slots de los eventos del webhook. Aun si se solaparan, las escrituras
  condicionales hacen el resultado correcto.
- **Pendiente con monto que no coincide.** `aplicarTransaccionProveedor` devuelve
  `monto_no_coincide`, registra `error` y no lo mueve; como hay transacción, el barrido no lo expira y
  lo volverá a ver cada pasada (y lo volverá a registrar). Es deliberado: es una señal de revisión
  manual, no algo que el barrido deba cerrar solo.
- **HU-BILL-02.** Su `resolvePreviousPending` sigue expirando el pendiente previo al crear un intento
  nuevo (origen `consulta`); el barrido cubre el resto. Ambos son condicionales: no chocan.
- **Desarrollo con `stub`.** El stub no tiene transacciones salvo las sembradas: en local, un
  pendiente sin pagar se expira a los 30 min (o al vencer su `expiraEn`), que es el comportamiento
  esperado.
- **HU-BILL-07.** La factura `pending_issue` se crea en el enganche que HU-BILL-03 deja dentro de su
  transacción, solo con `outcome === 'activated'`. La conciliación no añade nada: hereda el enganche
  al pasar por `aplicarTransaccionProveedor`.
- **Logs.** Solo ids (`tenantId`, `paymentId`), `reference` y conteos. Nunca `fiscalData`, datos del
  pagador ni el cuerpo de la respuesta de Wompi.

## 4. Verificación

```
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
```

Más el checklist de PR de `docs/multi-tenancy.md` §9. Los tests controlan el reloj inyectando `now`
(no editando `createdAt`) y el proveedor inyectando el stub de HT-PAY-01 (`sembrarTransaccion`) o un
envoltorio que falla para una referencia.

| CA | Dónde se cubre |
|---|---|
| 1 | 2.1 · `reconcile-env.test.ts` |
| 2 | 2.2 · revisión de `worker.ts` (mismo patrón que los demás schedulers) + typecheck |
| 3, 4, 5, 6, 7 | 2.4 · `reconciliation.service.test.ts` |
| 8 | 2.4, §3 Concurrencia · `reconciliation.service.test.ts` (barrido + `processPaymentEventJob` en `Promise.all`) |
| 9, 10 | 2.4, 2.5 · `reconciliation.service.test.ts`, `payments-reconcile.processor.test.ts` |
| 11, 12 | 2.4, 2.6 · `reconciliation.service.test.ts` |
| 13 | 2.4, 2.5 · revisión de los `logger.*` (solo ids y conteos) |
| 14 | 2.4, 2.7 · `reconciliation.isolation.test.ts` + `docs/multi-tenancy.md` §5 |
| 15 | §4 |
