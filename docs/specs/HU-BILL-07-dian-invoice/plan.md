# HU-BILL-07 — Plan técnico

> CÓMO se implementa `spec.md`. Respeta el `CLAUDE.md` raíz (reglas 1–8), `apps/backend/CLAUDE.md`
> (6 archivos, cadena de middlewares, excepción de multer), `apps/frontend/CLAUDE.md` (regla 7,
> shadcn/ui, tokens, `apiClient` único, `apiUrl`) y `docs/multi-tenancy.md`. Código nuevo en inglés;
> campos legados en el borde. Parte de `feat/HT-PAY-03` (que parte de `feat/HU-BILL-03`): los nombres
> `activateSubscriptionFromPayment`, `IActivationResult.outcome`, `transicionarPago(…, { session })`
> y el marcador `// HU-BILL-07` son los de esas specs.

## 1. Archivos a crear / tocar

```
apps/backend/src/
├── config/env.ts                                   # TOCAR: INVOICE_PROVIDER, INVOICE_ISSUER_*, INVOICE_VAT_RATE_PCT
├── integrations/invoicing/                         # NUEVO (puerto a un tercero, como payments/ y trm/)
│   ├── invoice-provider.interface.ts               # IInvoiceProvider, InvoiceProviderKind, InvoiceIssueRequestOutcome
│   ├── manual-invoice.provider.ts                  # manualInvoiceProvider (sin llamadas externas)
│   ├── invoice-provider.factory.ts                 # getInvoiceProvider() + setInvoiceProviderForTests()
│   └── manual-invoice.provider.test.ts
├── integrations/storage/index.ts                   # TOCAR: mime xml → 'xml'; buildInvoiceFileKey(tenantId, invoiceId, kind)
├── middlewares/upload.middleware.ts                # TOCAR: createMultiFileUpload (fields) + uploadInvoiceFiles
├── middlewares/upload.middleware.test.ts           # NUEVO o TOCAR: 413 / 400 de la factoría multi-archivo
├── features/invoicing/                             # NUEVO feature
│   ├── invoice.types.ts                            # IInvoice, DTOs, respuestas, InvoiceStatus, InvoiceFileKind
│   ├── invoice.model.ts                            # Invoice (collection 'invoices') + índices
│   ├── invoice.amounts.ts                          # computeInvoiceAmounts + buildInvoiceConcept (puras)
│   ├── invoice.amounts.test.ts
│   ├── invoice.files.ts                            # assertInvoiceFile (magia + mime + tamaño) (pura)
│   ├── invoice.files.test.ts
│   ├── invoice.mappers.ts                          # toInvoiceSummary, toInvoiceDetail, toAdminInvoiceListItem
│   ├── invoice.validation.ts                       # Zod: list, detail, issue, file download
│   ├── invoice.service.ts                          # createPendingInvoice, requestInvoiceIssue,
│   │                                               # getInvoiceSummariesByPayment, getInvoiceFileAccess
│   ├── invoice-admin.service.ts                    # listPendingInvoices (ÚNICA lectura no scoped), getInvoiceDetail,
│   │                                               # issueInvoiceManually
│   ├── invoice.controller.ts                       # downloadInvoiceFileController (tenant)
│   ├── invoice-admin.controller.ts                 # list / detail / issue (superadmin)
│   ├── invoice.routes.ts                           # GET /invoices/:invoiceId/files/:kind (montado en /api/billing)
│   ├── invoice-admin.routes.ts                     # montado en /api/admin/invoices
│   ├── invoice.service.test.ts
│   ├── invoice-admin.routes.test.ts
│   ├── invoice.routes.test.ts
│   └── invoice.isolation.test.ts
├── features/billing/
│   ├── payment.aplicacion.ts                       # TOCAR: marcador → createPendingInvoice; post-commit requestInvoiceIssue
│   ├── payment.aplicacion.test.ts                  # TOCAR: factura creada / no creada / atomicidad / concurrencia
│   ├── billing.types.ts                            # TOCAR: IPaymentHistoryItem += invoice
│   ├── billing.mappers.ts                          # TOCAR: toPaymentHistoryItem(…, invoice)
│   ├── billing-attempt.service.ts                  # TOCAR: listPayments une las facturas por paymentId (scoped)
│   └── billing.routes.test.ts                      # TOCAR: invoice en /payments
└── app.ts                                          # TOCAR: montar invoice routes en /api/billing y /api/admin/invoices

apps/frontend/src/
├── api/admin-invoices.ts                           # NUEVO: fetchPendingInvoices, fetchInvoiceDetail, issueInvoice
├── features/admin-invoices/                        # NUEVO
│   ├── types/index.ts
│   ├── hooks/useAdminInvoices.ts                   # TanStack Query: lista, detalle, mutación
│   ├── lib/invoice-form.ts                         # validación cliente (número, CUFE, tipo/tamaño)
│   ├── lib/age.ts                                  # formatAge(ageHours) → «hace 3 días»
│   ├── components/PendingInvoicesTable.tsx
│   ├── components/InvoiceDetailSheet.tsx
│   ├── components/CopyField.tsx
│   ├── components/IssueInvoiceForm.tsx
│   ├── pages/AdminInvoicesPage.tsx
│   └── pages/AdminInvoicesPage.test.tsx
├── routes/AdminRoutes.tsx                          # TOCAR: <Route path="invoices" …/>
├── components/layout/nav-config.ts                 # TOCAR: «Facturas DIAN» (superadmin)
└── features/billing/
    ├── types/index.ts                              # TOCAR: IPaymentHistoryItem.invoice
    ├── lib/invoice-download.ts                     # NUEVO: invoiceFileUrl(id, kind) con apiUrl
    ├── components/PaymentHistoryTable.tsx          # TOCAR: columna «Factura»
    └── billing.test.tsx                            # TOCAR: columna Factura

docs/
├── data-model.md                                   # TOCAR: colección invoices
├── domain.md                                       # TOCAR: glosario Factura (pending_issue → issued)
├── multi-tenancy.md                                # TOCAR: §5.3 listado de facturas del superadmin
├── api-contract.md                                 # TOCAR: endpoints nuevos e invoice en /billing/payments
├── 00-deploy.md                                    # TOCAR: variables INVOICE_*
├── 01-pasarela.md                                  # TOCAR: §4 HU-BILL-07 con los nombres reales
apps/backend/CLAUDE.md                              # TOCAR: uploadInvoiceFiles en la lista de la excepción de multer
```

Ninguna dependencia nueva (multer, `@aws-sdk/*`, `decimal.js` ya están). Ninguna cola nueva.

## 2. Contratos

### 2.1 Configuración (`config/env.ts`)

```ts
INVOICE_PROVIDER: z.enum(['manual']).default('manual'),
INVOICE_ISSUER_LEGAL_NAME: z.string().trim().min(1).max(200).default('SofiApp'),
INVOICE_ISSUER_NIT: z.string().regex(/^\d{5,15}$/).optional(),
INVOICE_ISSUER_CHECK_DIGIT: z.string().regex(/^\d$/).optional(),
INVOICE_ISSUER_ADDRESS: z.string().trim().max(200).optional(),
INVOICE_ISSUER_CITY: z.string().trim().max(100).optional(),
INVOICE_ISSUER_EMAIL: z.string().email().optional(),
// VAT is always INCLUDED in the charged price (D3 of the base doc): the rate only splits it.
INVOICE_VAT_RATE_PCT: z
  .string()
  .regex(/^\d{1,3}(\.\d{1,2})?$/)
  .refine((v) => Number(v) <= 100)   // comparison only; arithmetic stays in decimal.js
  .default('19'),
```

- Los datos del emisor son **opcionales**: en el portal gratuito de la DIAN el emisor es la cuenta con
  la que se inicia sesión (el RUT de SofiApp), así que aquí son informativos y se congelan en la
  factura. El detalle marca `issuerIncomplete: true` si falta el NIT, para que el superadmin lo vea.
- TTL de la URL firmada y tope de archivo son **constantes** del feature, no env (decisión de Johan,
  sin margen de configuración): `INVOICE_SIGNED_URL_TTL_S = 300`, `INVOICE_MAX_FILE_BYTES = 5 * 1024 * 1024`.

### 2.2 Proveedor (`integrations/invoicing/`)

```ts
export type InvoiceProviderKind = 'manual';
/** Growth phase will add 'queued' (an API provider enqueues `invoice-issue`). */
export type InvoiceIssueRequestOutcome = 'manual_required';

export interface IInvoiceIssueRef {
  tenantId: string;
  invoiceId: string;
}

export interface IInvoiceProvider {
  readonly kind: InvoiceProviderKind;
  /** True when a human issues the invoice in the DIAN portal and registers number, CUFE, PDF and XML. */
  readonly acceptsManualIssue: boolean;
  /**
   * Called once, AFTER the activation transaction commits. Must never run inside a Mongo transaction.
   * manual: no external call, returns 'manual_required' (the invoice waits in the superadmin queue).
   * API provider (out of scope): enqueue `invoice-issue` and return 'queued'.
   */
  requestIssue(ref: IInvoiceIssueRef): Promise<InvoiceIssueRequestOutcome>;
}

export function getInvoiceProvider(): IInvoiceProvider;            // by env.INVOICE_PROVIDER
export function setInvoiceProviderForTests(p: IInvoiceProvider | null): void;
```

`issueInvoiceManually` exige `getInvoiceProvider().acceptsManualIssue` (si no, 409 `La emisión
manual no está habilitada.`): es lo que impedirá registrar a mano cuando haya un proveedor con API.

### 2.3 Tipos (`invoice.types.ts`)

```ts
export const INVOICE_STATUSES = ['pending_issue', 'issued'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_FILE_KINDS = ['pdf', 'xml'] as const;
export type InvoiceFileKind = (typeof INVOICE_FILE_KINDS)[number];

export type IInvoiceBuyer = IFiscalData;               // from billing.types (payment.fiscalData shape)

export interface IInvoiceIssuer {
  legalName: string;
  nit: string | null;
  checkDigit: string | null;
  address: string | null;
  city: string | null;
  email: string | null;
}

export interface IInvoice {
  tenantId: Types.ObjectId;
  paymentId: Types.ObjectId;
  status: InvoiceStatus;
  provider: InvoiceProviderKind;
  buyer: IInvoiceBuyer | null;          // null only for payments created before HU-BILL-02
  issuer: IInvoiceIssuer;
  concept: string;                      // Spanish: read by the buyer
  planId: Types.ObjectId;
  planVersion: number;
  period: PeriodoCobro;                 // legacy values ('mensual', …) copied from payment.periodo
  paymentReference: string;
  paidAt: Date;
  currency: 'COP';
  vatRatePct: string;
  baseAmount: Types.Decimal128;
  vatAmount: Types.Decimal128;
  totalAmount: Types.Decimal128;
  number: string | null;
  cufe: string | null;
  pdfKey: string | null;
  xmlKey: string | null;
  issuedAt: Date | null;
  issuedBy: Types.ObjectId | null;      // superadmin userId
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreatePendingInvoiceResult { created: boolean; invoiceId: string }

export interface IInvoiceSummary {            // tenant side (payment history)
  id: string; status: InvoiceStatus; number: string | null; issuedAt: string | null;
}

export interface IAdminInvoiceListItem {
  id: string; tenantId: string; tenantName: string; buyerLegalName: string | null;
  totalAmount: string; createdAt: string; ageHours: number;
}
export interface IPaginatedAdminInvoices { data: IAdminInvoiceListItem[]; page: number; limit: number; total: number }

export interface IAdminInvoiceDetail {
  id: string; tenantId: string; tenantName: string; status: InvoiceStatus;
  buyer: IInvoiceBuyer | null; buyerMissing: boolean;
  issuer: IInvoiceIssuer; issuerIncomplete: boolean;
  concept: string; period: PeriodoCobro; planId: string; planVersion: number;
  paymentReference: string; paidAt: string; currency: 'COP';
  vatRatePct: string; baseAmount: string; vatAmount: string; totalAmount: string;
  number: string | null; cufe: string | null; issuedAt: string | null; issuedBy: string | null;
  createdAt: string; ageHours: number;
}
// pdfKey / xmlKey NEVER leave the backend (ADR 0008: the key is not a URL and is not exposed).

export interface IssueInvoiceDTO { number: string; cufe: string }
export interface IInvoiceUploadedFiles { pdf: Express.Multer.File; xml: Express.Multer.File }

export type InvoiceFileAccess =
  | { mode: 'redirect'; url: string }
  | { mode: 'stream'; stream: Readable; mimeType: string; sizeBytes: number; fileName: string };
```

### 2.4 Modelo (`invoice.model.ts`)

```ts
const InvoiceSchema = new Schema<IInvoiceDocument>({
  tenantId:  { type: ObjectId, ref: 'Tenant', required: true, index: true },
  paymentId: { type: ObjectId, ref: 'Payment', required: true },
  status:    { type: String, enum: INVOICE_STATUSES, required: true, default: 'pending_issue' },
  provider:  { type: String, enum: ['manual'], required: true },
  buyer:     { type: BuyerSchema, default: null },     // same fields as payment FiscalDataSchema
  issuer:    { type: IssuerSchema, required: true },
  concept:   { type: String, required: true, maxlength: 300 },
  planId, planVersion, period (enum PERIODOS_COBRO), paymentReference, paidAt, currency ('COP'),
  vatRatePct: { type: String, required: true },
  baseAmount / vatAmount / totalAmount: { type: Schema.Types.Decimal128, required: true },
  number, cufe, pdfKey, xmlKey: { type: String, default: null },
  issuedAt: { type: Date, default: null },
  issuedBy: { type: ObjectId, ref: 'User', default: null },
}, { timestamps: true, collection: 'invoices' });

InvoiceSchema.index({ paymentId: 1 }, { unique: true });                // D8: one invoice per payment
InvoiceSchema.index({ tenantId: 1, paymentId: 1 });                     // history join (scoped)
InvoiceSchema.index({ number: 1 }, { unique: true, partialFilterExpression: { number: { $type: 'string' } } });
InvoiceSchema.index({ cufe: 1 },   { unique: true, partialFilterExpression: { cufe: { $type: 'string' } } });
// Superadmin queue (multi-tenancy.md §5.3): cross-tenant by nature, so it does NOT start with tenantId.
InvoiceSchema.index({ status: 1, createdAt: 1 });
```

- `paymentId` único **global** (como `payments.reference`): el `_id` del pago ya es único en toda la
  base; el índice global lo hace explícito y vale también para el `$setOnInsert`.
- `number`/`cufe` únicos globales: hay **un solo emisor** (SofiApp), así que su numeración DIAN es
  única en toda la plataforma.
- Dinero en `Decimal128` (ADR 0005 §1); strings en la API (§3). La fila del plan («strings, ADR
  0005») se lee como el contrato HTTP; la persistencia sigue la ADR, igual que `payments.precio`.

### 2.5 Funciones puras

```ts
// invoice.amounts.ts
export function computeInvoiceAmounts(
  totalCop: string,
  vatRatePct: string,
): { baseAmount: string; vatAmount: string; totalAmount: string };
// = desglosarIva(totalCop, vatRatePct) + total normalised with toFixed(2). No floats.

export function buildInvoiceConcept(planName: string, period: PeriodoCobro): string;
// "Suscripción SofiApp — Plan <planName> — <Mensual|Trimestral|Semestral|Anual>"

// invoice.files.ts
export const INVOICE_FILE_RULES: Record<InvoiceFileKind, { mimeTypes: readonly string[]; ext: string }> = {
  pdf: { mimeTypes: ['application/pdf'], ext: 'pdf' },
  xml: { mimeTypes: ['application/xml', 'text/xml'], ext: 'xml' },
};
export function assertInvoiceFile(kind: InvoiceFileKind, file: Express.Multer.File | undefined): void;
// missing → AppError('Falta el archivo PDF.' | 'Falta el archivo XML.', 400)
// size > INVOICE_MAX_FILE_BYTES → 413 (defence; multer already cuts)
// mime not allowed, or magic bytes wrong (pdf: starts with '%PDF-'; xml: after optional UTF-8 BOM
// and whitespace, first byte is '<') → AppError('El archivo <PDF|XML> no es válido.', 415)
```

La validación es por **contenido**, no por nombre ni extensión. No se parsea el XML (evita XXE y no
es necesario: la DIAN ya lo validó).

### 2.6 Dominio por tenant (`invoice.service.ts`)

```ts
export async function createPendingInvoice(
  tenantId: string,
  paymentId: string,
  options: { session: ClientSession; now?: Date },
): Promise<ICreatePendingInvoiceResult>;
```

1. `findByIdScoped(Payment, tenantId, paymentId).session(session).lean()`; si no existe → 404; si
   `estado !== 'APROBADO'` → 409 (defensa, igual que la activación).
2. `Plan.findById(payment.planId).select('nombre').session(session).lean()` (colección global; si no
   existe, el concepto usa `'—'`).
3. Construye el documento: `buyer = payment.fiscalData ?? null`, `issuer` desde `env`, `vatRatePct =
   env.INVOICE_VAT_RATE_PCT`, montos con `computeInvoiceAmounts(payment.precio.totalCop.toString(),
   vatRatePct)`, `paidAt = payment.finalizadoEn ?? now`, `provider = getInvoiceProvider().kind`.
4. **Upsert idempotente sin excepción** (un E11000 dentro de la transacción la aborta entera):
   ```ts
   const res = await findOneAndUpdateScoped(Invoice, tenantId,
     { paymentId: payment._id },
     { $setOnInsert: draft },
     { upsert: true, new: true, session, includeResultMetadata: true, lean: true });
   return { created: !res.lastErrorObject?.updatedExisting, invoiceId: String(res.value!._id) };
   ```
   Si ya existía (cualquier estado), no se modifica nada (CA 4). Un upsert concurrente dentro de dos
   transacciones aparece como `WriteConflict` y `withTransaction` reintenta (patrón de HU-BILL-03
   §2.4).
5. Si `vatRatePct !== payment.precio.ivaPct`, log `warn` `billing: invoice VAT rate differs from the
   payment snapshot` con `{ tenantId, paymentId }` (la configuración manda: es el régimen del emisor).

```ts
export async function requestInvoiceIssue(tenantId: string, invoiceId: string): Promise<void>;
```

Fuera de toda transacción. Llama a `getInvoiceProvider().requestIssue({ tenantId, invoiceId })` y
registra `info` `billing: invoice pending manual issue` con `{ tenantId, invoiceId }`. **Atrapa y
registra** cualquier error (`warn`, solo ids): la factura ya existe y queda en la cola del superadmin,
así que un fallo aquí nunca debe tumbar el resultado del pago (CA 8). Es un `try/catch` de servicio,
no de controller.

```ts
export async function getInvoiceSummariesByPayment(
  tenantId: string,
  paymentIds: Types.ObjectId[],
): Promise<Map<string, IInvoiceSummary>>;
// findScoped(Invoice, tenantId, { paymentId: { $in } }).select('paymentId status number issuedAt').lean()

export async function getInvoiceFileAccess(
  tenantId: string,
  invoiceId: string,
  kind: InvoiceFileKind,
): Promise<InvoiceFileAccess>;
```

`getInvoiceFileAccess`: `findByIdScoped(Invoice, tenantId, invoiceId)` → 404 `Factura no
encontrada.` **antes** de tocar el almacenamiento (CA 21); `status !== 'issued'` → 409 `La factura
aún no se ha emitido.`; con la clave del `kind`, `storage.urlFirmada(key, INVOICE_SIGNED_URL_TTL_S)`
→ `redirect`; si devuelve `null` (disco local), `storage.leer(key)` → `stream` con `fileName =
factura-<number>.<ext>`. Log `info` `billing: invoice file downloaded` con `{ tenantId, invoiceId,
kind }`.

### 2.7 Enganche (`payment.aplicacion.ts`, sobre el código de HU-BILL-03 §2.6)

```ts
let createdInvoiceId: string | null = null;
await session.withTransaction(async () => {
  createdInvoiceId = null;                         // reset on withTransaction retries
  const t = await transicionarPago(tenantId, paymentId, 'APROBADO', ctx, { session });
  if (t.resultado !== 'aplicada') { outcome = mapNotApplied(t); return; }
  const activation = await activateSubscriptionFromPayment(tenantId, paymentId, { session, assignment });
  if (activation.outcome === 'activated') {
    // Manual activations never invoice (they do not go through here).
    const invoice = await createPendingInvoice(tenantId, paymentId, { session });
    if (invoice.created) createdInvoiceId = invoice.invoiceId;
  }
  outcome = resultado('aplicado', t.pago.estado);
});
// After commit, never inside the transaction (an API provider would call out / enqueue).
if (createdInvoiceId !== null) await requestInvoiceIssue(tenantId, createdInvoiceId);
```

- Sustituye el comentario-marcador; nada más cambia en `aplicarTransaccionProveedor`.
- Si `createPendingInvoice` lanza, `withTransaction` aborta: pago `PENDIENTE`, suscripción intacta,
  error hacia arriba (CA 5, mismo contrato que HU-BILL-03 CA 5).
- La conciliación (HT-PAY-03) y el polling heredan esto sin tocar su código (CA 3).

### 2.8 Superadmin (`invoice-admin.service.ts`)

```ts
export async function listPendingInvoices(page: number, limit: number, now?: Date): Promise<IPaginatedAdminInvoices>;
export async function getInvoiceDetail(tenantId: string, invoiceId: string, now?: Date): Promise<IAdminInvoiceDetail>;
export async function issueInvoiceManually(
  tenantId: string, invoiceId: string, dto: IssueInvoiceDTO,
  files: Partial<IInvoiceUploadedFiles>, actorId: string,
): Promise<IAdminInvoiceDetail>;
```

- **`listPendingInvoices` — única lectura no scoped del feature** (excepción 3 de
  `multi-tenancy.md` §5, superadmin cross-tenant por diseño). `Invoice.find({ status:
  'pending_issue' }).sort({ createdAt: 1, _id: 1 }).skip().limit().select('tenantId createdAt
  totalAmount buyer.legalName')` + `Invoice.countDocuments({ status: 'pending_issue' })`; nombres
  con `Tenant.find({ _id: { $in } }).select('nombre')`. Proyección mínima: nunca NIT, correo,
  teléfono ni dirección en el listado. `ageHours = floor((now − createdAt) / 3 600 000)`. Comentario
  en el código que apunte a §5.3.
- **`getInvoiceDetail`**: `findByIdScoped(Invoice, tenantId, invoiceId)` con el `tenantId` del
  `:tenantId` de la ruta superadmin (mismo patrón que `PATCH /api/admin/tenants/:id/plan`). 404 si no
  casa (CA 10, 21).
- **`issueInvoiceManually`**, en este orden:
  1. `acceptsManualIssue` o 409.
  2. `assertInvoiceFile('pdf', files.pdf)` y `assertInvoiceFile('xml', files.xml)` (CA 13) — antes
     de leer nada.
  3. `findByIdScoped(Invoice, tenantId, invoiceId)` → 404; `status === 'issued'` → 409 `La factura
     ya fue emitida.` (sin subir nada).
  4. Sube los dos archivos con `storage.guardar` y `buildInvoiceFileKey(tenantId, invoiceId, kind)`
     (`<tenantId>/invoices/<invoiceId>/<uuid>.<ext>`, ningún trozo del cliente),
     `nombreArchivo = factura-<number>.<ext>`.
  5. CAS: `findOneAndUpdateScoped(Invoice, tenantId, { _id: invoiceId, status: 'pending_issue' },
     { $set: { status: 'issued', number, cufe, pdfKey, xmlKey, issuedAt: now, issuedBy: actorId } },
     { new: true })`.
     - `null` (otra emisión ganó) → borra los dos objetos subidos (best-effort) y 409 `La factura ya
       fue emitida.` (CA 12).
     - E11000 en `number`/`cufe` → borra los objetos y 409 `Ese número o CUFE ya está registrado en
       otra factura.` (CA 14).
     - Si la segunda subida falla, se borra la primera y el error sube (502/500 del `errorHandler`).
  6. Log `info` `billing: invoice issued` con `{ tenantId, invoiceId, actorId }` (sin número ni CUFE).
- Sin transacción: el único documento que cambia es la factura y el CAS lo protege; los objetos
  huérfanos se limpian en las ramas de error.

### 2.9 Validación (`invoice.validation.ts`)

```ts
export const listPendingInvoicesSchema = z.object({
  query: z.object({ page: z.coerce.number().int().min(1).default(1),
                    limit: z.coerce.number().int().min(1).max(100).default(20) }).strict(),
});
export const invoiceDetailSchema = z.object({
  params: z.object({ tenantId: objectIdSchema, invoiceId: objectIdSchema }),
});
export const issueInvoiceSchema = z.object({
  params: z.object({ tenantId: objectIdSchema, invoiceId: objectIdSchema }),
  body: z.object({
    number: z.string().transform((v) => v.replace(/\s+/g, '').toUpperCase())
             .pipe(z.string().regex(/^[A-Z0-9-]{1,20}$/, 'Número de factura inválido.')),
    cufe: z.string().trim().toLowerCase()
           .pipe(z.string().regex(/^[a-f0-9]{96}$/, 'El CUFE debe tener 96 caracteres hexadecimales.')),
  }).strict(),
});
export const invoiceFileSchema = z.object({
  params: z.object({ invoiceId: objectIdSchema, kind: z.enum(INVOICE_FILE_KINDS) }),
});
```

### 2.10 Subida (`upload.middleware.ts`)

```ts
export interface IMultiFileUploadOptions {
  fields: readonly { name: string }[];   // each field accepts exactly 1 file
  maxBytesPerFile: number;
  maxTextFields: number;
  tooManyFilesMessage: string;
}
export function createMultiFileUpload(options: IMultiFileUploadOptions): RequestHandler;
// multer.memoryStorage(), limits { fileSize, files: fields.length, fields: maxTextFields },
// upload.fields(fields.map(f => ({ name: f.name, maxCount: 1 }))), same traducirErrorMulter.

export const uploadInvoiceFiles: RequestHandler = createMultiFileUpload({
  fields: [{ name: 'pdf' }, { name: 'xml' }],
  maxBytesPerFile: 5 * 1024 * 1024,
  maxTextFields: 2,                       // number, cufe
  tooManyFilesMessage: 'Sube un solo PDF y un solo XML.',
});
```

Es la **misma** excepción documentada de la cadena (multer entre `authorize` y `validate`), con otra
factoría porque `crearSubidaUnica` es de un solo archivo (`upload.single`). Se añade a la lista de
`apps/backend/CLAUDE.md`. Memoria: 2 × 5 MB por petición, solo superadmin: sin riesgo de OOM.

### 2.11 Endpoints

```
# Superadmin (cross-tenant): authenticateJWT → authorize(['superadmin']) → … (sin requireTenant)
GET  /api/admin/invoices                              validate(listPendingInvoicesSchema)
     200 IPaginatedAdminInvoices · 400 · 401 · 403
GET  /api/admin/invoices/:tenantId/:invoiceId         validate(invoiceDetailSchema)
     200 IAdminInvoiceDetail · 400 · 401 · 403 · 404 «Factura no encontrada.»
POST /api/admin/invoices/:tenantId/:invoiceId/issue   uploadInvoiceFiles → validate(issueInvoiceSchema)
     multipart: number, cufe, pdf (file), xml (file)
     200 IAdminInvoiceDetail · 400 · 401 · 403 · 404 · 409 · 413 · 415

# Usuario principal: [authenticateJWT, authorize(['admin']), requireTenant, requirePrincipal] (base de billing.routes)
GET  /api/billing/invoices/:invoiceId/files/:kind     validate(invoiceFileSchema)
     302 Location: <signed URL, 300 s>  |  200 stream (Content-Type, Content-Disposition: attachment)
     400 · 401 · 403 (no principal / superadmin) · 404 · 409 «La factura aún no se ha emitido.»
GET  /api/billing/payments                            (sin cambios de cadena)
     IPaymentHistoryItem += invoice: IInvoiceSummary | null
```

- `invoice.routes.ts` reutiliza la misma `base` de `billing.routes.ts` (se exporta desde ahí o se
  duplica la constante con el mismo comentario); se monta en `app.ts` con `app.use('/api/billing',
  invoiceRoutes)` junto a `billingRoutes`. `invoice-admin.routes.ts` → `app.use('/api/admin/invoices',
  invoiceAdminRoutes)`.
- Controllers delgados: `downloadInvoiceFileController` llama a `getInvoiceFileAccess(req.user!.
  tenantId!.toString(), invoiceId, kind)` y responde `res.redirect(302, url)` o fija cabeceras y hace
  `stream.pipe(res)` (como `media.controller`). `issueInvoiceController` toma `req.files` (forma de
  `upload.fields`: `Record<string, File[]>`) y pasa `{ pdf: files.pdf?.[0], xml: files.xml?.[0] }` y
  `req.user!.sub`.
- `listPayments` (`billing-attempt.service.ts`): tras leer la página, `getInvoiceSummariesByPayment
  (tenantId, docs.map(d => d._id))` y `toPaymentHistoryItem(…, summaries.get(id) ?? null)`.

### 2.12 Almacenamiento (`integrations/storage/index.ts`)

- `EXTENSION_POR_MIME` gana `'application/xml': 'xml'` y `'text/xml': 'xml'`.
- `buildInvoiceFileKey(tenantId, invoiceId, kind): MediaKey` → `` `${tenantId}/invoices/${invoiceId}/${randomUUID()}.${kind}` ``
  (la extensión sale del `kind` validado, no del mime del cliente).
- Se reutiliza `getMediaStorage()` (mismo bucket, ACL privado explícito, ADR 0008). No hay bucket ni
  driver nuevo.

### 2.13 Frontend

- **API** (`api/admin-invoices.ts`, rutas sin `/api`): `fetchPendingInvoices(page, limit)`,
  `fetchInvoiceDetail(tenantId, invoiceId)`, `issueInvoice(tenantId, invoiceId, { number, cufe, pdf,
  xml })` con `FormData` por `apiClient.post` (CSRF lo pone el interceptor) y `timeout: 60_000` en
  esa llamada (dos archivos de 5 MB no caben en los 10 s por defecto).
- **`AdminInvoicesPage`** (`/admin/invoices`, ruta hija en `AdminRoutes`; entrada «Facturas DIAN»
  en `nav-config.ts`, `roles: ['superadmin']`, icono `ReceiptText` de lucide):
  - `PendingInvoicesTable` (`Table` shadcn): Empresa, Adquiriente, Total (`formatCop`), Creada
    (fecha Bogotá), Antigüedad (`formatAge(ageHours)`: «hace 5 horas», «hace 3 días»). Orden del
    backend (la más antigua primero). Skeleton al cargar, estado vacío «No hay facturas por emitir.»,
    error con reintento. Paginación como `PaymentHistoryTable`.
  - Clic en una fila → `InvoiceDetailSheet` (`Sheet` shadcn, lado derecho): secciones Adquiriente,
    Emisor, Concepto y montos, Pago. Cada valor en un `CopyField` (etiqueta + valor + `Button`
    `ghost` `size="icon"` con `Copy` → `Check` durante 1,5 s, `navigator.clipboard.writeText`, toast
    «Copiado»). Montos copiados sin formato (`83949.58`), mostrados con `formatCop`. `Alert` si
    `buyerMissing` («Este pago no tiene datos fiscales: confírmalos con la empresa antes de emitir.»)
    o `issuerIncomplete`.
  - `IssueInvoiceForm` dentro del `Sheet`: `Input` número (mayúsculas al escribir), `Input` CUFE
    (monoespaciada, contador `n/96`), dos `Input type="file"` (`accept=".pdf,application/pdf"` y
    `accept=".xml,application/xml,text/xml"`) con nombre y tamaño del archivo elegido; validación
    cliente (`lib/invoice-form.ts`: formato de número y CUFE, extensión/mime, ≤ 5 MB) con errores bajo
    cada campo; `Button` «Registrar factura» deshabilitado hasta tener los cuatro válidos y durante el
    envío (spinner, sin salto de layout). Éxito: toast «Factura registrada», cierra el `Sheet`,
    invalida `['admin-invoices']`. Error: mensaje del `AppError` en `text-destructive`.
- **`PaymentHistoryTable`**: columna «Factura» al final. `issued` → número en `tabular-nums` +
  dos `Button` `variant="outline" size="sm" asChild` con `<a href={invoiceFileUrl(id, kind)}
  download>` «PDF» y «XML» (`invoiceFileUrl` = `apiUrl(`/billing/invoices/${id}/files/${kind}`)`, la
  cookie viaja sola; el `302` a Spaces lo sigue el navegador). `pending_issue` → `Badge`
  `variant="outline"` «En emisión» con `Tooltip` «La emitimos en el portal de la DIAN; aparecerá aquí
  cuando esté lista.». Sin factura → `—`. En móvil la tabla ya hace `overflow-x-auto`.
- Regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`
  **antes** de escribir `AdminInvoicesPage`, `PendingInvoicesTable`, `InvoiceDetailSheet`,
  `CopyField`, `IssueInvoiceForm` y el retoque de `PaymentHistoryTable`. Componentes shadcn ya
  vendorizados (`table`, `sheet`, `badge`, `button`, `input`, `label`, `tooltip`, `skeleton`,
  `sonner`; `alert` si existe, si no se instala con la CLI 3.8.5). Light y dark con tokens
  semánticos; cero colores arbitrarios.

## 3. Notas

- **Por qué dentro de la transacción.** La factura nace con la activación o no nace: si se creara
  después del commit, una caída entre ambos dejaría un pago aprobado sin factura y ningún reintento la
  recuperaría (el reintento ve el pago terminal y, por D1, no vuelve a activar). Por eso la llamada
  al proveedor, que en la fase de crecimiento sí saldrá a la red, va **después** del commit.
- **Por qué `$setOnInsert` y no `create` + E11000.** Dentro de una transacción multi-documento un
  error de clave duplicada aborta la transacción entera (y con ella la activación). El upsert
  idempotente no lanza.
- **Desglose.** Se recalcula con la tarifa **configurada** sobre el `totalCop` congelado en el pago
  (lo que se cobró). Hoy coincide con `payment.precio` (ambos al 19 %); si el contador cambia el
  régimen, la factura sigue la configuración y el pago conserva su snapshot histórico.
- **Superadmin y tenant en la ruta.** El listado es la única lectura cross-tenant y solo proyecta lo
  necesario para la cola; detalle y emisión llevan `tenantId` en la ruta y vuelven a `*Scoped`, como
  la asignación de plan. No es una excepción nueva: es la excepción 3 de §5, que hoy solo enumera
  `admin-metrics`; se añade esta entrada.
- **Descarga.** El `302` evita pasar el PDF por el droplet (mismo criterio que `GET /api/media/:id`).
  La URL firmada no se registra en logs ni se devuelve en JSON. La clave nunca sale del backend.
- **Emisor por configuración.** Es informativo (la DIAN toma el emisor de la cuenta del portal) y se
  congela en cada factura; cuando el contador confirme los datos basta con cambiar el env.
- **Fase de crecimiento.** Un proveedor con API implementará `requestIssue` encolando
  `invoice-issue`, pondrá `acceptsManualIssue: false` y escribirá `number`/`cufe`/claves por un camino
  propio; el dominio (`createPendingInvoice`, el enganche, la descarga) no cambia.

## 4. Verificación

```
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint
```

Más el checklist de PR de `docs/multi-tenancy.md` §9. Sin verificación visual con Playwright (la hace
Johan).

| CA | Dónde se cubre |
|---|---|
| 1 | 2.1 · test de `env` (o del schema exportado) |
| 2 | 2.5 · `invoice.amounts.test.ts` |
| 3, 4, 5, 6, 7 | 2.6, 2.7 · `invoice.service.test.ts`, `payment.aplicacion.test.ts` |
| 8 | 2.2, 2.6, 2.7 · `manual-invoice.provider.test.ts`, `payment.aplicacion.test.ts` |
| 9, 10 | 2.8, 2.11 · `invoice-admin.routes.test.ts` |
| 11, 12, 13, 14 | 2.5, 2.8, 2.10 · `invoice.files.test.ts`, `invoice-admin.routes.test.ts`, `upload.middleware.test.ts` |
| 15, 16, 17 | 2.6, 2.11 · `billing.routes.test.ts`, `invoice.routes.test.ts` |
| 18 | 2.13 · `AdminInvoicesPage.test.tsx` |
| 19 | 2.13 · `billing.test.tsx` |
| 20 | 2.6, 2.8 · revisión + aserciones sobre el logger en `invoice.service.test.ts` |
| 21 | 2.6, 2.8 · `invoice.isolation.test.ts` |
| 22 | §4 |
