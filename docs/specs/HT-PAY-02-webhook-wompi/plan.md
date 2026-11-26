# HT-PAY-02 — Plan técnico (CÓMO)

## Archivos a crear / tocar

```
docs/
├── integrations/wompi.md                          # §4 webhook (encolar→200, clave, jobId), §7 dónde se aplica
└── api-contract.md                                # POST /api/webhooks/wompi: 200 / 401 / 429 / 500

apps/backend/src/
├── config/
│   └── queues.ts                                  # + PAYMENTS_QUEUE_NAME, paymentsQueue, PAYMENT_EVENT_JOB, PAYMENT_EVENT_JOB_OPTS
├── features/billing/
│   ├── billing.types.ts                           # + WompiEventJobData, ResultadoAplicacion, AplicarTransaccionResult
│   ├── payment.service.ts                         # + completarDatosProveedor() (PENDING sin transición)
│   ├── payment.aplicacion.ts                      # NUEVO — aplicarTransaccionProveedor() (dominio único)
│   ├── payment.aplicacion.test.ts                 # NUEVO
│   ├── wompi-webhook.service.ts                   # NUEVO — recibirEventoWompi(), claveIdempotenciaEvento(), jobIdEvento()
│   ├── wompi-webhook.controller.ts                # NUEVO — recibirEventoWompiController
│   ├── wompi-webhook.routes.ts                    # NUEVO — POST / con express.json({ limit: '64kb' })
│   ├── wompi-webhook.routes.test.ts               # NUEVO — 401 / 200 / 500, orden de montaje
│   └── wompi-webhook.isolation.test.ts            # NUEVO — evento de A no toca B
├── workers/
│   ├── payment-event.processor.ts                 # NUEVO — processPaymentEventJob()
│   └── payment-event.processor.test.ts            # NUEVO
├── worker.ts                                      # + Worker(PAYMENTS_QUEUE_NAME) con dispatch por job.name
└── app.ts                                         # app.use('/api/webhooks/wompi', crearLimitadorWebhookPagos(), wompiWebhookRoutes)
```

No hay modelo nuevo: `payments` y `payment_events` ya existen (HT-PAY-04). No hay `validation.ts`:
la validación del cuerpo es la verificación del checksum de `verificarEventoWompi` (Zod interno de
HT-PAY-01). Un esquema Zod adicional en el borde duplicaría esa lógica y rompería su orden (primero
la autenticidad). Se anota como excepción al patrón de 6 archivos, igual que el webhook de Meta.

## Contratos

### Cola

```ts
// config/queues.ts
export const PAYMENTS_QUEUE_NAME = 'payments';
export const PAYMENT_EVENT_JOB = 'wompi-event';
export const PAYMENT_EVENT_JOB_OPTS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
} as const;
export const paymentsQueue = new Queue(PAYMENTS_QUEUE_NAME, { connection: { url: env.REDIS_URL } });
```

### Tipos (`billing.types.ts`)

```ts
/** Lo único que viaja en el job: el evento ya autenticado (sin signature, sin body). */
export interface WompiEventJobData {
  claveIdempotencia: string;          // sha256 hex
  evento: EventoProveedor;            // de integrations/payments
}

export type ResultadoAplicacion = Extract<ResultadoEvento,
  'aplicado' | 'sin_cambio' | 'rechazado_transicion' | 'monto_no_coincide' | 'requiere_revision' | 'error'>;

export interface AplicarTransaccionResult {
  resultado: ResultadoAplicacion;
  estadoPago: EstadoPago;             // estado final del payment tras aplicar
}
```

### Servicio del webhook (`wompi-webhook.service.ts`)

```ts
export function claveIdempotenciaEvento(e: EventoProveedor): string;   // sha256(`${e.evento}|${e.transaccionId}|${e.estadoProveedor}`)
export function jobIdEvento(clave: string): string;                    // `wompi-${clave}`
export async function recibirEventoWompi(body: unknown, checksum: string | undefined): Promise<void>;
//  1. const r = getPaymentProvider().verificarEvento(body, checksum)
//  2. !r.valido → throw new AppError('Evento no válido', 401)
//  3. await paymentsQueue.add(PAYMENT_EVENT_JOB, { claveIdempotencia, evento }, { ...OPTS, jobId })
//     (si add lanza, el error sube → errorHandler → 500)
```

### Controller y rutas

```ts
// wompi-webhook.controller.ts — sin try/catch, sin lógica
export async function recibirEventoWompiController(req: Request, res: Response): Promise<void> {
  await recibirEventoWompi(req.body, req.header('x-event-checksum') ?? undefined);
  res.sendStatus(200);
}

// wompi-webhook.routes.ts
router.post('/', express.json({ limit: '64kb' }), asyncHandler(recibirEventoWompiController));
```

Un JSON malformado lo rechaza `express.json` con un 400. Para cumplir el CA 2 (401 ante un cuerpo
inválido), la ruta lleva un manejador de error local: un `SyntaxError` del parser responde `401`,
sin detalle. Así el webhook nunca le revela a un atacante en qué paso falló.

### Función de dominio (`payment.aplicacion.ts`)

```ts
export async function aplicarTransaccionProveedor(
  tenantId: string,
  paymentId: string,
  tx: TransaccionProveedor,
  origen: OrigenTransicion,               // 'webhook' | 'conciliacion' | 'consulta'
): Promise<AplicarTransaccionResult>;
```

Algoritmo:
1. `pago = obtenerPago(tenantId, paymentId)` (scoped).
2. **D4**: `tx.reference !== pago.reference || tx.amountInCents !== pago.amountInCents || tx.currency !== 'COP'`
   → `monto_no_coincide` y se termina, sin escribir.
3. `tx.estado === null` → `error`.
4. `tx.estado === 'PENDIENTE'` → `completarDatosProveedor(...)` → `sin_cambio`.
5. Si `pago.estado` es terminal:
   - igual a `tx.estado` → `sin_cambio`;
   - `APROBADO` y `tx.estado === 'ANULADO'` → `requiere_revision` + `logger.error` (solo la referencia y los ids);
   - cualquier otro → `rechazado_transicion`.
6. Si no, `transicionarPago(tenantId, paymentId, tx.estado, { origen, providerTransactionId: tx.id, metodo: tx.metodo, detalleProveedor: tx.detalle })`:
   - `'aplicada'` → `aplicado`;
   - `'sin_cambio'` → `sin_cambio`;
   - `'rechazada'` → `rechazado_transicion`.
7. **Punto de extensión HU-BILL-03**: cuando el resultado es `aplicado` y `tx.estado === 'APROBADO'`,
   aquí se llamará a la activación de la suscripción. En esta spec queda un comentario `// HU-BILL-03`
   y un test que fija que **no** se escribe en `subscriptions`.

`payment.service.ts` gana:

```ts
/** PENDING: fija providerTransactionId/metodo si faltaban, sin cambiar el estado. Condicional. */
export async function completarDatosProveedor(
  tenantId: string, paymentId: string, datos: { providerTransactionId: string; metodo: string | null },
): Promise<boolean>;
// findOneAndUpdateScoped({ _id, estado: 'PENDIENTE', providerTransactionId: null }, { $set })
```

### Processor (`workers/payment-event.processor.ts`)

```ts
export async function processPaymentEventJob(data: WompiEventJobData): Promise<ResultadoEvento>;
```

1. `{ nuevo, eventoId, procesado } = registrarEvento({ claveIdempotencia, evento: e.evento, reference: e.reference, transaccionId, estadoProveedor, entorno, timestamp })`.
   Si el evento no es nuevo y ya fue procesado, devuelve el resultado guardado y termina.
2. `e.evento !== 'transaction.updated'` → `marcarEventoProcesado(eventoId, { resultado: 'error' })`.
3. `ids = resolverTenantPorReferencia(e.reference)`. Si es `null` → `referencia_desconocida`.
4. `tx = getPaymentProvider().consultarTransaccion(e.transaccionId)`. **Si lanza, el processor
   relanza** para que BullMQ reintente.
5. Si el evento discrepa de `tx` (`estado`, `amountInCents`, `reference`) → `requiere_revision`.
6. `{ resultado } = aplicarTransaccionProveedor(ids.tenantId, ids.paymentId, tx, 'webhook')`.
7. `marcarEventoProcesado(eventoId, { tenantId, paymentId, resultado })`.

Si `registrarEvento` no devuelve hoy si el evento ya estaba procesado, se amplía su resultado
(`{ nuevo: false, procesado: boolean, resultado? }`). Es un cambio retrocompatible en HT-PAY-04.

### Worker (`worker.ts`)

```ts
new Worker(PAYMENTS_QUEUE_NAME, async (job) => {
  if (job.name === PAYMENT_EVENT_JOB) return processPaymentEventJob(job.data as WompiEventJobData);
  logger.warn('payments: job desconocido', { name: job.name });
}, { connection, concurrency: 5 });
```

Se agrega a `workers[]` para heredar el logger de `failed`. La cola `payments` queda lista para que
HT-PAY-03 le agregue su `upsertJobScheduler`.

## Notas

- **No es un endpoint scoped**: el tenant nace de la `reference` (excepción 3 de la regla 2, ADR 0022).
  El único acceso sin scope es `resolverTenantPorReferencia`, que ya existe. Todo lo demás usa
  `*Scoped` con el `tenantId` resuelto.
- **Orden de defensa**: limitador por IP → checksum → encolado → (worker) idempotencia → tenant →
  re-consulta → D4 → transición condicional.
- **Logs**: solo `reference`, `transaccionId`, `tenantId`, `paymentId` y `resultado`. La redacción de
  HT-PAY-05 cubre el resto, pero no se le pasan objetos crudos al logger.
- **Concurrencia**: dos workers con el mismo evento → el índice único de `claveIdempotencia` deja
  pasar a uno. Dos eventos distintos de la misma transacción (`PENDING` y `APPROVED`) → la escritura
  condicional sobre `estado: 'PENDIENTE'` decide (ADR 0020 §6).
- **Stub en desarrollo**: con `PAYMENTS_PROVIDER=stub`, `sembrarTransaccion` + `construirEventoFirmado`
  permiten probar el flujo con `curl` sin Wompi. Se documenta en `wompi.md` §10.

## Verificación

- `pnpm --filter @sofiapp/api typecheck`
- `pnpm --filter @sofiapp/api test` (los suites nuevos y la suite completa)
- A mano con el stub: `curl -X POST localhost:<port>/api/webhooks/wompi -H 'Content-Type: application/json' -H 'X-Event-Checksum: <c>' -d @evento.json`
  → `200`, y el job se ve procesado en el log del worker.
