# HU-BILL-07 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que
> TODO esté en verde. Rama: `feat/HU-BILL-07`, que parte de `feat/HT-PAY-03` (que parte de
> `feat/HU-BILL-03`): implementa primero esas dos o trabaja sobre ellas ya implementadas, porque el
> enganche vive en su código. Código nuevo en inglés (regla 8); campos legados en el borde; textos de
> UI y `AppError` en español.

## Implementación

### Backend — configuración y puertos

- [ ] `config/env.ts`: `INVOICE_PROVIDER`, `INVOICE_ISSUER_LEGAL_NAME` (default `SofiApp`),
      `INVOICE_ISSUER_NIT`, `INVOICE_ISSUER_CHECK_DIGIT`, `INVOICE_ISSUER_ADDRESS`,
      `INVOICE_ISSUER_CITY`, `INVOICE_ISSUER_EMAIL`, `INVOICE_VAT_RATE_PCT` (default `'19'`, string
      decimal ≤ 100) (plan §2.1). (CA 1)
- [ ] `integrations/invoicing/`: `invoice-provider.interface.ts`, `manual-invoice.provider.ts`
      (`kind: 'manual'`, `acceptsManualIssue: true`, `requestIssue` → `'manual_required'` sin
      llamadas externas), `invoice-provider.factory.ts` con `getInvoiceProvider` y
      `setInvoiceProviderForTests` (plan §2.2). (CA 8)
- [ ] `integrations/storage/index.ts`: mimes `application/xml` y `text/xml` → `xml`;
      `buildInvoiceFileKey(tenantId, invoiceId, kind)` (plan §2.12). (CA 11)
- [ ] `middlewares/upload.middleware.ts`: `createMultiFileUpload` (`upload.fields`, `maxCount: 1`,
      misma `traducirErrorMulter`) y `uploadInvoiceFiles` (`pdf`, `xml`, 5 MB, 2 campos de texto)
      (plan §2.10). (CA 13)

### Backend — feature `invoicing` (types → model → validation → service → controller → routes)

- [ ] **types** (`invoice.types.ts`): `INVOICE_STATUSES`, `INVOICE_FILE_KINDS`, `IInvoice`,
      `IInvoiceDocument`, `IInvoiceBuyer`, `IInvoiceIssuer`, `ICreatePendingInvoiceResult`,
      `IInvoiceSummary`, `IAdminInvoiceListItem`, `IPaginatedAdminInvoices`, `IAdminInvoiceDetail`,
      `IssueInvoiceDTO`, `IInvoiceUploadedFiles`, `InvoiceFileAccess`; constantes
      `INVOICE_SIGNED_URL_TTL_S = 300`, `INVOICE_MAX_FILE_BYTES = 5 MiB` (plan §2.3). (CA 3, 9–11, 15)
- [ ] **model** (`invoice.model.ts`): colección `invoices`, `tenantId` requerido + indexado, dinero en
      `Decimal128`, índices `{ paymentId }` único, `{ tenantId, paymentId }`, `{ number }` y
      `{ cufe }` únicos parciales, `{ status, createdAt }` cross-tenant con su comentario hacia
      `multi-tenancy.md` §5.3 (plan §2.4). (CA 4, 14, 21)
- [ ] **puras**: `invoice.amounts.ts` (`computeInvoiceAmounts` sobre `desglosarIva`,
      `buildInvoiceConcept`) e `invoice.files.ts` (`INVOICE_FILE_RULES`, `assertInvoiceFile` por
      contenido y mime) (plan §2.5). (CA 2, 13)
- [ ] **mappers** (`invoice.mappers.ts`): `toInvoiceSummary`, `toAdminInvoiceListItem`,
      `toInvoiceDetail` (Decimal128 → string; `buyerMissing`, `issuerIncomplete`, `ageHours`;
      **nunca** `pdfKey`/`xmlKey`). (CA 9, 10, 15)
- [ ] **validation** (`invoice.validation.ts`): `listPendingInvoicesSchema`, `invoiceDetailSchema`,
      `issueInvoiceSchema` (número normalizado, CUFE 96 hex en minúsculas, `.strict()`),
      `invoiceFileSchema` (plan §2.9). (CA 9–11, 16)
- [ ] **service** (`invoice.service.ts`): `createPendingInvoice` (lecturas con `session`, upsert
      `$setOnInsert` con `includeResultMetadata`, aviso si la tarifa difiere del pago),
      `requestInvoiceIssue` (post-commit, atrapa y registra), `getInvoiceSummariesByPayment`,
      `getInvoiceFileAccess` (404 antes de tocar el almacenamiento; 409 si no está `issued`;
      redirect o stream) (plan §2.6). Todo por `*Scoped`; logs solo con ids. (CA 3–8, 16, 20, 21)
- [ ] **service** (`invoice-admin.service.ts`): `listPendingInvoices` (única lectura no scoped,
      proyección mínima, comentario a §5.3), `getInvoiceDetail` y `issueInvoiceManually` (orden:
      proveedor → archivos → lectura scoped → subida → CAS; limpieza de objetos en 409/E11000/fallo)
      (plan §2.8). (CA 9–14, 20, 21)
- [ ] **controllers**: `invoice.controller.ts` (`downloadInvoiceFileController`: 302 o stream con
      `Content-Type` y `Content-Disposition: attachment`) e `invoice-admin.controller.ts`
      (`listPendingInvoicesController`, `getInvoiceDetailController`, `issueInvoiceController` con
      `req.files` → `{ pdf, xml }` y `req.user!.sub`). Sin `try/catch`, sin Mongoose. (CA 9–11, 16)
- [ ] **routes**: `invoice-admin.routes.ts` (`authenticateJWT → authorize(['superadmin']) →
      [uploadInvoiceFiles] → validate → asyncHandler`) e `invoice.routes.ts` (misma `base` que
      `billing.routes.ts`: `authenticateJWT, authorize(['admin']), requireTenant, requirePrincipal`)
      (plan §2.11). (CA 9–11, 16, 17)
- [ ] **app.ts**: `app.use('/api/admin/invoices', invoiceAdminRoutes)` junto a las demás rutas
      `/api/admin/*`, y `app.use('/api/billing', invoiceRoutes)` junto a `billingRoutes`.

### Backend — billing (enganche e historial)

- [ ] `payment.aplicacion.ts`: sustituir el marcador `// HU-BILL-07` por `createPendingInvoice`
      dentro de la sesión solo con `activation.outcome === 'activated'`; reiniciar
      `createdInvoiceId` al inicio del callback (reintentos de `withTransaction`); tras el commit,
      `requestInvoiceIssue` si se creó (plan §2.7). (CA 3–6, 8)
- [ ] `billing.types.ts`: `IPaymentHistoryItem.invoice: IInvoiceSummary | null`. (CA 15)
- [ ] `billing.mappers.ts`: `toPaymentHistoryItem(payment, planName, invoice)`. (CA 15)
- [ ] `billing-attempt.service.ts` · `listPayments`: une las facturas de la página con
      `getInvoiceSummariesByPayment` (scoped, una sola consulta). (CA 15, 21)

### Frontend (regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` ANTES de escribir componentes)

- [ ] `api/admin-invoices.ts` + `features/admin-invoices/types`: `fetchPendingInvoices`,
      `fetchInvoiceDetail`, `issueInvoice` (`FormData`, `timeout: 60_000`). Rutas sin `/api`. (CA 18)
- [ ] `hooks/useAdminInvoices.ts`: queries `['admin-invoices', page]`,
      `['admin-invoices', tenantId, invoiceId]` y la mutación que invalida `['admin-invoices']`.
      (CA 18)
- [ ] `lib/age.ts` (`formatAge`) y `lib/invoice-form.ts` (número, CUFE, tipo y tamaño de archivo,
      mismas reglas que el backend). (CA 18)
- [ ] `PendingInvoicesTable.tsx`: tabla shadcn con antigüedad, skeleton, vacío, error y paginación.
      (CA 18)
- [ ] `CopyField.tsx`: valor + botón de copiar con feedback (`Copy` → `Check`) y toast. (CA 18)
- [ ] `InvoiceDetailSheet.tsx`: `Sheet` con secciones Adquiriente / Emisor / Concepto y montos / Pago,
      `Alert` de `buyerMissing` e `issuerIncomplete`; monta `IssueInvoiceForm`. (CA 18)
- [ ] `IssueInvoiceForm.tsx`: número, CUFE (contador `n/96`), PDF, XML; botón «Registrar factura»
      deshabilitado hasta tener los cuatro válidos y durante el envío; errores por campo y del
      backend; éxito con toast, cierre del `Sheet` e invalidación. (CA 18)
- [ ] `AdminInvoicesPage.tsx` + `<Route path="invoices">` en `AdminRoutes.tsx` + «Facturas DIAN» en
      `nav-config.ts` (`roles: ['superadmin']`). (CA 18)
- [ ] `features/billing`: `IPaymentHistoryItem.invoice` en tipos, `lib/invoice-download.ts`
      (`invoiceFileUrl` con `apiUrl`), columna «Factura» en `PaymentHistoryTable` (`Badge` «En
      emisión» + `Tooltip`; número + «PDF»/«XML» como `<a download>`; `—`). (CA 19)
- [ ] Revisar light y dark de todo lo tocado, cero colores arbitrarios (sin Playwright: lo verifica
      Johan).

### Docs

- [ ] `docs/data-model.md`: colección `invoices` (campos, estados, índices, `Decimal128`).
- [ ] `docs/domain.md`: glosario «Factura» (`pending_issue → issued`, inmutable una vez emitida, una
      por pago aprobado, la activación manual no factura).
- [ ] `docs/multi-tenancy.md` §5.3: añadir `invoice-admin.service.ts:listPendingInvoices` como
      segunda lectura cross-tenant del superadmin (solo cola `pending_issue`, proyección mínima;
      detalle y emisión vuelven a `*Scoped` con el `tenantId` de la ruta); test
      `invoice.isolation.test.ts`.
- [ ] `docs/api-contract.md`: los cuatro endpoints nuevos e `invoice` en `/billing/payments`.
- [ ] `docs/00-deploy.md`: variables `INVOICE_*` con sus defaults y la nota del contador (plan §6.1).
- [ ] `apps/backend/CLAUDE.md`: `uploadInvoiceFiles` (`createMultiFileUpload`, HU-BILL-07) en la
      lista de la excepción de multer.
- [ ] `docs/plans/01-pasarela.md` §4 HU-BILL-07: `por_emitir`/`emitida` → `pending_issue`/`issued`,
      colección `invoices`.

## Tests

### Backend

- [ ] Configuración: defaults (`manual`, `SofiApp`, `'19'`); `INVOICE_PROVIDER=factus`, tarifa
      `'abc'`/`'101'`/`'19.123'`, NIT con letras y DV de dos dígitos → el schema falla. (CA 1)
- [ ] `invoice.amounts.test.ts`: los cinco vectores del CA 2 y `base + IVA = total` con
      `Decimal`; `buildInvoiceConcept` con los cuatro periodos. (CA 2)
- [ ] `invoice.files.test.ts`: PDF válido; PDF con mime correcto y contenido no PDF → 415; XML con BOM
      y espacios → válido; XML con mime `text/plain` → 415; archivo ausente → 400; > 5 MB → 413.
      (CA 13)
- [ ] `manual-invoice.provider.test.ts`: `requestIssue` → `'manual_required'` sin efectos;
      `acceptsManualIssue === true`. (CA 8)
- [ ] `invoice.service.test.ts`:
  - [ ] `createPendingInvoice` crea con todos los campos del CA 3 (snapshot de `fiscalData`, emisor,
        tarifa, montos, `paidAt`, concepto). (CA 3)
  - [ ] segunda llamada → `created: false`, documento intacto, también si ya está `issued`. (CA 4)
  - [ ] pago sin `fiscalData` → `buyer: null`. (CA 7)
  - [ ] pago no `APROBADO` → 409; `paymentId` de otro tenant → 404 sin escribir. (CA 21)
  - [ ] `requestInvoiceIssue` con un proveedor que lanza → no lanza y registra `warn` con ids. (CA 8, 20)
  - [ ] `getInvoiceFileAccess`: `pending_issue` → 409; doble de storage con URL → `redirect` con TTL
        300; doble con `null` → `stream` con `fileName`. (CA 16)
- [ ] `payment.aplicacion.test.ts`:
  - [ ] `APROBADO` aplicado (webhook, `consulta` y `conciliacion`) → una factura `pending_issue` y
        una llamada a `requestIssue`. (CA 3, 8)
  - [ ] mismo evento dos veces y `Promise.all` de dos aplicaciones → una sola factura. (CA 4)
  - [ ] fallo simulado en `createPendingInvoice` → pago `PENDIENTE`, suscripción intacta, sin
        factura, error sube; reaplicar → activa y factura. (CA 5)
  - [ ] `RECHAZADO`/`ERROR`/`ANULADO`/`EXPIRADO`/`PENDIENTE`/`sin_cambio` → sin factura; activación
        manual (`activateSubscriptionManually`) → sin factura. (CA 6)
- [ ] `invoice-admin.routes.test.ts` (con doble de storage):
  - [ ] listado: solo `pending_issue`, orden por antigüedad, `ageHours`, paginación, `limit` > 100 →
        400, sin NIT/correo/teléfono; 401 sin token; 403 con `admin`. (CA 9)
  - [ ] detalle: campos del CA 10, `buyerMissing`, `issuerIncomplete`; id mal formado → 400. (CA 10)
  - [ ] emisión OK → `issued`, claves `<tenantId>/invoices/<invoiceId>/…`, `issuedBy` = `sub`,
        número normalizado, CUFE en minúsculas, sin `pdfKey`/`xmlKey` en la respuesta. (CA 11)
  - [ ] emitir dos veces → 409; dos emisiones simultáneas → una gana, la otra 409 y sus objetos
        borrados. (CA 12)
  - [ ] falta `pdf` o `xml` → 400; dos archivos en `pdf` → 400; > 5 MB → 413; contenido inválido →
        415; en todos, ni `guardar` llamado ni factura cambiada. (CA 13)
  - [ ] `number` o `cufe` repetido → 409 y objetos borrados. (CA 14)
  - [ ] número o CUFE con formato inválido o clave extra en el body → 400. (CA 11)
- [ ] `billing.routes.test.ts`: `/payments` con `invoice` (`issued` con número, `pending_issue`,
      `null`) y sin `cufe` ni claves; admin no principal → 403. (CA 15, 17)
- [ ] `invoice.routes.test.ts`: descarga `issued` → 302 (doble con URL) y 200 con cabeceras (driver
      local real sobre temporal); `pending_issue` → 409; `kind=docx` → 400; no principal → 403;
      superadmin → 403; sin token → 401. (CA 16, 17)
- [ ] `upload.middleware.test.ts`: `createMultiFileUpload` traduce `LIMIT_FILE_SIZE` → 413 y
      archivo de más/campo inesperado → 400. (CA 13)
- [ ] **Aislamiento** (`invoice.isolation.test.ts`): historial de A no incluye la factura de B;
      descarga de A con el `invoiceId` de B → 404 y el doble de storage **no se invoca**; aprobar el
      pago de A no crea factura en B; detalle y emisión superadmin con `tenantId = A` + `invoiceId`
      de B → 404, sin `guardar` ni escrituras. (CA 21)
- [ ] Tests existentes de HU-BILL-02/03 y HT-PAY-02/03 en verde con el enganche y la nueva firma de
      `toPaymentHistoryItem`. (CA 22)

### Frontend

- [ ] `AdminInvoicesPage.test.tsx`: lista con antigüedad legible; vacío; abrir detalle muestra los
      datos y copiar llama a `navigator.clipboard.writeText` con el valor sin formato; aviso
      `buyerMissing`; botón deshabilitado hasta tener número, CUFE, PDF y XML válidos; archivo > 5 MB
      o extensión equivocada → error de campo; enviar llama a `issueInvoice` con `FormData` y al
      terminar cierra el panel; error del backend visible. (CA 18)
- [ ] `billing.test.tsx`: columna «Factura» con «En emisión», número + enlaces PDF/XML con
      `href` = `apiUrl('/billing/invoices/<id>/files/pdf|xml')`, y `—`. (CA 19)

## Verificación final

- [ ] `pnpm --filter @sofiapp/api typecheck` en verde. (CA 22)
- [ ] `pnpm --filter @sofiapp/api test` en verde, incluido el aislamiento. (CA 21, 22)
- [ ] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde. (CA 22)
- [ ] Checklist de PR de `docs/multi-tenancy.md` §9: `invoices` solo por `*Scoped` salvo
      `listPendingInvoices` (documentada en §5.3); `tenantId` del token en `/api/billing/*`; rutas
      `/api/admin/invoices*` con `authorize(['superadmin'])` y sin `requireTenant`; modelo con
      `tenantId` requerido + indexado; test de aislamiento añadido.
- [ ] Logs revisados: ningún dato del adquiriente, número, CUFE ni URL firmada. (CA 20)
- [ ] `git status` sin capturas `*.png`/`*.jpg` sueltas.

## Definición de "hecho"

- Cada pago aprobado (webhook, polling o conciliación) deja una sola factura `pending_issue`, en la
  misma transacción que la activación; la activación manual no factura.
- El superadmin ve la cola con su antigüedad, copia los datos al portal de la DIAN y registra número,
  CUFE, PDF y XML en un paso; la factura pasa a `issued` y ya no cambia.
- El usuario principal descarga el PDF y el XML de su factura desde `/settings/billing` por URL
  firmada de 5 minutos; nadie más puede.
- Todos los criterios de `spec.md` en verde; `spec.md` pasa a `**Estado:** implementado` al cerrar
  `/sdd-implement`.
