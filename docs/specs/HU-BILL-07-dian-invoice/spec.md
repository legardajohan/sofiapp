# HU-BILL-07 — Factura DIAN manual: por emitir → emitida, subida de PDF/XML y descarga del admin (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Es el tercer y último paso de la cadena
> `docs/plans/03-facturacion-activacion-conciliacion-dian.md` (orden 3 de 3): cada pago aprobado deja
> una factura por emitir, el superadmin la emite en el portal gratuito de la DIAN y sube el PDF y el
> XML, y el usuario principal del tenant la descarga. Hereda D1–D10 de `docs/plans/01-pasarela.md` (D9:
> `IInvoiceProvider`) y D1–D9 del plan de la cadena (vinculantes D8 y D9). Solo la **fase manual**.

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Todo lo que esta spec define va en inglés: colección
> `invoices` y sus campos (`paymentId`, `status`, `buyer`, `baseAmount`, `vatAmount`, `totalAmount`,
> `number`, `cufe`, `pdfKey`, `xmlKey`, `issuedAt`, `issuedBy`…), valores nuevos (`pending_issue`,
> `issued`, `manual`), funciones, rutas, claves JSON, variables de entorno, comentarios y tests. Los
> campos legados de `payments`, `plans` y `tenants` (`estado`, `periodo`, `precio.totalCop`,
> `finalizadoEn`, `nombre`, valores `APROBADO`/`mensual`…) se leen tal cual, **solo en el borde**.
> Los textos de UI, los `message` de `AppError` y el `concept` de la factura (lo lee el adquiriente)
> van en español.

## Historia

> Como **usuario principal** de una empresa quiero descargar la factura electrónica de cada pago que
> hice, sin pedírsela a nadie. Como **superadministrador** quiero ver qué facturas faltan por emitir
> y desde cuándo, tener a mano los datos para copiarlos en el portal de la DIAN y registrar la
> factura emitida (número, CUFE, PDF y XML) en un solo paso.

## Objetivo

Hoy un pago aprobado activa la suscripción (HU-BILL-03, también por conciliación en HT-PAY-03) pero
no deja rastro fiscal: nadie sabe qué facturas hay que emitir y el tenant no tiene dónde descargarlas.
HU-BILL-03 deja un marcador `// HU-BILL-07` dentro de la transacción de activación por pago. Esta
spec:

1. Introduce `IInvoiceProvider` en `integrations/invoicing/` con la única implementación `manual`
   (servicio gratuito de la DIAN), dejando el hueco para un proveedor con API (fase de crecimiento,
   fuera).
2. Crea la colección **`invoices`** (scoped, D8): una factura por pago aprobado (índice único
   `paymentId`), estados `pending_issue → issued`, con el snapshot del adquiriente
   (`payment.fiscalData`), del emisor (configuración) y del desglose base / IVA / total en
   `Decimal128` calculado con `decimal.js` (ADR 0005).
3. Crea la factura `pending_issue` **en el marcador** de HU-BILL-03, dentro de la misma transacción y
   solo cuando la activación por pago resulta `activated`. La activación manual no factura.
4. Da al superadmin un listado de facturas `pending_issue` con su antigüedad, el detalle con los
   datos listos para copiar al portal de la DIAN y un formulario para registrar número + CUFE y subir
   PDF y XML (DO Spaces privado, ADR 0008). Al registrar pasa a `issued` y ya no se edita.
5. Da al usuario principal, en `/settings/billing`, el estado de la factura de cada pago del
   historial y la descarga del PDF y el XML por URL firmada de 5 minutos (D9).

## Alcance

**Incluye:**

- **Proveedor (`integrations/invoicing/`):**
  - `IInvoiceProvider` con `kind`, `acceptsManualIssue` y `requestIssue(ref)`; implementación
    `manual` (no llama a nadie: deja la factura para el superadmin) y factoría `getInvoiceProvider()`
    según `INVOICE_PROVIDER` (`manual`, único valor admitido hoy).
  - La interfaz documenta cómo encaja un proveedor con API (encolar `invoice-issue` desde
    `requestIssue`) sin implementarlo.
- **Configuración (`config/env.ts`, Zod):** datos del emisor (`INVOICE_ISSUER_LEGAL_NAME`, por
  defecto `SofiApp`; NIT, DV, dirección, ciudad y correo opcionales) y régimen de IVA
  (`INVOICE_VAT_RATE_PCT`, por defecto `19`, IVA **incluido** en el precio cobrado). Un valor mal
  formado hace fallar el arranque.
- **Modelo `invoices` (scoped):** `tenantId`, `paymentId` (único), `status`, `provider`, `buyer`
  (snapshot de `payment.fiscalData`, `null` en pagos previos a HU-BILL-02), `issuer` (snapshot de la
  configuración), `concept`, `planId`, `planVersion`, `period`, `paymentReference`, `paidAt`,
  `currency`, `vatRatePct`, `baseAmount`, `vatAmount`, `totalAmount` (`Decimal128`, strings en la
  API), `number`, `cufe`, `pdfKey`, `xmlKey`, `issuedAt`, `issuedBy`, timestamps.
- **Creación (dominio):** `createPendingInvoice(tenantId, paymentId, { session })`, idempotente por
  `paymentId` (upsert con `$setOnInsert`, sin E11000 dentro de la transacción), llamada en el
  marcador de `payment.aplicacion.ts` solo con `activation.outcome === 'activated'`. Tras el commit,
  `requestInvoiceIssue` pide la emisión al proveedor (en `manual`, solo registra que espera al
  superadmin); un fallo ahí no afecta al pago.
- **Desglose:** función pura `computeInvoiceAmounts(totalCop, vatRatePct)` sobre `desglosarIva`
  (`money.util.ts`): la base se redondea `ROUND_HALF_UP` a 2 decimales y el IVA es el resto, así que
  `base + IVA = total` al centavo. El total es el `precio.totalCop` congelado en el pago.
- **API del superadmin** (cadena superadmin, sin `requireTenant`):
  - `GET /api/admin/invoices` — facturas `pending_issue` de todos los tenants, de la más antigua a la
    más nueva, con nombre del tenant, adquiriente, total, `createdAt` y antigüedad en horas.
    Paginado.
  - `GET /api/admin/invoices/:tenantId/:invoiceId` — detalle con todos los datos para copiar
    (adquiriente, emisor, concepto, base, IVA, tarifa, total, referencia y fecha del pago).
  - `POST /api/admin/invoices/:tenantId/:invoiceId/issue` — multipart con `number`, `cufe` y los
    archivos `pdf` y `xml` (≤ 5 MB cada uno, tipo comprobado por contenido). Sube ambos a Spaces
    privado, pasa la factura a `issued` con escritura condicional y devuelve el detalle.
- **API del usuario principal** (cadena de `/api/billing/*`, `requirePrincipal`, sin
  `requireActiveTenant`, D7 del documento base):
  - `GET /api/billing/payments` gana `invoice` en cada ítem (`{ id, status, number, issuedAt }` o
    `null`). Cambio aditivo.
  - `GET /api/billing/invoices/:invoiceId/files/:kind` (`kind` = `pdf` | `xml`) — `302` a una URL
    firmada de 300 s (Spaces) o el archivo en streaming (disco local), solo si la factura es del
    tenant del token y está `issued`.
- **Subida:** una factoría hermana de `crearSubidaUnica` en `upload.middleware.ts` para **dos**
  archivos con nombre (`pdf`, `xml`) en una sola petición, con la misma traducción de errores de
  multer y en la misma posición de la cadena (entre `authorize` y `validate`).
- **Frontend (regla 7: skills de diseño, shadcn/ui, light y dark):**
  - Superadmin: pantalla nueva `/admin/invoices` («Facturas DIAN» en el menú) con la tabla de
    pendientes y su antigüedad, un panel lateral de detalle con botón de copiar por campo y el
    formulario de emisión (número, CUFE, PDF, XML).
  - Usuario principal: `PaymentHistoryTable` de `/settings/billing` gana la columna «Factura»
    (`En emisión` / número + descarga de PDF y XML / `—`).
- **Docs:** `docs/data-model.md` (`invoices`), `docs/domain.md` (factura, estados),
  `docs/multi-tenancy.md` §5.3 (listado cross-tenant del superadmin), `docs/api-contract.md`,
  `docs/00-deploy.md` (variables nuevas), `apps/backend/CLAUDE.md` (subida de la factura en la lista
  de la excepción de multer) y `docs/plans/01-pasarela.md` §4 HU-BILL-07 (nombres reales: `pending_issue`,
  `issued`).

**Fuera (y a dónde va):**

- Proveedor con API (MATIAS, Factus), el job `invoice-issue` con reintentos y su configuración:
  fase de crecimiento, otra spec.
- Automatizar el portal de la DIAN (scraping, RPA) y guardar credenciales de la DIAN.
- Notas crédito, anulaciones, reversos y corrección de una factura emitida desde la UI. Una factura
  `issued` es inmutable; un error se corrige por fuera con nota crédito (fuera de la cadena).
- Factura para la activación manual del superadmin (no es un cobro, D4 del plan).
- Descarga por el superadmin y listado de facturas `issued` en su panel (solo descarga el usuario
  principal, decisión de Johan).
- Avisos por correo al tenant cuando la factura se emite, envío de la factura al correo de
  facturación y alertas de SLA (umbral de antigüedad): el panel solo muestra la antigüedad.
- Generar el UBL, la firma XAdES o el CUFE, y parsear o validar el contenido del XML.
- Migrar a inglés los campos legados de `payments`/`subscriptions`.

> **Abierta, no bloquea (plan §6.1):** el contador debe confirmar el régimen de IVA y los datos
> fiscales exactos del emisor. Mientras tanto el emisor es SofiApp con IVA 19 % incluido, por
> configuración. Cambiar la configuración solo afecta a las facturas que se creen después (el emisor
> y la tarifa se congelan en cada factura).

## Criterios de aceptación

1. **Configuración.** Sin variables definidas arranca con `INVOICE_PROVIDER=manual`, emisor
   `SofiApp` y `INVOICE_VAT_RATE_PCT=19`. Un `INVOICE_PROVIDER` distinto de `manual`, una tarifa que
   no sea un decimal entre 0 y 100 con hasta 2 decimales, un NIT con caracteres no numéricos o un DV
   que no sea un dígito hacen fallar el arranque (Zod).
2. **Desglose sin floats.** `computeInvoiceAmounts` devuelve strings con 2 decimales y
   `base + IVA = total` exacto, con estos vectores: `119000.00` al 19 → `100000.00` / `19000.00`;
   `99900.00` al 19 → `83949.58` / `15950.42`; `250000.00` al 19 → `210084.03` / `39915.97`;
   `1.00` al 19 → `0.84` / `0.16`; `99900.00` al 0 → `99900.00` / `0.00`.
3. **Creación al activar por pago.** Aplicar una transacción `APROBADO` cuya transición se aplica y
   cuya activación resulta `activated` crea, en la misma transacción, una factura `pending_issue`
   del tenant del pago con `paymentId`, `paymentReference`, `paidAt` (= `finalizadoEn` del pago),
   `planId`, `planVersion`, `period` del pago, `buyer` = copia de `payment.fiscalData`, `issuer` =
   configuración vigente, `vatRatePct` = la configurada, montos del criterio 2 sobre
   `precio.totalCop`, `concept` con el nombre del plan y el periodo, `provider: 'manual'` y `number`,
   `cufe`, `pdfKey`, `xmlKey`, `issuedAt`, `issuedBy` en `null`. Vale igual para webhook, polling del
   retorno y conciliación (`origen: 'conciliacion'`).
4. **Una sola factura por pago.** El mismo evento aplicado dos veces, webhook y polling simultáneos,
   o `createPendingInvoice` llamada dos veces con el mismo `paymentId` dejan **una** factura; la
   segunda llamada directa devuelve `created: false` sin modificar la existente (ni siquiera si ya
   está `issued`).
5. **Atomicidad.** Si la creación de la factura falla (fallo simulado), la transacción se aborta: el
   pago sigue `PENDIENTE`, la suscripción no cambia y el error sube; reaplicar el evento activa y
   crea la factura normalmente.
6. **Sin factura en lo demás.** La activación manual (`PATCH /api/admin/tenants/:id/plan`), la
   activación `already_applied`, los destinos `RECHAZADO`/`ERROR`/`ANULADO`/`EXPIRADO`, los
   `PENDIENTE` y los `sin_cambio` no crean factura.
7. **Pago sin datos fiscales.** Un pago aprobado sin `fiscalData` (anterior a HU-BILL-02) crea la
   factura con `buyer: null` y activa igual; el detalle del superadmin lo marca
   (`buyerMissing: true`).
8. **Proveedor manual.** Tras el commit se llama una vez a `requestIssue` del proveedor `manual`, que
   no hace llamadas externas y devuelve `manual_required`; la factura queda `pending_issue`. Si
   `requestIssue` lanza, el resultado de `aplicarTransaccionProveedor` no cambia y se registra un
   `warn` con ids.
9. **Listado del superadmin.** `GET /api/admin/invoices` devuelve solo facturas `pending_issue`, de la
   más antigua a la más nueva, con `id`, `tenantId`, `tenantName`, `buyerLegalName`, `totalAmount`,
   `createdAt` y `ageHours` (horas enteras desde `createdAt`), paginado (`page`, `limit` ≤ 100).
   Sin token → 401; rol distinto de `superadmin` → 403.
10. **Detalle del superadmin.** `GET /api/admin/invoices/:tenantId/:invoiceId` devuelve todos los
    campos del criterio 3 (montos como strings), `ageHours`, `buyerMissing` y el nombre del tenant.
    Con un `invoiceId` que no pertenece a ese `tenantId` → 404 `Factura no encontrada.`; ids mal
    formados → 400.
11. **Emisión.** `POST /api/admin/invoices/:tenantId/:invoiceId/issue` con `number` (prefijo y
    consecutivo, `^[A-Z0-9-]{1,20}$` tras quitar espacios y pasar a mayúsculas), `cufe` (96
    caracteres hexadecimales, se guarda en minúsculas), un `pdf` y un `xml` válidos deja la factura
    `issued` con `number`, `cufe`, `pdfKey`, `xmlKey`, `issuedAt` y `issuedBy` = `sub` del token, y
    responde 200 con el detalle. Las claves son `<tenantId>/invoices/<invoiceId>/<uuid>.<ext>` y los
    objetos se suben con `ACL: 'private'`.
12. **Inmutable una vez emitida.** Emitir una factura ya `issued` → 409 `La factura ya fue emitida.`
    sin cambiar nada; de dos emisiones simultáneas de la misma factura solo una gana, y los archivos
    que subió la perdedora se borran. Ningún endpoint modifica una factura `issued`.
13. **Validación de archivos.** Falta `pdf` o `xml` → 400; más de un archivo por campo o un campo de
    archivo desconocido → 400; un archivo de más de 5 MB → 413; un `pdf` cuyo contenido no empieza
    por `%PDF-` o un `xml` cuyo contenido (sin BOM ni espacios iniciales) no empieza por `<`, o con
    un `mimetype` fuera de la lista admitida → 415. En todos los casos no se sube nada ni cambia la
    factura.
14. **Número y CUFE únicos.** Registrar un `number` o un `cufe` que ya tiene otra factura → 409
    `Ese número o CUFE ya está registrado en otra factura.`, sin cambiar la factura y borrando los
    archivos recién subidos.
15. **Historial del usuario principal.** `GET /api/billing/payments` incluye en cada ítem `invoice`:
    `{ id, status, number, issuedAt }` si el pago tiene factura, `null` si no; sin `cufe`, claves ni
    datos del emisor.
16. **Descarga.** `GET /api/billing/invoices/:invoiceId/files/pdf|xml` de una factura `issued` del
    tenant del token responde `302` a una URL firmada de 300 s (driver `spaces`) o el archivo con
    `Content-Disposition: attachment` y el `Content-Type` correcto (driver `local`). Factura
    `pending_issue` → 409 `La factura aún no se ha emitido.`; `kind` distinto de `pdf`/`xml` → 400.
17. **Solo el usuario principal.** Un `admin` no principal recibe 403 en `/api/billing/payments` y en
    la descarga; un superadmin recibe 403 en la descarga (no descarga facturas, decisión de Johan).
18. **Frontend — superadmin.** `/admin/invoices` (solo `superadmin`, entrada «Facturas DIAN» en el
    menú) lista los pendientes con su antigüedad legible («hace 3 días»), con estados de carga, vacío
    y error. El detalle se abre en un `Sheet` con cada dato del portal y su botón de copiar (toast al
    copiar), un aviso si falta el adquiriente, y el formulario de emisión con número, CUFE, PDF y XML:
    el botón «Registrar factura» está deshabilitado hasta tener los cuatro, valida en cliente
    formato, tipo y tamaño (≤ 5 MB), muestra el estado pending y el error del backend, y al terminar
    cierra el panel, quita la fila y muestra un toast. Todo con shadcn/ui, en light y dark.
19. **Frontend — usuario principal.** La tabla del historial de `/settings/billing` muestra la columna
    «Factura»: `Badge` «En emisión» para `pending_issue`, el número y dos acciones «PDF» y «XML» que
    descargan por `apiUrl(...)` para `issued`, y `—` sin factura. Light y dark.
20. **Logs sin PII.** La creación, la petición al proveedor, la emisión y la descarga se registran solo
    con `tenantId`, `paymentId`, `invoiceId` y el actor; nunca datos del adquiriente, número, CUFE ni
    URL firmadas.
21. **Aislamiento multi-tenant.** Con facturas de A y B: el usuario principal de A no ve la factura de
    B en su historial ni la descarga con el `invoiceId` de B (404, **sin invocar el almacenamiento**);
    aprobar el pago de A no crea factura en B; el detalle y la emisión del superadmin con
    `tenantId = A` y el `invoiceId` de B → 404 sin escrituras ni subidas. Toda lectura y escritura de
    `invoices` por tenant va por `*Scoped`; la única lectura no scoped es el listado del superadmin,
    documentada en `docs/multi-tenancy.md` §5.3.
22. **Calidad.** `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) y
    `pnpm --filter @sofiapp/api test` en verde, incluidos los tests de aislamiento;
    `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde.

## Dependencias

- **Requiere (en esta rama, aún sin implementar):** HU-BILL-03 (`aplicarTransaccionProveedor` con la
  rama `APROBADO` en transacción, `activateSubscriptionFromPayment` con `outcome`, el marcador
  `// HU-BILL-07`) y HT-PAY-03 (la conciliación entra por el mismo camino; no requiere código propio).
- **Requiere (en `develop`):** HT-PAY-04 (`payments`, `precio` congelado), HU-BILL-02
  (`payment.fiscalData`, `tenant.fiscalProfile`, `/api/billing/payments`, `PaymentHistoryTable`,
  `requirePrincipal`), AUTH-05 (usuario principal), `integrations/storage` (ADR 0008),
  `crearSubidaUnica` y su excepción a la cadena (`apps/backend/CLAUDE.md`), `money.util.ts`
  (`desglosarIva`, ADR 0005). ADR 0005, 0008, 0021, 0022.
- **Habilita:** la fase de crecimiento de la factura (proveedor con API detrás de `IInvoiceProvider`
  y job `invoice-issue`), y el cierre del objetivo de la cadena («el admin descarga el PDF de la
  factura que subió el superadmin»).
