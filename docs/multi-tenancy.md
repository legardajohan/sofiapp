# Multi-Tenancy — Reglas Obligatorias

> **Severidad máxima.** Una fuga de datos entre tenants es el peor fallo posible del sistema.
> Cada regla de este documento es no negociable. El revisor (humano o Claude Code) rechaza
> cualquier PR que las viole.

## 1. Modelo

**Shared database / shared schema con columna discriminadora `tenantId`.** Todas las colecciones
(excepto el tenant raíz `Tenant` y el `User` global del Superadmin) llevan `tenantId` obligatorio
y referenciado. El aislamiento es **lógico** (por query), concentrado en una sola capa.

## 2. De dónde nace el `tenantId`

El `tenantId` viaja **dentro del JWT** firmado, emitido en el login. El usuario no puede
modificarlo sin invalidar la firma.

```ts
// auth.service.ts
const payload = { sub: user._id, tenantId: user.tenantId, rol: user.rol };
return jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
```

El middleware `authenticateJWT` carga `req.user` (incluye `tenantId`); el controller lo toma
**solo del token** y lo pasa como argumento explícito al service, que lo pasa al repositorio.

```ts
const tenantId = req.user!.tenantId.toString();   // ✅ del token, NUNCA del body
```

## 3. El tenant-safe repository (corazón del aislamiento)

Todo el aislamiento se concentra en `repositories/base.repository.ts`. Cada función **inyecta
`tenantId` al final**, sobrescribiendo cualquier valor que venga del llamador.

```ts
// repositories/base.repository.ts
import { Model, Document, FilterQuery, UpdateQuery, Types } from 'mongoose';
type TenantId = string | Types.ObjectId;

export function findScoped<T>(m: Model<T>, tenantId: TenantId, filter: FilterQuery<T> = {}) {
  return m.find({ ...filter, tenantId } as FilterQuery<T>);
}
export function findOneScoped<T>(m: Model<T>, tenantId: TenantId, filter: FilterQuery<T> = {}) {
  return m.findOne({ ...filter, tenantId } as FilterQuery<T>);
}
export function findByIdScoped<T>(m: Model<T>, tenantId: TenantId, id: string | Types.ObjectId) {
  return m.findOne({ _id: id, tenantId } as FilterQuery<T>);   // _id Y tenantId
}
export async function createScoped<T extends Document>(m: Model<T>, tenantId: TenantId, data: Record<string, any>): Promise<T> {
  const doc = new m({ ...data, tenantId });                     // tenantId forzado al final
  return doc.save() as unknown as Promise<T>;
}
export function findOneAndUpdateScoped<T>(m: Model<T>, tenantId: TenantId, filter: FilterQuery<T>, update: UpdateQuery<T>, options: Record<string, any> = {}) {
  return m.findOneAndUpdate({ ...filter, tenantId } as FilterQuery<T>, update, options);
}
export function findOneAndDeleteScoped<T>(m: Model<T>, tenantId: TenantId, filter: FilterQuery<T>) {
  return m.findOneAndDelete({ ...filter, tenantId } as FilterQuery<T>);
}
export function deleteOneScoped<T>(m: Model<T>, tenantId: TenantId, filter: FilterQuery<T>) {
  return m.deleteOne({ ...filter, tenantId } as FilterQuery<T>);
}
// Agregacion (HU-IA-07). El `$match` del tenant va PRIMERO: un `$match` propio del llamador solo
// puede reducir el conjunto, nunca ampliarlo.
export function aggregateScoped<R>(m: Aggregable, tenantId: TenantId, pipeline: PipelineStage[] = []) {
  const scoped = tenantId instanceof Types.ObjectId ? tenantId : new Types.ObjectId(tenantId);
  return m.aggregate<R>([{ $match: { tenantId: scoped } }, ...pipeline]);
}
```

> **`aggregateScoped` castea el `tenantId` a `ObjectId`, y esa es su razon de existir.** `find`,
> `countDocuments` y compania castean el filtro contra el schema, asi que un `tenantId` en forma de
> string funciona. Un pipeline de agregacion **no se castea**: ese mismo string no encontraria nada y
> devolveria `[]` sin lanzar. Falla cerrado, pero en silencio — el peor fallo de los dos posibles de
> depurar. Concentrarlo aqui es lo que permite testear el invariante una vez, en
> `base.repository.test.ts`, en vez de en cada llamador.

## 4. Reglas

1. **Nunca consultar sin tenant.** Prohibido `Model.find/findOne/findById` directo. Usa siempre
   las funciones `*Scoped`.
2. **Nunca crear sin forzar tenant.** Prohibido `Model.create({...})`. Usa `createScoped`.
3. **Nunca actualizar/borrar sin tenant en el filtro.** Usa `findOneAndUpdateScoped` /
   `findOneAndDeleteScoped` / `deleteOneScoped`.
3bis. **Nunca agregar sin tenant.** Prohibido `Model.aggregate` directo. Usa `aggregateScoped`, que
   antepone el `$match` y castea el id.
4. **El tenant siempre del token.** Nunca de `req.body/params/query`.
5. **Todo modelo persistente lleva `tenantId`** (`required: true`, indexado).
6. **`authenticateJWT → requireTenant`** en toda ruta tenant-aware, en ese orden.

## 5. Excepciones permitidas (y ÚNICAS)

Estas lecturas ocurren **deliberadamente fuera** del repositorio scoped, documentadas en el
propio código:

1. **`login`** — `User.findOne({ email, tenantId? })`. En pre-autenticación el tenant aún no se
   conoce desde un token. Ver nota en §7 sobre email único por tenant.
2. **Webhook de Meta** — resuelve el tenant por `phone_number_id` consultando
   `MetaIntegration.findOne({ phoneNumberId })` (índice único global). El `phone_number_id`
   cumple aquí el rol que el JWT cumple en el resto. Detalle en
   `integrations/meta-whatsapp.md`.
3. **Superadmin** — opera **cross-tenant** por diseño. Sus rutas saltan `requireTenant` y usan
   funciones de repositorio NO scoped, restringidas por `authorize(['superadmin'])`. Las
   agregaciones globales se documentan como tales.
   La única que existe es el tablero de métricas globales (HU-SAAS-03):
   `admin-metrics.service.ts` lee `Tenant`, `Plan`, `User`, `Cliente`, `Message`, `Lead` y
   `Campaign` sin `*Scoped`, pero **solo devuelve conteos agrupados por `tenantId`** (nunca
   documentos, contactos ni textos). Es el único archivo de la feature con lecturas directas.
   Test de aislamiento: `admin-metrics.isolation.test.ts`.
   Segunda lectura cross-tenant (HU-BILL-07): `invoice-admin.service.ts:listPendingInvoices` lista la
   cola de facturas `pending_issue` de **todos** los tenants para el superadmin, de la más antigua a
   la más nueva. Solo lee `invoices` con `status: 'pending_issue'` y proyecta lo mínimo para la cola
   (`tenantId`, `createdAt`, `totalAmount`, `buyer.legalName`): nunca NIT, correo, teléfono ni
   dirección. El detalle y la emisión **vuelven a `*Scoped`** con el `tenantId` de la ruta
   (`/api/admin/invoices/:tenantId/:invoiceId`), igual que la asignación de plan. Su índice
   `{ status, createdAt }` no empieza por `tenantId` a propósito. Test de aislamiento:
   `invoice.isolation.test.ts`.
   Tercera lectura cross-tenant (HU-SAAS-07): `admin-revenue.service.ts` (`GET /api/admin/revenue`)
   lee `Tenant`, `Plan`, `Subscription`, `Payment` e `Invoice` sin `*Scoped` para el panel de ingresos
   del superadmin (MRR, cobros del mes, vencidas, sin plan, por vencer, facturas por emitir). Proyecta
   lo mínimo (`nombre`, `slug`, `estado` del tenant; plan, periodo, vigencia, `origen`, cobro
   automático y `renewalIssue.code` de la suscripción; montos del pago) y devuelve agregados y filas
   por empresa con esos pocos datos. **Nunca** devuelve perfil fiscal, `fiscalData`, `buyer`, NIT,
   contacto, datos de la tarjeta, referencias ni ids de pago, ni montos por empresa; las facturas
   salen solo agregadas. Un `ultimoPagoId` que pertenezca a otro tenant no suma al MRR. Es de solo
   lectura. Test de aislamiento: `admin-revenue.isolation.test.ts`.
4. **Barrido de recordatorios de inactividad (HU-FLOW-02)** — `flow.reminder.service.ts:buscarCandidatos`
   consulta `Cliente.find({...})` sin `tenantId` en el filtro: el barrido periódico (job `sweep` de
   la cola `flow-runtime`) es cross-tenant por naturaleza, una sola pasada para toda la plataforma.
   Es el mismo patrón que la resolución de tenant del webhook: `buscarCandidatos` **solo devuelve
   identificadores** (`{ tenantId, clienteId, ventana24hExpiraEn }`), nunca datos de un tenant
   expuestos a otro. A partir de ahí, cada candidato se procesa con su propio `tenantId` y todo
   vuelve a pasar por `*Scoped` (`enviarRecordatorio`, `Tenant.findById` por su propio `_id`). El
   índice que sostiene esta consulta, `Cliente: { ventana24hExpiraEn: 1, iaHabilitada: 1 }`, es el
   único del proyecto que no empieza por `tenantId` — documentado junto al índice en
   `cliente.model.ts`. Test de aislamiento: `flow.reminder.isolation.test.ts`.
5. **Barrido de campañas programadas (HU-MARK-01)** — `campaign-broadcast.processor.ts:processCampaignSweep`
   consulta `Campaign.find({ estado: 'programada', programadaPara: { $lte: now } })` sin `tenantId`:
   igual que el anterior, el disparador es global por naturaleza (una pasada para toda la
   plataforma) y **solo proyecta identificadores** (`{ tenantId, _id }`). A partir de ahí cada
   campaña se lanza con su propio `tenantId` y todo vuelve a pasar por `*Scoped`. Lo sostiene el
   índice `Campaign: { estado: 1, programadaPara: 1 }`, el segundo del proyecto que no empieza por
   `tenantId` — documentado junto al índice en `campaign.model.ts`. Los **jobs de envío no son una
   excepción**: `CampaignJobData` lleva el `tenantId` dentro, así que el worker nunca barre nada
   cross-tenant. Test de aislamiento: `campaign.isolation.test.ts`.

6. **Barrido de conversaciones de prueba inactivas (HU-IA-08)** — `sandbox.service.ts:barrerSesionesInactivas`
   consulta `Cliente.find({ esPrueba: true, pruebaUltimaActividad: { $lt: corte } })` sin `tenantId`:
   job diario (`sandbox-sweep`, cola `flow-runtime`), cross-tenant por naturaleza. Igual que los
   anteriores, **solo proyecta `(tenantId, _id)`**; el borrado de cada sesión usa `*Scoped` con el
   `tenantId` de su propia fila. Test: `sandbox.service.test.ts` + `sandbox.isolation.test.ts`.

7. **Barrido del Organizador (HU-PDF-02)** — `workers/organizador-sweep.processor.ts` consulta
   `ContactNote.find({ pendiente: true, estadoPendiente: 'abierto', recordatorioAt: { $lte: now } })`
   (y los legados sin `recordatorioAt`) sin `tenantId`: job `organizador-sweep` cada minuto, cola
   `flow-runtime`. **Solo proyecta `(_id, tenantId, programación)`**; marcar el aviso, escribir el
   evento `vencido` y rellenar el instante usan `*Scoped` con el `tenantId` de cada fila, y el evento
   de tiempo real va al room `asesor:<autorId>`. Test: `organizador-sweep.processor.test.ts` +
   `organizador.isolation.test.ts`.

8. **Webhook de Wompi y log de eventos (HT-PAY-04 · ADR 0022)** — el webhook de pagos no lleva JWT:
   `billing/payment.resolver.ts:resolverTenantPorReferencia` busca `Payment.findOne({ reference })`
   sin `tenantId` (la referencia es única global, aleatoria y no contiene el tenant; cumple el papel
   de `phone_number_id` en Meta). Valida el formato antes de consultar y **solo devuelve
   `{ tenantId, paymentId }`**; desde ahí todo vuelve a `*Scoped` con ese `tenantId`. Además,
   `payment_events` es una colección **global y append-only** (sin `tenantId` requerido: el evento
   llega antes de saber de quién es) y solo la toca `billing/payment-event.service.ts`, sin borrado
   ni edición. La autenticidad la da el checksum del evento (HT-PAY-02), no la referencia. Tests:
   `billing.isolation.test.ts` + `payment.resolver.test.ts`.
9. **Barrido de conciliación de pagos (HT-PAY-03)** — `features/billing/reconciliation.service.ts`
   consulta `Payment.find({ estado: 'PENDIENTE', $or: [{ createdAt ≤ corte }, { expiraEn ≤ now }] })`
   y `Subscription.find({ estado: 'activa', vigenciaHasta: { $lt: now } })` sin `tenantId`: job
   `reconcile` de la cola `payments-reconcile` (cada `PAYMENTS_RECONCILE_EVERY_MINUTES`), cross-tenant
   por naturaleza (no hay token: el disparador es el paso del tiempo). Las dos lecturas **solo
   proyectan `{ _id, tenantId }`**; cada pago se relee con `findByIdScoped` y se mueve por
   `aplicarTransaccionProveedor` / `transicionarPago` con el `tenantId` de su fila, y cada
   suscripción se marca `vencida` con `findOneAndUpdateScoped`. Las sostienen
   `Payment: { estado: 1, expiraEn: 1 }` (HT-PAY-04) y `Subscription: { estado: 1, vigenciaHasta: 1 }`,
   documentados junto al índice. La consulta a Wompi va por referencia, que no contiene el tenant
   (ADR 0022). Test: `reconciliation.isolation.test.ts`.
10. **Barrido de renovación (HU-BILL-04)** — `features/billing/renewal.service.ts:listRenewalCandidates`
   consulta `Subscription.find({ estado: 'activa', renovacionAutomatica: true, vigenciaHasta: { $gt: now, $lte: now + RENEWAL_DAYS_BEFORE } })`
   sin `tenantId`: job `sweep` de la cola `subscription-renewal` (cada hora), cross-tenant por
   naturaleza (el disparador es el paso del tiempo). **Solo proyecta `{ _id, tenantId }`**; cada
   suscripción, sus pagos de renovación, la tarjeta y el perfil fiscal se releen con `*Scoped` y el
   `tenantId` de su fila (también en el job `charge`, que relee y vuelve a decidir), y el cobro usa
   solo la `payment_method` activa de ese mismo tenant. La sostiene
   `Subscription: { estado: 1, vigenciaHasta: 1 }`. La confirmación va por
   `aplicarTransaccionProveedor` (entradas 8 y 9). Test: `renewal.isolation.test.ts`.

11. **Estado de la conexión de WhatsApp (META-05)** — dos lecturas sin `tenantId`, que solo devuelven
   identificadores: `webhook.service.ts:enqueueAccountUpdate` busca **todas** las empresas conectadas a la
   WABA de un evento `account_update` (no trae `phone_number_id` y una WABA puede estar compartida), y
   `channel-connection.service.ts:listConnectedTenantIds` alimenta la revisión diaria (cola
   `channel-connection`). Cada empresa se procesa en su propio job, con su credencial y `*Scoped`. Tests:
   `webhook.account-update.test.ts` + `channel-connection.test.ts`.

### Datos de prueba fuera de las cifras de negocio (HU-IA-08)

Un `Cliente` con `esPrueba` y un `Lead` con `esPrueba` no cuentan en nada que un tenant mire. Toda
consulta de **negocio** (bandeja, reportes, pipeline, conteos por etapa/semáforo, cuota de leads,
segmentos, recordatorios, métricas de plataforma) combina `filtroClientesReales()` o
`filtroLeadsReales()`; en agregaciones con `$lookup`, `matchClientesReales(alias)` tras proyectar
`esPrueba` y `metaUserId`. Esto no es aislamiento entre tenants —la sesión de prueba es del tenant y
del admin que la abrió, y se lee siempre con `*Scoped`— sino higiene de datos: el filtro ya cubre
también los clientes sembrados `demo-`. Test: `sandbox.exclusion.test.ts`.

## 6. El Superadmin (User global)

- El Superadmin es un `User` con `tenantId = null` (global).
- Sus rutas (`/api/admin/*`) usan el pipeline `authenticateJWT → authorize(['superadmin'])`
  **sin** `requireTenant`.
- Puede **crear tenants**, **activar/suspender planes manualmente** y ver métricas agregadas de
  todos los tenants.
- Ningún otro rol puede acceder a rutas cross-tenant.

## 7. Modelos y notas

```ts
tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true }
```

- **Email único global para usuarios de panel:** índice `{ email: 1 } unique` en `users` (cubre a
  todos los usuarios de panel, incluido el superadmin con `tenantId = null`). El login es solo
  `email + password` y el `tenantId` se resuelve del usuario hallado (excepción documentada de
  pre-auth). El índice `{ tenantId: 1, email: 1 }` se conserva **no único**, solo para lookups
  scoped. Decisión aceptada en `docs/adr/0003-login-tenant-resolution.md`.

### Tercera excepción documentada: el token firmado de media (HU-OMNI-06)

`GET /api/media/:id` no lleva `authenticateJWT`. Su credencial es un HMAC-SHA256 en el query
(`?t=<tenantId>.<exp>.<firma>`) firmado con `MEDIA_URL_SECRET`, y de ahí sale el `tenantId`.

Es la tercera —y la más benigna— de las excepciones a "el `tenantId` nace del token": aquí el
tenant **sí** nace de un token, solo que no del JWT. Existe porque el JWT viaja en una cookie
`httpOnly` y en producción el frontend está en Vercel y el API en el droplet: un `<img src>` es una
subpetición cross-site y con `SameSite=lax` la cookie no se envía, así que toda la media daría 401
solo en producción.

**El aislamiento no lo da el token.** Lo da el `findByIdScoped(Message, tenantIdDelToken, id)` que
hay detrás: un token del tenant A contra un mensaje del B devuelve un 404 idéntico al de un id
inexistente, y el adaptador de almacenamiento no llega a invocarse. Probado en
`tests/isolation/media.isolation.test.ts`.

## 8. Tests del invariante (obligatorios)

Prioridad #1 de la suite. Como mínimo:

```ts
// El tenant A no puede leer datos del tenant B
test('findByIdScoped no devuelve documentos de otro tenant', async () => {
  const docB = await createScoped(ClienteModel, tenantB, { telefono: '300...' });
  const result = await findByIdScoped(ClienteModel, tenantA, docB._id).exec();
  expect(result).toBeNull();
});

// createScoped ignora un tenantId inyectado en el body
test('createScoped fuerza el tenant del token sobre el del body', async () => {
  const doc = await createScoped(ClienteModel, tenantA, { tenantId: tenantB, telefono: '301...' });
  expect(doc.tenantId.toString()).toBe(tenantA.toString());
});
```

Cada feature nuevo añade un test que prueba que sus endpoints no filtran datos cross-tenant.

## 9. Checklist de PR (multi-tenancy)

```
[ ] Toda query usa funciones *Scoped del base.repository (sin Model.find/create directos)
[ ] tenantId se obtiene del token (req.user!.tenantId), nunca del body/params
[ ] Modelos nuevos llevan tenantId required + indexado
[ ] No hay rutas tenant-aware sin requireTenant tras authenticateJWT
[ ] Rutas de tenant nuevas llevan requireCurrentSubscription tras requireTenant (o están en la lista de exentas del ADR 0025; lo vigila app.gating-inventory.test.ts)
[ ] Rutas cross-tenant (Superadmin) restringidas con authorize(['superadmin'])
[ ] Test de aislamiento añadido para el nuevo feature
```
