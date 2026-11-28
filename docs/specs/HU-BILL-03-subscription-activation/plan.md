# HU-BILL-03 — Plan técnico

> CÓMO se implementa `spec.md`. Respeta el `CLAUDE.md` raíz (reglas 1–8), `apps/backend/CLAUDE.md`
> (6 archivos, cadena de middlewares), `apps/frontend/CLAUDE.md` (regla 7, shadcn/ui, tokens) y
> `docs/multi-tenancy.md`. Código nuevo en inglés; campos legados en el borde.

## 1. Archivos a crear / tocar

```
packages/shared/src/
└── billing.ts                                   # (sin cambios: PERIODOS_COBRO, MESES_POR_PERIODO_COBRO ya existen)

apps/backend/src/
├── features/billing/
│   ├── billing.types.ts                         # TOCAR: ISubscription += activatedBy/activatedAt; tipos de activación;
│   │                                            #        ITenantSubscriptionResponse/IAttemptStatus += pendingReactivation;
│   │                                            #        IAdminSubscriptionResponse
│   ├── subscription.model.ts                    # TOCAR: activatedBy (ObjectId ref User, null), activatedAt (Date, null)
│   ├── subscription.validity.ts                 # NUEVO: computeValidity + addCalendarMonthsUtc (puras)
│   ├── subscription.validity.test.ts            # NUEVO
│   ├── subscription.service.ts                  # TOCAR: activateSubscriptionFromPayment, activateSubscriptionManually,
│   │                                            #        writeSubscriptionActivation (interna, CAS + upsert)
│   ├── subscription.service.test.ts             # TOCAR: casos de activación, idempotencia, aislamiento
│   ├── billing.mappers.ts                       # TOCAR: toAdminSubscriptionResponse; toAttemptStatus(…, pendingReactivation)
│   ├── payment.service.ts                       # TOCAR: transicionarPago acepta { session } opcional
│   ├── payment.aplicacion.ts                    # TOCAR: rama APROBADO en transacción + activación + marcador HU-BILL-07
│   ├── payment.aplicacion.test.ts               # TOCAR: activación, atomicidad, concurrencia, otros destinos
│   ├── billing-subscription.service.ts          # TOCAR: getTenantSubscription += pendingReactivation (sin activatedBy)
│   ├── billing-attempt.service.ts               # TOCAR: getAttemptStatus += pendingReactivation
│   ├── billing.routes.test.ts                   # TOCAR: pendingReactivation en /subscription y /attempts/:reference
│   └── billing.isolation.test.ts                # TOCAR: aprobar A no toca B; manual A no toca B
└── features/tenant/
    ├── tenant.types.ts                          # TOCAR: AssignPlanDTO { planId, period }; IAssignPlanResponse
    ├── tenant.validation.ts                     # TOCAR: assignPlanSchema body { planId, period } .strict()
    │                                            #        updateTenantSchema sin planId y .strict()
    ├── tenant.service.ts                        # TOCAR: buildPlanAssignment / writePlanAssignment / promoteTrialTenant /
    │                                            #        getTenantStatus; assignPlanToTenant reescrito sobre ellas
    ├── tenant.controller.ts                     # TOCAR: assignPlanToTenantController → activateSubscriptionManually
    ├── tenant.routes.ts                         # sin cambios de cadena
    ├── tenant.routes.test.ts                    # TOCAR: 400 sin period, 200 periodo sin precio, 401/403/404
    └── tenant.service.test.ts                   # TOCAR: promoteTrialTenant, writePlanAssignment con planVersion del pago

apps/frontend/src/
├── api/admin-tenants.ts                         # TOCAR: assignTenantPlan(id, { planId, period }) → IAssignPlanResponse
├── features/admin-tenants/
│   ├── types/api.ts | domain.ts                 # TOCAR: AssignPlanPayload, IAssignPlanResponse, IAdminSubscription
│   ├── components/AssignPlanForm.tsx            # NUEVO: Select (plan) + PeriodToggle (4) + Button + resultado
│   ├── components/TenantUsagePanel.tsx          # TOCAR: quita el <select> auto-submit; monta AssignPlanForm
│   ├── components/TenantForm.tsx                # TOCAR: quitar el selector de plan al EDITAR (el alta lo conserva)
│   └── pages/AdminTenantsPage.test.tsx          # TOCAR: flujo de asignación con periodo
└── features/billing/
    ├── types/index.ts                           # TOCAR: ISubscription += origen, pendingReactivation; IAttemptStatus += pendingReactivation
    ├── components/PendingReactivationNotice.tsx # NUEVO: Alert shadcn con la nota de D5
    ├── components/SubscriptionSummaryCard.tsx   # TOCAR: monta la nota
    ├── pages/BillingReturnPage.tsx              # TOCAR: copy de APROBADO + nota
    └── billing.test.tsx                         # TOCAR: nota en billing y retorno; copy de aprobado

docs/
├── data-model.md                                # TOCAR: subscriptions (activatedBy, activatedAt, periodo con mensual)
├── domain.md                                    # TOCAR: Vigencia (1/3/6/12 meses, calendario UTC, D5)
└── api-contract.md                              # TOCAR si lista PATCH /tenants/:id/plan o /billing/*
```

Ningún modelo nuevo, ninguna colección nueva, ningún índice nuevo, ninguna cola nueva.

## 2. Contratos

### 2.1 Tipos (`billing.types.ts`)

```ts
// Legacy fields stay as-is (rule 8). New fields in English.
export interface ISubscription {
  // …existing fields…
  /** Superadmin userId for manual activations; null for payment activations. */
  activatedBy: Types.ObjectId | null;
  activatedAt: Date | null;
}

export type ActivationOrigin = OrigenSuscripcion; // 'pago' | 'manual' (legacy values)

/** Snapshot of the current subscription that the validity rule needs. */
export interface IValiditySnapshot {
  estado: EstadoSuscripcion;
  vigenciaDesde: Date | null;
  vigenciaHasta: Date | null;
}

export interface IValidity {
  vigenciaDesde: Date;
  vigenciaHasta: Date;
}

export type ActivationOutcome = 'activated' | 'already_applied';

export interface IActivationResult {
  outcome: ActivationOutcome;
  subscription: IAdminSubscriptionResponse;
  /** Tenant status after the activation ('suspendido' is never lifted, D5). */
  tenantStatus: EstadoTenant;
}

export interface IAdminSubscriptionResponse extends ISubscriptionResponse {
  activatedBy: string | null;
  activatedAt: string | null;
}

export interface ITenantSubscriptionResponse extends ISubscriptionResponse {
  planName: string | null;
  /** D5: tenant suspended + subscription active from a payment → contact note. */
  pendingReactivation: boolean;
}

export interface IAttemptStatus {
  // …existing fields…
  /** D5: payment APROBADO + tenant suspended → contact note. */
  pendingReactivation: boolean;
}

export interface ActivationOptions {
  session: ClientSession;
  /** Built OUTSIDE the transaction by the caller (see 2.5 and 2.6). */
  assignment: IPlanAssignment;
  now?: Date; // injectable for tests
}
```

`ISubscriptionResponse` **no** cambia (el admin del tenant no ve `activatedBy`, CA 14).

### 2.2 Función pura (`subscription.validity.ts`)

```ts
export function addCalendarMonthsUtc(from: Date, months: number): Date;
export function computeValidity(
  current: IValiditySnapshot | null,
  period: PeriodoCobro,
  now: Date,
): IValidity;
```

- `addCalendarMonthsUtc`: suma meses con `getUTCFullYear/getUTCMonth`, recorta el día al último
  del mes destino (`Math.min(day, daysInMonthUtc(y, m))`) y conserva hora/min/s/ms UTC. Sin
  librerías nuevas.
- `computeValidity`: `extend = current?.estado === 'activa' && current.vigenciaHasta !== null &&
  current.vigenciaHasta > now`. Si `extend`: `{ vigenciaDesde: current.vigenciaDesde ?? now,
  vigenciaHasta: add(current.vigenciaHasta, N) }`; si no: `{ vigenciaDesde: now, vigenciaHasta:
  add(now, N) }`. `N = MESES_POR_PERIODO_COBRO[period]`.
- Al extender se **conserva** `vigenciaDesde` (la vigencia es el intervalo continuo cubierto; poner
  la fecha futura dejaría un hueco aparente hasta ella).

### 2.3 Dominio (`subscription.service.ts`)

```ts
export async function activateSubscriptionFromPayment(
  tenantId: string,
  paymentId: string,
  options: ActivationOptions,
): Promise<IActivationResult>;

export async function activateSubscriptionManually(
  tenantId: string,
  planId: string,
  period: PeriodoCobro,
  actorId: string,
): Promise<IActivationResult>;
```

**`activateSubscriptionFromPayment`** (siempre dentro de la sesión que le pasa
`aplicarTransaccionProveedor`):

1. `findByIdScoped(Payment, tenantId, paymentId).session(session)`; si no existe → `AppError(404)`;
   si `estado !== 'APROBADO'` → `AppError('El pago no está aprobado', 409)` (defensa: solo se llama
   tras la transición).
2. `findOneScoped(Subscription, tenantId).session(session).lean()`. Si `ultimoPagoId === paymentId`
   → `already_applied` (sin escribir; devuelve la suscripción y el estado del tenant).
3. `computeValidity(snapshot, payment.periodo, now)`.
4. `writeSubscriptionActivation(tenantId, snapshot, $set, { session, paymentId })` (ver 2.4) con
   `estado: 'activa'`, `planId`, `planVersion` y `periodo` **del pago**, `vigenciaDesde`,
   `vigenciaHasta`, `origen: 'pago'`, `ultimoPagoId: paymentId`, `activatedBy: null`,
   `activatedAt: now`.
5. `writePlanAssignment(tenantId, assignment, { session })` con la asignación ya construida fuera
   de la transacción (ver 2.5) y `planContratadoVersion = payment.planVersion`.
6. `promoteTrialTenant(tenantId, { session })` → devuelve el estado final del tenant.
7. Log `info` `billing: subscription activated` con `{ tenantId, paymentId, origin: 'pago' }`; si
   el tenant está `suspendido`, log `warn` `billing: payment approved on a suspended tenant` con los
   mismos campos (sin PII), para que el superadmin lo vea.

**`activateSubscriptionManually`** (abre su propia transacción con `mongoose.startSession()` +
`withTransaction`, como `createTenant`):

1. Fuera de la transacción: `buildPlanAssignment(planId, { requireActive: true })` (lanza 409 `Plan
   no disponible.` si el plan no existe o no está activo; construye la fotografía financiera
   best-effort). Comprueba que el tenant exista (`Tenant.findById(tenantId).select('_id')`) → 404
   `Empresa no encontrada.`. **No** mira `plan.precios[period]` (D4: no es un cobro).
2. En la transacción: lee la suscripción, `computeValidity`, `writeSubscriptionActivation` con
   `estado: 'activa'`, `planId`, `planVersion = plan.numeroVersion ?? 1`, `periodo: period`,
   vigencia, `origen: 'manual'`, `activatedBy: actorId`, `activatedAt: now`; **sin** tocar
   `ultimoPagoId`. Luego `writePlanAssignment` y `promoteTrialTenant`.
3. Log `info` con `{ tenantId, origin: 'manual', actorId }`.

### 2.4 Escritura condicional (`writeSubscriptionActivation`, interna)

Compare-and-set sobre la instantánea leída, con upsert para la lectura perezosa (sin documento =
`sin_plan`):

```ts
// snapshot === null → no document yet (lazy read): the upsert creates it.
// snapshot !== null → CAS on what was read; for a payment, also ultimoPagoId ≠ paymentId (D2).
const filter: FilterQuery<ISubscription> =
  snapshot === null
    ? {}
    : {
        estado: snapshot.estado,
        vigenciaHasta: snapshot.vigenciaHasta,
        ultimoPagoId: snapshot.ultimoPagoId, // already ≠ paymentId (checked in step 2)
      };
findOneAndUpdateScoped(Subscription, tenantId, filter, { $set }, {
  new: true,
  upsert: snapshot === null,
  session,
});
```

- Gana uno: si el filtro no casa (otro proceso escribió entre la lectura y la escritura), devuelve
  `null`; si el upsert choca con el índice único `{ tenantId: 1 }`, Mongo lanza E11000. En ambos
  casos se **relee y reintenta** (máx. 3). Si en la relectura `ultimoPagoId === paymentId` →
  `already_applied`. Agotados los intentos → `AppError('La suscripción cambió mientras se activaba;
  intenta de nuevo.', 409)`.
- Dentro de una transacción multi-documento, un conflicto concurrente aparece como `WriteConflict`
  (`TransientTransactionError`) y `withTransaction` reintenta todo el callback: el reintento lee el
  pago ya `APROBADO`, `transicionarPago` devuelve `sin_cambio` y no se activa otra vez. El CAS es el
  segundo cinturón (y el que protege la activación manual frente a un pago simultáneo).
- `tenantId` siempre por `findOneAndUpdateScoped`: el upsert lo hereda del filtro scoped.

### 2.5 Tenant (`tenant.service.ts`, reutiliza HU-SAAS-02)

`assignPlanToTenant` se parte en dos piezas reutilizables; su comportamiento observable de
HU-SAAS-02 (fotografía best-effort, versión, fecha) se conserva:

```ts
export interface IPlanAssignment {
  planId: string;
  planVersion: number;
  fotografiaFinancieraContratada: IFotografiaFinanciera | null;
}

/** Reads (no writes): plan + financial snapshot. Run OUTSIDE transactions (TRM/settings reads). */
export async function buildPlanAssignment(
  planId: string,
  options: { requireActive: boolean; planVersion?: number },
): Promise<IPlanAssignment>;

/** Writes Tenant.planId, planContratadoVersion, fechaContratacion and the snapshot (if any). */
export async function writePlanAssignment(
  tenantId: string,
  assignment: IPlanAssignment,
  options: { session?: ClientSession },
): Promise<void>;

/** D5: 'prueba' → 'activo' with a conditional write; never touches 'activo' or 'suspendido'. */
export async function promoteTrialTenant(
  tenantId: string,
  options: { session?: ClientSession },
): Promise<EstadoTenant>;

/** Tenant status of the token's tenant (for pendingReactivation). */
export async function getTenantStatus(tenantId: string): Promise<EstadoTenant>;

/** Kept for compatibility; now built on the two pieces above. */
export async function assignPlanToTenant(id: string, planId: string): Promise<ITenantResponse>;
```

- `buildPlanAssignment` con `requireActive: false` (pago): si el plan ya no está activo se asigna
  igual (se cobró cuando lo estaba); si el documento del plan no existe, devuelve la asignación sin
  fotografía. Con `planVersion` explícita (la del pago) no se usa `plan.numeroVersion`.
- `promoteTrialTenant`: `Tenant.findOneAndUpdate({ _id: tenantId, estado: 'prueba' }, { $set: {
  estado: 'activo' } }, { new: true, session })`; si no casa, lee el estado actual. `Tenant` no lleva
  `tenantId` (el documento ES el tenant): mismo patrón documentado en `getReminderConfig`; el
  `tenantId` llega del token (manual: del `:id` de la ruta superadmin, excepción ya existente) o
  resuelto por referencia (pago, ADR 0022). No es una excepción nueva.
- Si nadie más usa `assignPlanToTenant` tras el cambio del controller, se puede eliminar; si se
  conserva, queda con sus tests de HU-SAAS-02 en verde.

### 2.6 Enganche (`payment.aplicacion.ts`)

Sustituye la llamada directa a `transicionarPago` **solo** cuando `tx.estado === 'APROBADO'`:

```ts
if (tx.estado === 'APROBADO') {
  // Built outside the transaction: TRM and settings reads must not run inside it.
  const assignment = await buildPlanAssignment(pago.planId, {
    requireActive: false,
    planVersion: pago.planVersion,
  });
  const session = await mongoose.startSession();
  try {
    let outcome: AplicarTransaccionResult | undefined;
    await session.withTransaction(async () => {
      const t = await transicionarPago(tenantId, paymentId, 'APROBADO', ctx, { session });
      if (t.resultado !== 'aplicada') { outcome = mapNotApplied(t); return; }
      const activation = await activateSubscriptionFromPayment(tenantId, paymentId, { session, assignment });
      // HU-BILL-07: create the `pending_issue` invoice here, in this same session,
      // only when activation.outcome === 'activated' (manual activations never invoice).
      outcome = resultado('aplicado', t.pago.estado);
    });
    return outcome!;
  } finally {
    await session.endSession();
  }
}
// other terminal destinations: unchanged (no transaction, no activation)
```

- `ActivationOptions` gana `assignment: IPlanAssignment` (construida antes) para que la transacción
  solo escriba. El `outcome!` se sustituye por una comprobación explícita (sin `any` ni `!` si el
  lint lo prohíbe).
- `transicionarPago(…, options?: { session?: ClientSession })`: pasa `session` a
  `findOneAndUpdateScoped` y a la relectura `findByIdScoped(...).session(session)`. Firma
  retrocompatible; los demás callers no cambian.
- El `esDuplicado(providerTransactionId)` → 409 de `transicionarPago` sigue igual: aborta la
  transacción y sube.
- Si la activación lanza, `withTransaction` aborta: el pago vuelve a `PENDIENTE` (nunca se
  confirmó) y el error sube. En el worker de eventos el job falla y BullMQ reintenta; en
  `getAttemptStatus` el `try/catch` existente lo registra y devuelve el estado guardado
  (`PENDIENTE`), y el siguiente polling vuelve a intentarlo. CA 5.

### 2.7 Validación (`tenant.validation.ts`)

```ts
export const assignPlanSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ planId: objectIdSchema, period: z.enum(PERIODOS_COBRO) }).strict(),
});
```

**Decidido por Johan (opción a):** `updateTenantSchema.body` pierde `planId` y se marca
`.strict()`, para que un cliente viejo que lo envíe reciba 400 en vez de que Zod lo descarte en
silencio y crea que cambió el plan. `UpdateTenantDTO` pierde `planId`; `updateTenant` no cambia de
lógica (ya no le llega). `createTenantSchema` no cambia.

### 2.8 Endpoint

```
PATCH /api/admin/tenants/:id/plan        (cadena superadmin sin requireTenant, ya existente)
  authenticateJWT → authorize(['superadmin']) → validate(assignPlanSchema) → asyncHandler(assignPlanToTenantController)

Body:     { "planId": "<ObjectId>", "period": "mensual" | "trimestral" | "semestral" | "anual" }
200:      ITenantResponse & { subscription: IAdminSubscriptionResponse }
400:      sin period / period inválido / claves extra / id inválido
401 / 403: sin token / rol ≠ superadmin
404:      "Empresa no encontrada."
409:      "Plan no disponible." · "La suscripción cambió mientras se activaba; intenta de nuevo."
```

Controller (delgado): `const { id } = req.params; const { planId, period } = req.body as
AssignPlanDTO; const activation = await activateSubscriptionManually(id, planId, period,
req.user!.sub); const tenant = await getTenantById(id) /* o mapTenantToResponse del write */;
res.json({ ...tenant, subscription: activation.subscription });`. Si no existe una lectura del
tenant por id, se añade `getTenantById(id): Promise<ITenantResponse>` en `tenant.service.ts`.

`GET /api/billing/subscription` y `GET /api/billing/attempts/:reference`: sin cambios de cadena;
solo ganan `pendingReactivation` (servicios: `getTenantStatus(tenantId)` con el `tenantId` del
token).

- `pendingReactivation` en suscripción: `tenantStatus === 'suspendido' && estado === 'activa' &&
  origen === 'pago'`.
- `pendingReactivation` en intento: `tenantStatus === 'suspendido' && status === 'APROBADO'`.

### 2.9 Frontend

- `assignTenantPlan(id: string, payload: AssignPlanPayload): Promise<IAssignPlanResponse>` con
  `payload = { planId, period }` (ruta sin `/api`, `apiClient` único).
- **`AssignPlanForm`** (dentro de `TenantUsagePanel`, que ya vive en el `Dialog` de edición):
  - `Select` de shadcn (planes activos, sin "Sin plan": quitar un plan no es parte de esta spec),
    `PeriodToggle` de `features/billing` con `available = PERIODOS_COBRO` (los cuatro), ambos sin
    valor inicial; `Button` "Activar plan" deshabilitado hasta tener los dos y durante el envío
    (estado pending con spinner, sin saltos de layout).
  - Texto de ayuda: «Si la suscripción está vigente, el periodo se suma a la vigencia actual.»
  - Éxito: línea con «Vigente del {vigenciaDesde} al {vigenciaHasta}» (`formatDate` de billing) +
    toast (`sonner`); invalida `['tenant-usage', id]` y `['admin-tenants']`. Error: mensaje del
    `AppError` en `text-destructive`.
  - Quitar el `<select>` nativo con auto-submit (cambiaba el plan sin confirmar: con vigencia, un
    cambio accidental suma meses).
- **`TenantForm`** (modo edición): se quitan el selector de plan y el texto «También puedes
  cambiar el plan desde el panel de consumo»; `UpdateTenantPayload` pierde `planId`. En modo alta
  (`CreateTenantPayload`) el selector se conserva.
- **`PendingReactivationNotice`**: `Alert` de shadcn (variante informativa con tokens semánticos;
  si hace falta una variante `warning`, se añade en `alert.tsx` como variante propia) con el texto
  exacto «Tu pago fue recibido. Ponte en contacto con SofiApp para la activación de tu cuenta».
  Se monta en `SubscriptionSummaryCard` (debajo de la línea de suscripción) y en
  `BillingReturnPage` (bajo el texto de estado cuando `APROBADO`).
- `BillingReturnPage`, `APROBADO`: texto «Tu plan ya está activo.» cuando `!pendingReactivation`;
  con `pendingReactivation`, título «Pago recibido» y la nota.
- Tipos del frontend: `ISubscription` += `origen`, `pendingReactivation`; `IAttemptStatus` +=
  `pendingReactivation`; `IAssignPlanResponse`, `IAdminSubscription` en `admin-tenants/types`.
- Regla 7: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`
  **antes** de escribir `AssignPlanForm`, `PendingReactivationNotice` y los retoques; light y dark,
  cero colores arbitrarios (el panel actual usa `bg-amber-500`/`text-amber-*`: lo que se toque se
  pasa a tokens `warning`).

## 3. Notas

- **Por qué una transacción.** Sin ella, una caída entre `transicionarPago` (pago `APROBADO`,
  terminal e inmutable) y la escritura de la suscripción dejaría el dinero cobrado sin activación,
  y ningún reintento la recuperaría: el reintento ve el pago terminal (`sin_cambio`) y, por D1, solo
  se activa cuando la transición se aplica. El repositorio ya usa transacciones (`createTenant`,
  `deleteTenant`), Atlas es replica set y los tests corren en `MongoMemoryReplSet`.
- **Por qué `ultimoPagoId` sigue siendo necesario.** La transacción garantiza "una transición, una
  activación"; `ultimoPagoId` protege una llamada directa repetida (y lo que HT-PAY-03 añada) de
  sumar dos periodos. Solo cubre el último pago; no se re-aplican pagos viejos (no hay camino que
  lo haga).
- **Planes y precios.** La activación por pago usa el snapshot del pago (`planId`, `planVersion`,
  `periodo`); nunca recalcula el precio. La fotografía financiera del tenant sigue la regla de
  HU-SAAS-02 (USD + TRM vigente, best-effort).
- **Activación manual y tenant `prueba`.** La manual aplica la misma regla de estado que el pago:
  `prueba → activo`, nunca levanta `suspendido` (el superadmin usa su switch de estado si quiere
  reactivar).
- **`origen` y `ultimoPagoId` en la manual.** `origen` pasa a `'manual'`; `ultimoPagoId` se
  conserva para que un pago posterior siga siendo idempotente contra su propio id.
- **Logs.** Solo ids (`tenantId`, `paymentId`, `actorId`) y `origin`; nunca datos fiscales ni del
  pagador.
- **HT-PAY-03.** La conciliación llamará a `aplicarTransaccionProveedor(..., 'conciliacion')` y
  heredará transacción y activación. Marcar `vencida` (CAS `estado: 'activa', vigenciaHasta < now`)
  es suyo; `computeValidity` ya trata `activa` con la vigencia pasada como "desde ahora", así que no
  depende de que el barrido haya corrido.
- **HU-BILL-07.** Marcador en `payment.aplicacion.ts`, dentro de la sesión y solo con
  `outcome === 'activated'`.

## 4. Verificación

```
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint
```

Más el checklist de PR de `docs/multi-tenancy.md` §9. Sin verificación visual con Playwright (la
hace Johan).

| CA | Dónde se cubre |
|---|---|
| 1 | 2.2 · `subscription.validity.test.ts` |
| 2, 3, 6, 7, 9 | 2.3, 2.4, 2.5 · `subscription.service.test.ts`, `payment.aplicacion.test.ts` |
| 4, 5, 10 | 2.4, 2.6 · `payment.aplicacion.test.ts` |
| 8, 14 | 2.3, 2.5, 2.8 · `billing.routes.test.ts`, `subscription.service.test.ts` |
| 11, 12, 13 | 2.7, 2.8 · `tenant.routes.test.ts` |
| 15, 16 | 2.9 · `AdminTenantsPage.test.tsx`, `billing.test.tsx` |
| 17 | 2.7, 2.9 · `tenant.routes.test.ts`, `AdminTenantsPage.test.tsx` |
| 18 | 2.3, 2.4 · `billing.isolation.test.ts` |
| 19 | §4 |
