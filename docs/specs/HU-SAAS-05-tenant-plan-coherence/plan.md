# HU-SAAS-05 — Plan técnico

> El CÓMO de `spec.md`. Manda el `CLAUDE.md` raíz (reglas 1–8), `apps/backend/CLAUDE.md` (6 archivos,
> cadena de middlewares superadmin sin `requireTenant`), `apps/frontend/CLAUDE.md` (regla 7, shadcn,
> tokens, apiClient sin `/api`) y `docs/multi-tenancy.md`. Código nuevo en inglés; campos legados en el
> borde. Rama `feat/HU-SAAS-05`, apilada sobre `feat/DSN-05`.

## 1. Archivos a crear / tocar

```
apps/backend/src/
├── features/billing/
│   ├── billing.types.ts                      # TOCAR: ISubscription += planChangedBy/planChangedAt;
│   │                                         #        IAdminSubscriptionResponse += planChangedBy/planChangedAt;
│   │                                         #        IManualActivationInput; IPlanChangeResult
│   ├── subscription.model.ts                 # TOCAR: planChangedBy (ObjectId ref User, default null), planChangedAt (Date, default null)
│   ├── billing.mappers.ts                    # TOCAR: toAdminSubscriptionResponse += planChangedBy/At;
│   │                                         #        ADMIN_SUBSCRIPTION_NONE (sin_plan con auditoría en null)
│   ├── subscription.service.ts               # TOCAR: applyManualActivation (núcleo con session);
│   │                                         #        activateSubscriptionManually reescrita sobre ella (sin cambio observable);
│   │                                         #        changeSubscriptionPlan; getAdminSubscription
│   ├── subscription.service.test.ts          # TOCAR: changeSubscriptionPlan, getAdminSubscription, applyManualActivation
│   ├── billing.routes.test.ts                # TOCAR: /api/billing/subscription sin planChangedBy
│   └── billing.isolation.test.ts             # TOCAR: cambiar plan de A no toca B; GET subscription de A
└── features/tenant/
    ├── tenant.types.ts                       # TOCAR: CreateTenantDTO.plan?; ICreateTenantResponse; ChangePlanDTO;
    │                                         #        IChangePlanResponse (= IAssignPlanResponse)
    ├── tenant.validation.ts                  # TOCAR: createTenantSchema (plan?, .strict()); changePlanSchema
    ├── tenant.service.ts                     # TOCAR: se retira createTenant (se mueve); el resto igual
    ├── tenant-create.service.ts              # NUEVO: createTenant(dto, actorId) con activación en la misma transacción
    ├── tenant.controller.ts                  # TOCAR: createTenantController (actorId); changeTenantPlanController;
    │                                         #        getTenantSubscriptionController
    ├── tenant.routes.ts                      # TOCAR: PATCH /:id/plan/change; GET /:id/subscription
    ├── tenant.service.test.ts                # TOCAR: import de createTenant desde tenant-create.service; casos con plan
    ├── tenant.delete.test.ts                 # TOCAR: solo el import de createTenant
    └── tenant.routes.test.ts                 # TOCAR: alta (400/201/409), change (200/409/404/400/401/403), GET subscription

apps/frontend/src/
├── api/admin-tenants.ts                      # TOCAR: createAdminTenant → ICreateTenantResponse;
│                                             #        getTenantSubscription(id); changeTenantPlan(id, payload)
├── components/billing/
│   ├── PlanPeriodPicker.tsx                  # NUEVO: RadioGroup + PlanCard selectable, periodo por card, «Sin plan» opcional
│   ├── PlanPeriodPicker.test.tsx             # NUEVO
│   ├── plan-card.restrict.ts                 # NUEVO: restrictToPeriod(card, period) (para «Cambiar plan»)
│   └── index.ts                              # TOCAR: exporta PlanPeriodPicker, PlanPeriodSelection, restrictToPeriod
├── features/admin-tenants/
│   ├── types/api.ts                          # TOCAR: CreateTenantPayload.plan? (sin planId); ICreateTenantResponse;
│   │                                         #        ChangePlanPayload; IChangePlanResponse
│   ├── types/domain.ts                       # TOCAR: IAdminSubscription += planVersion, planChangedBy, planChangedAt
│   ├── hooks/useTenantSubscription.ts        # NUEVO: useQuery(['admin-tenant-subscription', id])
│   ├── components/TenantForm.tsx             # TOCAR: PlanPeriodPicker en el alta (fuera el <select> nativo)
│   ├── components/AssignPlanForm.tsx         # REESCRIBIR: «Activar o renovar» con PlanPeriodPicker + vigencia actual/resultante
│   ├── components/ChangePlanDialog.tsx       # NUEVO: diálogo en dos pasos (elegir → confirmar)
│   ├── components/SubscriptionSummary.tsx    # NUEVO: línea de plan · periodo · vigencia (la usan AssignPlanForm y ChangePlanDialog)
│   ├── components/TenantUsagePanel.tsx       # TOCAR: recibe IPlan[]; monta SubscriptionSummary, AssignPlanForm y ChangePlanDialog
│   ├── pages/AdminTenantsPage.tsx            # TOCAR: pasa IPlan[] activos; toast con vigencia; mensaje del backend; ancho del Dialog
│   ├── components/TenantForm.test.tsx        # NUEVO
│   ├── components/ChangePlanDialog.test.tsx  # NUEVO
│   └── pages/AdminTenantsPage.test.tsx       # TOCAR: activar con cards; flujo de alta con plan

docs/
└── api-contract.md                           # TOCAR: POST /api/admin/tenants (plan), /:id/plan/change, /:id/subscription
```

`docs/data-model.md` y `docs/domain.md` ya los actualizó el ADR 0024 (`planChangedBy/At`, glosario
«Cambiar plan»): solo se revisa que coincidan. Sin colecciones, índices ni colas nuevas. No se tocan
`PlanCard`, `FeaturedGlow` ni los adaptadores de DSN-05. `PeriodToggle` y `PlanOptionCard` siguen
vivos (los usa `/settings/billing` hasta HU-BILL-08); `AssignPlanForm` deja de importar
`PeriodToggle`.

## 2. Contratos

### 2.1 Tipos (`billing.types.ts`)

```ts
export interface ISubscription {
  // …existing fields…
  /** Superadmin of the last «Cambiar plan» (ADR 0024 §4). */
  planChangedBy: Types.ObjectId | null;
  planChangedAt: Date | null;
}

export interface IAdminSubscriptionResponse extends ISubscriptionResponse {
  activatedBy: string | null;
  activatedAt: string | null;
  planChangedBy: string | null;
  planChangedAt: string | null;
}

/** Input of the manual-activation core; `assignment` is built OUTSIDE the transaction. */
export interface IManualActivationInput {
  planId: string;
  period: PeriodoCobro;
  actorId: string;
  assignment: IPlanAssignment;
  now: Date;
}
```

`ISubscriptionResponse` **no** cambia: el usuario de la empresa no ve la auditoría (CA 11).

### 2.2 Modelo (`subscription.model.ts`)

```ts
planChangedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
planChangedAt: { type: Date, default: null },
```

Aditivo: los documentos existentes leen `undefined` → el mapper lo pasa a `null`.

### 2.3 Dominio (`subscription.service.ts`)

```ts
/** Manual-activation core. Runs inside the caller's session; no reads of TRM/settings here. */
export async function applyManualActivation(
  tenantId: string,
  input: IManualActivationInput,
  session: ClientSession,
): Promise<IActivationResult>;

/** Unchanged contract (HU-BILL-03). Now: checks + buildPlanAssignment, own transaction, applyManualActivation. */
export async function activateSubscriptionManually(
  tenantId: string,
  planId: string,
  period: PeriodoCobro,
  actorId: string,
): Promise<IActivationResult>;

/** «Cambiar plan» (D7, ADR 0024 §4). */
export async function changeSubscriptionPlan(
  tenantId: string,
  planId: string,
  actorId: string,
): Promise<IAdminSubscriptionResponse>;

/** Superadmin read for the panel; lazy (no document → sin_plan, no write). */
export async function getAdminSubscription(tenantId: string): Promise<IAdminSubscriptionResponse>;
```

**`applyManualActivation`** = el cuerpo actual del callback de `activateSubscriptionManually`
(`writeSubscriptionActivation` con `estado: 'activa'`, `planId`, `planVersion =
assignment.planVersion`, `periodo`, `computeValidity(current, period, now)`, `origen: 'manual'`,
`activatedBy`, `activatedAt: now`; luego `writePlanAssignment` y `promoteTrialTenant`). Las nuevas
claves de auditoría de cambio **no** se tocan al activar (se conservan las del último cambio).
`activateSubscriptionManually` conserva su orden: `getTenantStatus` (404) →
`buildPlanAssignment({ requireActive: true })` (409) → transacción → log `info`.

**`changeSubscriptionPlan`:**

1. Fuera de transacción: `getTenantStatus(tenantId)` (404 «Empresa no encontrada.») y
   `buildPlanAssignment(planId, { requireActive: true })` (409 «Plan no disponible.»). La fotografía
   financiera se construye aquí (lecturas de TRM fuera de la transacción).
2. `mongoose.startSession()` + `withTransaction`, hasta 3 intentos de CAS:
   - `findOneScoped(Subscription, tenantId).session(session).lean()`.
   - Sin documento o `estado === 'sin_plan'` → `AppError('La empresa no tiene un plan activo.
     Actívalo primero.', 409)`.
   - `current.planId?.toString() === planId` → `AppError('La empresa ya tiene ese plan.', 409)`.
   - `findOneAndUpdateScoped(Subscription, tenantId, { estado: current.estado, vigenciaHasta:
     current.vigenciaHasta, ultimoPagoId: current.ultimoPagoId, planId: current.planId }, { $set: {
     planId, planVersion: assignment.planVersion, planChangedBy: actorId, planChangedAt: now } }, {
     new: true, session })`. Si devuelve `null` (alguien escribió entre lectura y escritura), se
     relee y reintenta; agotados → `AppError('La suscripción cambió mientras se cambiaba el plan;
     intenta de nuevo.', 409)`. Nunca `upsert`.
   - `writePlanAssignment(tenantId, assignment, { session })`. **Sin** `promoteTrialTenant`.
3. Log `info` `billing: subscription plan changed` con `{ tenantId, actorId, planId }` (solo ids).
4. Devuelve `toAdminSubscriptionResponse(written)`.

El `$set` lista solo esas cuatro claves: periodo, vigencia, estado, origen, `ultimoPagoId` y
`activated*` quedan como estaban por construcción (CA 7). Dentro de la transacción, un pago
simultáneo aparece como `WriteConflict` y `withTransaction` reintenta todo el callback; el CAS es el
segundo cinturón (CA 9). `vencida` se admite: cambia el plan y sigue `vencida`.

**`getAdminSubscription`:** `getTenantStatus(tenantId)` (404), luego `findOneScoped(...).lean()`;
sin documento devuelve `ADMIN_SUBSCRIPTION_NONE` (`SUSCRIPCION_SIN_PLAN` + las cuatro claves de
auditoría en `null`). Nunca escribe.

### 2.4 Alta (`tenant-create.service.ts`)

`createTenant` se mueve aquí desde `tenant.service.ts` porque ahora importa de
`billing/subscription.service.ts`, que a su vez importa de `tenant/tenant.service.ts`: dejarlo donde
estaba crearía un ciclo `tenant.service ↔ subscription.service`. `tenant.service.ts` no lo
re-exporta (eso reabriría el ciclo); el controller y los tests lo importan del módulo nuevo.

```ts
export async function createTenant(
  dto: CreateTenantDTO,
  actorId: string,
): Promise<ICreateTenantResponse>;
```

1. Slug duplicado → 409 (igual que hoy).
2. Si `dto.plan`: `assignment = await buildPlanAssignment(dto.plan.planId, { requireActive: true })`
   **antes** de abrir la transacción (409 «Plan no disponible.» sin escribir nada). `now = new Date()`.
3. `withTransaction`:
   1. `Tenant.create([{ nombre, slug, nit, contacto, estado: 'prueba' }], { session })` — **sin**
      `planId`.
   2. Si `dto.plan`: `activation = await applyManualActivation(tenantId, { planId, period, actorId,
      assignment, now }, session)`. Escribe la suscripción (upsert: no hay documento previo), el
      `planId`/versión/fotografía del tenant y lo promueve a `activo`.
   3. Si `dto.adminUser`: `assertWithinQuota(…, 'usuarios', session)` y `'administradores'` (ahora ven
      el plan recién escrito en la misma sesión), `createScoped(UserModel, …)` como hoy.
4. Siembras fuera de la transacción, como hoy.
5. Respuesta: `{ ...(await getTenantById(tenantId)), subscription: activation?.subscription ?? null }`
   — se relee el tenant para devolver `planId`, `estado: 'activo'` y la fotografía ya escritos.
6. Log `info` `tenant: created` con `{ tenantId, withPlan: boolean, actorId }`.

Si cualquier paso del callback lanza, `withTransaction` aborta: ni tenant, ni suscripción, ni
usuario (CA 4, 5).

### 2.5 Validación (`tenant.validation.ts`)

```ts
const planSelectionSchema = z
  .object({ planId: objectIdSchema, period: z.enum(PERIODOS_COBRO) })
  .strict();

export const createTenantSchema = z.object({
  body: z
    .object({
      nombre: …, slug: …, nit: …, contacto: …,      // unchanged
      plan: planSelectionSchema.optional(),          // replaces planId (D6)
      adminUser: …,                                  // unchanged
    })
    .strict(), // a stray top-level planId is a 400, never silently dropped
});

export const changePlanSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ planId: objectIdSchema }).strict(),
});
```

`GET /:id/subscription` reutiliza `tenantIdParamSchema`. `assignPlanSchema` no cambia.

### 2.6 Tipos del tenant (`tenant.types.ts`)

```ts
export interface PlanSelectionDTO { planId: string; period: PeriodoCobro }
export interface CreateTenantDTO {
  nombre: string; slug: string; nit?: string;
  contacto: { email: string; telefono: string };
  plan?: PlanSelectionDTO;          // replaces planId
  adminUser?: IAdminUserDTO;
}
export type ICreateTenantResponse = ITenantResponse & { subscription: IAdminSubscriptionResponse | null };
export interface ChangePlanDTO { planId: string }
export type IChangePlanResponse = IAssignPlanResponse;  // tenant + subscription
```

### 2.7 Endpoints (montados en `/api/admin/tenants`, cadena superadmin sin `requireTenant`)

```
POST  /                    authenticateJWT → authorize(['superadmin']) → validate(createTenantSchema) → asyncHandler(createTenantController)
  Body: { nombre, slug, nit?, contacto, plan?: { planId, period }, adminUser? }
  201:  ITenantResponse & { subscription: IAdminSubscriptionResponse | null }
  400:  plan sin period / sin planId / period inválido / planId suelto / claves extra
  409:  «El slug ya está en uso.» · «Plan no disponible.»
  429:  cuota del usuario inicial

PATCH /:id/plan            sin cambios (HU-BILL-03)

PATCH /:id/plan/change     authenticateJWT → authorize(['superadmin']) → validate(changePlanSchema) → asyncHandler(changeTenantPlanController)
  Body: { planId }
  200:  ITenantResponse & { subscription: IAdminSubscriptionResponse }
  400 / 401 / 403 / 404 «Empresa no encontrada.»
  409:  «La empresa no tiene un plan activo. Actívalo primero.» · «La empresa ya tiene ese plan.» ·
        «Plan no disponible.» · «La suscripción cambió mientras se cambiaba el plan; intenta de nuevo.»

GET   /:id/subscription    authenticateJWT → authorize(['superadmin']) → validate(tenantIdParamSchema) → asyncHandler(getTenantSubscriptionController)
  200:  IAdminSubscriptionResponse   (sin documento → estado 'sin_plan', resto null)
  401 / 403 / 404
```

Controllers delgados (sin `try/catch`, sin Mongoose):

```ts
createTenantController:        res.status(201).json(await createTenant(req.body as CreateTenantInput, req.user!.sub));
changeTenantPlanController:    const subscription = await changeSubscriptionPlan(id, planId, req.user!.sub);
                               res.json({ ...(await getTenantById(id)), subscription });
getTenantSubscriptionController: res.json(await getAdminSubscription(id));
```

`tenantId` = `:id` de la ruta superadmin: excepción cross-tenant ya documentada para este router
(HU-SAAS-01/HU-BILL-03), no es una nueva. Ningún endpoint de tenant (`requireTenant`) cambia.

### 2.8 Frontend

**API (`src/api/admin-tenants.ts`, rutas sin `/api`):**

```ts
createAdminTenant(payload: CreateTenantPayload): Promise<ICreateTenantResponse>          // POST /admin/tenants
getTenantSubscription(id: string): Promise<IAdminSubscription>                            // GET  /admin/tenants/:id/subscription
changeTenantPlan(id: string, payload: ChangePlanPayload): Promise<IChangePlanResponse>   // PATCH /admin/tenants/:id/plan/change
```

Tipos: `CreateTenantPayload` pierde `planId` y gana `plan?: AssignPlanPayload`;
`ICreateTenantResponse = ITenant & { subscription: IAdminSubscription | null }`;
`ChangePlanPayload = { planId: string }`; `IChangePlanResponse = IAssignPlanResponse`;
`IAdminSubscription` += `planVersion: number | null`, `planChangedBy`, `planChangedAt`.

**`PlanPeriodPicker` (`src/components/billing/PlanPeriodPicker.tsx`):**

```ts
export interface PlanPeriodSelection { planId: string; period: PeriodoCobro }

export interface PlanPeriodPickerProps {
  plans: PlanCardData[];
  value: PlanPeriodSelection | null;
  onChange: (value: PlanPeriodSelection | null) => void;
  /** Accessible name of the radiogroup. */
  label: string;
  /** Adds an explicit «Sin plan» option that maps to `null`. */
  noneOption?: { label: string; description?: string };
  /** planId → reason; the card is disabled with that reason (HU-BILL-08: lower tiers). */
  disabledReasons?: Partial<Record<string, string>>;
  /** Initial period per card (ignored if it has no price). */
  defaultPeriods?: Partial<Record<string, PeriodoCobro>>;
  disabled?: boolean;
}
export function PlanPeriodPicker(props: PlanPeriodPickerProps): React.ReactElement;
```

- Estado interno `periods: Record<planId, PeriodoCobro>`, inicializado con
  `resolveInitialPeriod(plan.prices, defaultPeriods?.[id])` (DSN-05). Cada `PlanCard` va en modo
  `selectable` con `period` **controlado** = `periods[id]` y `onPeriodChange` que actualiza ese mapa;
  si la card es la elegida, además llama `onChange({ planId, period })` (CA 13).
- `RadioGroup` de shadcn con `value = value?.planId ?? (noneOption ? NONE : '')`; `onValueChange`
  traduce `NONE` → `onChange(null)` y un `planId` → `onChange({ planId, period: periods[planId] })`.
- Un plan sin periodos con precio (`availablePeriods(prices).length === 0`) se pinta `disabled` con
  `disabledReason` «Sin precios de cobro: cárgalos en Planes para poder elegirlo.». Un motivo de
  `disabledReasons` gana sobre ese texto.
- «Sin plan» es un `RadioGroupItem` con su propia card ligera (`Card` + texto + descripción), primera
  de la grilla, mismo alto mínimo que las demás, sin brillo.
- Grilla `grid gap-6 sm:grid-cols-2 lg:grid-cols-3` con padding interno (`p-2`/`pt-4`) para que el
  halo de `FeaturedGlow` (~1,5 rem) y la etiqueta «Recomendado» (`-top-3`) no queden recortados por el
  `overflow-y-auto` del `DialogContent` (nota de DSN-05).

**`restrictToPeriod` (`plan-card.restrict.ts`):** `(card: PlanCardData, period: PeriodoCobro | null)
=> PlanCardData` con `prices` reducido a esa sola clave (o `{}` si no la tiene o `period` es `null`).
Con un solo periodo la `PlanCard` muestra texto fijo, sin `Select` (DSN-05 CA 2): es lo que pide
«Cambiar plan», donde el periodo no se elige.

**`useTenantSubscription(id)`:** `useQuery({ queryKey: ['admin-tenant-subscription', id], queryFn:
() => getTenantSubscription(id) })`.

**`SubscriptionSummary`:** recibe `IAdminSubscription` + `planName`; pinta «Sin plan» o «{Plan} ·
{Periodo} · Vigente del {desde} al {hasta}» y un `Badge` con el estado (`activa` → «Activa»,
`vencida` → «Vencida», tokens `success`/`warning`). `formatDate` de `features/billing/lib/format`.

**`TenantForm` (alta):**
- Prop `plans: IPlan[]` (activos). `cards = plans.map(adminPlanToCardData)`.
- Estado `plan: PlanPeriodSelection | null` (inicial `null` = «Sin plan»).
- `PlanPeriodPicker` con `label="Plan de la empresa"` y `noneOption={{ label: 'Sin plan', description:
  'La empresa empieza en prueba, sin vigencia.' }}`. Bajo la grilla, con un plan elegido: «Se activa
  hoy con el periodo {periodo}.» (texto de ayuda, `text-muted-foreground`).
- Payload: `plan: plan ?? undefined`; nunca `planId`. Se elimina el `<select>` nativo y el `Input` de
  ObjectId de respaldo. El modo edición no cambia.

**`AssignPlanForm` («Activar o renovar»):**
- Props `tenantId`, `plans: IPlan[]`, `subscription: IAdminSubscription | undefined`.
- Título «Activar o renovar». `PlanPeriodPicker` sin `noneOption`, `defaultPeriods` = `{ [sub.planId]:
  sub.periodo }` si hay suscripción (renovar el mismo plan es un clic).
- Texto: con suscripción `activa` y vigente, «El periodo se suma a la vigencia actual (hasta el …).»;
  si no, «La vigencia empieza hoy.».
- `Button` «Renovar plan» si `subscription.estado === 'activa'`, si no «Activar plan»; deshabilitado
  sin selección y durante el envío (spinner, sin salto de layout). Éxito: toast + «Vigente del … al
  …» con la respuesta; invalida `['tenant-usage', id]`, `['admin-tenants']`,
  `['admin-tenant-subscription', id]`. Error: mensaje del `AppError`.

**`ChangePlanDialog`:**
- Props `tenantId`, `tenantName`, `plans: IPlan[]`, `subscription: IAdminSubscription | undefined`.
- Disparador `Button variant="outline"` «Cambiar plan». Sin suscripción (`estado === 'sin_plan'`) va
  deshabilitado con el texto visible «Primero activa un plan» enlazado con `aria-describedby`.
- `Dialog` (anidado en el de edición; Radix lo soporta) con dos pasos en estado local:
  1. **Elegir:** `SubscriptionSummary` + «La vigencia no cambia.»; `RadioGroup` con `PlanCard`
     `selectable` sobre `restrictToPeriod(adminPlanToCardData(p), subscription.periodo)`; el plan
     actual `disabled` con `disabledReason="Plan actual"`. «Continuar» deshabilitado sin selección.
  2. **Confirmar:** «{Plan A} → {Plan B}. El periodo {periodo} y la vigencia hasta el {fecha} no
     cambian. No se cobra ni se factura.»; botones «Volver» y «Confirmar cambio» (pending con spinner).
- Éxito: toast «Plan cambiado», cierra, invalida las tres claves de arriba. Error: mensaje del backend
  en el paso 2, sin cerrar.
- No usa `PlanPeriodPicker`: aquí no se elige periodo y el precio es solo referencia.

**`TenantUsagePanel`:** recibe `plans: IPlan[]`; usa `useTenantSubscription(tenantId)` y pinta, en
orden: sección «Plan» (`SubscriptionSummary` + `ChangePlanDialog`), `AssignPlanForm`, y el consumo
(sin cambios).

**`AdminTenantsPage`:** `activePlans = plans.filter(p => p.activo)` como `IPlan[]` (ya ordenados por
`tier` desde HU-SAAS-04); `DialogContent` con `sm:max-w-3xl` para que entren las cards; `onSuccess` del
alta: si `subscription`, toast «Empresa creada con plan vigente hasta el {fecha}», si no «Empresa
creada en prueba»; el error de guardar muestra `error.response.data.message` si es string (patrón de
`AdminPlansPage` de DSN-05) y si no el texto genérico actual.

**Regla 7:** invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design`
**antes** de escribir `PlanPeriodPicker`, `ChangePlanDialog`, `SubscriptionSummary` y los retoques de
`TenantForm`, `AssignPlanForm`, `TenantUsagePanel`. Transiciones ≤ 200 ms `ease-out` con
`motion-reduce`, foco visible, tokens semánticos, light y dark.

## 3. Notas

- **Por qué reutilizar el núcleo y no llamar a `activateSubscriptionManually`.** Esa función abre su
  propia transacción y lee el tenant (que aún no está confirmado en el alta). D6 exige la **misma**
  transacción: se extrae `applyManualActivation(…, session)` y las dos entradas (alta y `PATCH
  /:id/plan`) la comparten. Mismo resultado observable, una sola regla de vigencia.
- **`buildPlanAssignment` fuera de la transacción**, en las tres rutas: lee TRM y ajustes (regla de
  HU-BILL-03 §2.5).
- **Estado del tenant al crear con plan:** pasa a `activo` por `promoteTrialTenant`, igual que una
  activación manual (D5 de HU-BILL-03). «Sin plan» deja `prueba` (D6).
- **«Cambiar plan» sobre `vencida`.** ADR 0024 §4 solo exige suscripción; se permite y el estado no
  cambia. Para darle vigencia se usa «Activar o renovar».
- **Mismo plan → 409.** Evita una auditoría vacía. Si cambia la versión del mismo plan, la nueva
  versión entra con la próxima activación o renovación.
- **`fechaContratacion`.** `writePlanAssignment` la pone en `now` también al cambiar de plan: es la
  fecha del plan contratado vigente, no la del inicio de la vigencia.
- **Cuotas tras cambiar a un plan menor.** No se bloquea ni se recorta nada: los límites nuevos
  aplican a lo que se cree desde ese momento (`assertWithinQuota`), como en HU-SAAS-02.
- **Periodos sin precio.** La UI solo deja elegir periodos con precio (D4 + DSN-05). El backend de
  `PATCH /:id/plan` y del alta acepta los cuatro, como HU-BILL-03; no se añade validación de precio.
- **Ciclo de imports.** `subscription.service` ya importa de `tenant.service`; por eso `createTenant`
  vive en `tenant-create.service.ts`. El controller importa de los dos módulos sin ciclo.
- **Logs.** Solo ids y banderas; nunca nombres, NIT, emails ni teléfonos.
- **Migración.** Ninguna: los campos nuevos son `null` por defecto y el cambio de body del alta solo
  afecta al panel del superadmin, que se actualiza en esta misma rama.

## 4. Verificación

```
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint
pnpm --filter @sofiapp/web test
```

Más el checklist de PR de `docs/multi-tenancy.md` §9. Sin Playwright: Johan verifica en el navegador
(light y dark, card destacada dentro del `Dialog`).

| CA | Dónde se cubre |
|---|---|
| 1 | 2.5 · `tenant.routes.test.ts` |
| 2, 3, 4, 5 | 2.3, 2.4 · `tenant.service.test.ts`, `tenant.routes.test.ts` |
| 6 | 2.3 · tests existentes de HU-BILL-03 (`tenant.routes.test.ts`, `subscription.service.test.ts`) |
| 7, 8, 9 | 2.3, 2.7 · `subscription.service.test.ts`, `tenant.routes.test.ts` |
| 10, 12 | 2.3, 2.7 · `tenant.routes.test.ts` |
| 11 | 2.1 · `billing.routes.test.ts` |
| 13 | 2.8 · `PlanPeriodPicker.test.tsx` |
| 14 | 2.8 · `TenantForm.test.tsx`, `AdminTenantsPage.test.tsx` |
| 15 | 2.8 · `AdminTenantsPage.test.tsx` |
| 16 | 2.8 · `ChangePlanDialog.test.tsx` |
| 17 | 2.8 · regla 7, revisión visual de Johan |
| 18 | 2.3, 2.4 · `billing.isolation.test.ts` |
| 19 | §4 |
