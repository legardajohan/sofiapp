# HU-BILL-08 — Plan técnico

> El CÓMO de `spec.md`. Manda el `CLAUDE.md` raíz (reglas 1–8), `apps/backend/CLAUDE.md` (6 archivos,
> cadena de `/api/billing` con `authorize` antes de `requireTenant` y el limitador entre
> `requirePrincipal` y `validate`), `apps/frontend/CLAUDE.md` (regla 7, shadcn, tokens, apiClient sin
> `/api`, Zustand para UI y TanStack Query para servidor) y `docs/multi-tenancy.md`. Código nuevo en
> inglés; campos legados en el borde. Rama `feat/HU-BILL-08`, apilada sobre `feat/HU-SAAS-05`.

## 1. Archivos a crear / tocar

```
apps/backend/src/features/billing/
├── billing.types.ts                    # TOCAR: IAceptaciones (tokens opcionales); IAcceptancesDTO (2 versiones);
│                                       #        ITerms = { sofiapp }; ICatalogPlan.limits.admins + profileCount;
│                                       #        ITenantSubscriptionResponse += plan, daysRemaining
├── payment.model.ts                    # TOCAR: tokenAceptacionWompi / tokenDatosPersonalesWompi required: false
├── billing.validation.ts               # TOCAR: createAttemptSchema.acceptances = { sofiTermsVersion, dataPolicyVersion }.strict()
├── billing.mappers.ts                  # TOCAR: toCatalogPlan (+admins, +profileCount); ICatalogablePlan
├── billing-catalog.service.ts          # TOCAR: buildCatalogPlan(plan) exportada (precios + savingsPct + mapper);
│                                       #        listPayablePlans la usa; select + limites.administradores perfilesPermitidos
├── billing-plan-rules.ts               # NUEVO: isSubscriptionCurrent, computeDaysRemaining, isLowerTier (puras)
├── billing-plan-rules.test.ts          # NUEVO: vectores
├── billing-terms.service.ts            # TOCAR: getTerms sin proveedor; validateAcceptances solo versiones;
│                                       #        fuera caché, currentTokens, matchesTokens, resetTokenCacheForTests
├── billing-attempt.service.ts          # TOCAR: assertTierAllowed (D8); aceptaciones sin tokens
├── billing-subscription.service.ts     # TOCAR: plan (buildCatalogPlan) + daysRemaining
├── billing.controller.ts               # TOCAR: getTermsController (getTerms síncrona)
├── billing.fixtures.ts                 # TOCAR: aceptacionesFalsas() sin tokens + variante legacyAcceptances() con tokens
├── billing.test-helpers.ts             # TOCAR: helper de aceptaciones vigentes sin llamar al stub
├── billing-attempt.service.test.ts     # TOCAR: sin tokens; regla de mejora (5, 6, 7)
├── billing.routes.test.ts              # TOCAR: /terms, /attempts (201/400/409), /subscription, /plans por claves
├── billing.isolation.test.ts           # TOCAR: suscripción/pagos de A vs B; regla de mejora solo con A
└── payment.service.test.ts             # TOCAR: pago con tokens (anterior) y sin tokens válidos

apps/frontend/src/
├── features/billing/
│   ├── types/index.ts                  # TOCAR: ICatalogPlan (+limits.admins, profileCount, tier, featured ya de DSN-05);
│   │                                   #        ISubscription (+plan, daysRemaining); ITerms; IAcceptancesPayload
│   ├── lib/to-plan-card.ts             # TOCAR (de DSN-05): capabilities.admins y profiles desde el catálogo
│   ├── lib/to-plan-card.test.ts        # TOCAR
│   ├── lib/plan-eligibility.ts         # NUEVO: isCurrent, lowerTierReasons, canUpgrade, renewableSelection
│   ├── lib/plan-eligibility.test.ts    # NUEVO
│   ├── lib/format.ts                   # TOCAR: daysRemainingText ('Quedan N días' / 'Queda 1 día' / 0 → 'Vence hoy'), validityRangeText
│   ├── useCheckoutStore.ts             # REESCRIBIR: dos aceptaciones + estado del modal (open, intent, step, selection)
│   ├── hooks/useBilling.ts             # TOCAR: useTerms (staleTime 5 min); useCreateAttempt sin cambios de forma
│   ├── components/CurrentPlanCard.tsx  # NUEVO: PlanCard display + estado/periodo/vigencia/días + Renovar/Mejorar
│   ├── components/BillingEmptyState.tsx      # NUEVO: sin plan / vencida + «Ver planes»
│   ├── components/FiscalProfileSummary.tsx   # NUEVO: resumen de datos (página y paso 2) con «Editar»
│   ├── components/FiscalProfileForm.tsx      # REESCRIBIR: simplificado, DV calculado, «Opciones avanzadas»
│   ├── components/LegalAcceptance.tsx       # REESCRIBIR: dos casillas, sin Wompi
│   ├── components/CheckoutSummary.tsx       # REESCRIBIR: desglose + línea de vigencia (sin botón ni aside)
│   ├── components/purchase/PurchaseDialog.tsx   # NUEVO: Dialog + stepper + pasos + footer
│   ├── components/purchase/PurchaseStepper.tsx  # NUEVO: progreso 1-2-3 (aria-current="step")
│   ├── components/purchase/PlanStep.tsx         # NUEVO: PlanPeriodPicker + disabledReasons
│   ├── components/purchase/FiscalStep.tsx       # NUEVO: resumen o formulario
│   ├── components/purchase/ReviewStep.tsx       # NUEVO: CheckoutSummary + LegalAcceptance
│   ├── components/purchase/usePurchaseUrl.ts    # NUEVO: ?plans=open ↔ store
│   ├── components/PlanOptionCard.tsx        # BORRAR
│   ├── components/PeriodToggle.tsx          # BORRAR
│   ├── components/SubscriptionSummaryCard.tsx # BORRAR (lo reemplaza CurrentPlanCard)
│   ├── pages/BillingPage.tsx                # REESCRIBIR: plan contratado | estado vacío + resumen fiscal + historial + modal
│   ├── pages/BillingReturnPage.tsx          # TOCAR: «Intentar de nuevo» → /settings/billing?plans=open
│   ├── billing.test.tsx                     # TOCAR: LegalAcceptance (2), FiscalProfileForm, fuera SubscriptionSummaryCard
│   ├── pages/BillingPage.test.tsx           # NUEVO: CA 10, 11, 12, 17
│   └── components/purchase/PurchaseDialog.test.tsx # NUEVO: CA 13–16

docs/
├── api-contract.md                      # TOCAR: /plans, /subscription, /terms, /attempts
└── integrations/wompi.md                # TOCAR: §6, resultado de la prueba en sandbox (CA 19)
```

Sin colecciones, índices, colas ni rutas nuevas; sin montaje nuevo en `app.ts`. No se tocan
`PlanCard`, `FeaturedGlow`, `PlanPeriodPicker` ni `restrictToPeriod` (solo se consumen). El adaptador
`features/billing/lib/to-plan-card.ts` es de este feature (DSN-05 lo creó para HU-BILL-08) y aquí se
completa con las dos capacidades nuevas. `IPaymentProvider`, `wompi.provider.ts` y el stub no cambian.

## 2. Contratos — backend

### 2.1 Tipos (`billing.types.ts`)

```ts
export interface IAceptaciones {
  /** Legacy: only payments created before HU-BILL-08 have them (ADR 0024 §6). */
  tokenAceptacionWompi?: string;
  tokenDatosPersonalesWompi?: string;
  versionTerminosSofi: string;
  versionPoliticaDatos: string;
  aceptadoEn: Date;
  ip: string;
}

/** What the client accepted: only SofiApp's two documents (ADR 0024 §6). */
export interface IAcceptancesDTO {
  sofiTermsVersion: string;
  dataPolicyVersion: string;
}

export interface ICatalogPlan {
  id: string;
  name: string;
  description: string | null;
  tier: number | null;          // HU-SAAS-04
  featured: boolean;            // HU-SAAS-04
  limits: {
    users: number;
    admins: number;             // NEW: limites.administradores
    messagesPerMonth: number;
    leads: number;
    campaignsPerMonth: number;
  };
  /** NEW: number of allowed base profiles. Never the list. */
  profileCount: number;
  prices: Partial<Record<PeriodoCobro, ICatalogPrice>>;  // ICatalogPrice.savingsPct from HU-SAAS-04
}

export interface ITerms {
  sofiapp: ILegalDocument[];     // `wompi` removed
}

export interface ITenantSubscriptionResponse extends ISubscriptionResponse {
  planName: string | null;
  pendingReactivation: boolean;
  /** NEW: card data of the contracted plan (same allow-list as the catalog); null without plan. */
  plan: ICatalogPlan | null;
  /** NEW: whole days left (ceil) while `activa`; 0 if activa and already past; null otherwise. */
  daysRemaining: number | null;
}
```

`ISubscriptionResponse` e `IAdminSubscriptionResponse` no cambian: la respuesta del tenant sigue sin
auditoría.

### 2.2 Modelo (`payment.model.ts`)

```ts
tokenAceptacionWompi: { type: String, required: false },
tokenDatosPersonalesWompi: { type: String, required: false },
```

Solo se relaja el `required`: los documentos anteriores siguen válidos; los nuevos omiten las claves
(no se escriben como `null`). Sin migración ni índices.

### 2.3 Validación (`billing.validation.ts`)

```ts
export const createAttemptSchema = z.object({
  body: z
    .object({
      planId: objectIdSchema,
      period: z.enum(PERIODOS_COBRO),
      acceptances: z
        .object({
          sofiTermsVersion: z.string().min(1),
          dataPolicyVersion: z.string().min(1),
        })
        .strict(), // a Wompi token here is a 400 (ADR 0024 §6)
    })
    .strict(),
});
```

### 2.4 Reglas puras (`billing-plan-rules.ts`)

```ts
const DAY_MS = 86_400_000;

/** ADR 0024 §5: `activa` and `vigenciaHasta > now`. */
export function isSubscriptionCurrent(
  s: { estado: EstadoSuscripcion; vigenciaHasta: Date | string | null },
  now: Date,
): boolean;

/** ceil((vigenciaHasta − now) / day) while activa and future; 0 if activa and past; null otherwise. */
export function computeDaysRemaining(
  s: { estado: EstadoSuscripcion; vigenciaHasta: Date | string | null },
  now: Date,
): number | null;

/** True only when both tiers exist and requested < current. Same tier is NOT lower (ADR 0024 §5). */
export function isLowerTier(currentTier: number | null | undefined, requestedTier: number | null | undefined): boolean;
```

Vectores: faltan 36 h → 2; 24 h → 1; 1 ms → 1; `activa` con `vigenciaHasta = now − 1 h` → 0; `vencida`
→ `null`; `sin_plan` → `null`. `isLowerTier(2, 1) = true`; `(2, 2) = false`; `(2, 3) = false`;
`(null, 1) = false`; `(2, null) = false`.

### 2.5 Aceptaciones (`billing-terms.service.ts`)

```ts
export const TERMS_CHANGED_MESSAGE = 'Los términos cambiaron; acéptalos de nuevo';

/** SofiApp legal documents only; no provider call (ADR 0024 §6). */
export function getTerms(): ITerms;

/** 409 unless both versions are the current ones. */
export function validateAcceptances(a: IAcceptancesDTO): void;
```

Se borran `cache`, `TOKEN_TTL_MS`, `currentTokens`, `matchesTokens` y `resetTokenCacheForTests` (y sus
usos en tests). `getTermsController` pasa a `res.json(getTerms())`.

### 2.6 Catálogo (`billing-catalog.service.ts` + `billing.mappers.ts`)

```ts
/** Allow-list card of one plan: prices with breakdown and savingsPct, limits, profileCount. */
export function buildCatalogPlan(plan: CatalogPlanLean): ICatalogPlan;

export async function listPayablePlans(): Promise<ICatalogPlan[]>;
// select('nombre descripcion limites perfilesPermitidos precios tier featured')
// → buildCatalogPlan → keep only those with ≥ 1 price → sort by comparePlansByTier (HU-SAAS-04)
```

- El bucle de precios actual (con `savingsPct` de HU-SAAS-04) se mueve a `buildCatalogPlan`, que
  termina en `toCatalogPlan(plan, prices)`. `listPayablePlans` y `getTenantSubscription` lo comparten:
  una sola forma y un solo cálculo.
- `toCatalogPlan` añade `limits.admins: plan.limites.administradores` y
  `profileCount: plan.perfilesPermitidos?.length ?? 0`. `ICatalogablePlan` gana
  `limites.administradores: number` y `perfilesPermitidos?: readonly unknown[]` (solo se cuenta).
- `perfilesPermitidos` se lee para contarlo y **nunca** se copia a la respuesta (CA 8, 9).

### 2.7 Suscripción del tenant (`billing-subscription.service.ts`)

```ts
export async function getTenantSubscription(tenantId: string, now = new Date()): Promise<ITenantSubscriptionResponse>;
```

1. `subscription = await obtenerSuscripcion(tenantId)` (scoped, perezosa, como hoy).
2. `pendingReactivation` igual que hoy.
3. Si hay `planId`: `Plan.findById(planId).select('nombre descripcion limites perfilesPermitidos precios tier featured').lean()`
   (catálogo global, sin scope) → `plan = doc ? buildCatalogPlan(doc) : null`, `planName = doc?.nombre ?? null`.
   Sin filtrar por `activo`: el plan contratado se muestra aunque se haya desactivado.
4. `daysRemaining = computeDaysRemaining(subscription, now)`.

### 2.8 Intento (`billing-attempt.service.ts`)

Orden de `createAttempt` (cambios en **negrita**):

1. Plan activo (409 «El plan no está disponible») y precio del periodo (409), como hoy.
2. **`await assertTierAllowed(tenantId, plan.tier)`**:

   ```ts
   async function assertTierAllowed(tenantId: string, requestedTier: number | undefined, now = new Date()): Promise<void> {
     const current = await obtenerSuscripcion(tenantId);              // scoped, token's tenant
     if (!current.planId || !isSubscriptionCurrent(current, now)) return;
     const currentPlan = await Plan.findById(current.planId).select('tier').lean<{ tier?: number }>().exec();
     if (isLowerTier(currentPlan?.tier, requestedTier)) {
       throw new AppError('Para bajar de plan, contáctanos', 409);
     }
   }
   ```
3. Perfil fiscal (409 «Completa tus datos de facturación»), como hoy.
4. **`validateAcceptances(dto.acceptances)`** (síncrona, solo versiones).
5. `resolvePreviousPending` y `crearPagoPendiente`, como hoy, con:

   ```ts
   aceptaciones: {
     versionTerminosSofi: dto.acceptances.sofiTermsVersion,
     versionPoliticaDatos: dto.acceptances.dataPolicyVersion,
     aceptadoEn: new Date(),
     ip: actor.ip,
   },
   ```

La regla se evalúa al **crear** el intento. Un pago ya aprobado nunca se rechaza por nivel (la
activación de HU-BILL-03 no cambia): si la situación cambió entre el intento y la aprobación, manda el
pago.

### 2.9 Endpoints (sin rutas nuevas; cadena sin cambios)

```
GET  /api/billing/plans          authenticateJWT → authorize(['admin']) → requireTenant → requirePrincipal → validate(emptySchema) → asyncHandler
  200: ICatalogPlan[]  (+ limits.admins, profileCount; tier, featured, savingsPct de HU-SAAS-04)

GET  /api/billing/subscription   misma cadena
  200: ITenantSubscriptionResponse (+ plan, daysRemaining)

GET  /api/billing/terms          misma cadena
  200: { sofiapp: ILegalDocument[] }   — sin llamada al proveedor

POST /api/billing/attempts       … → requirePrincipal → crearLimitadorIntentosPago() → validate(createAttemptSchema) → asyncHandler
  Body: { planId, period, acceptances: { sofiTermsVersion, dataPolicyVersion } }  (.strict en ambos niveles)
  201: DatosCheckout
  400: claves extra (tokens de Wompi incluidos) / falta una versión
  409: «El plan no está disponible» · «El plan no está disponible en ese periodo» ·
       «Para bajar de plan, contáctanos» · «Completa tus datos de facturación» ·
       «Los términos cambiaron; acéptalos de nuevo» · «Tienes un pago en proceso»
  429: limitador
```

`tenantId` siempre de `req.user!.tenantId` (controllers actuales, sin cambios).

## 3. Contratos — frontend

### 3.1 Tipos (`features/billing/types/index.ts`)

```ts
export interface ICatalogPlan {
  id: string; name: string; description: string | null;
  tier: number | null; featured: boolean;
  limits: { users: number; admins: number; messagesPerMonth: number; leads: number; campaignsPerMonth: number };
  profileCount: number;
  prices: Partial<Record<PeriodoCobro, ICatalogPrice>>;
}
export interface ISubscription {
  /* …existing… */
  plan: ICatalogPlan | null;
  daysRemaining: number | null;
}
export interface ITerms { sofiapp: ILegalDocument[] }
export interface IAcceptancesPayload { sofiTermsVersion: string; dataPolicyVersion: string }
```

### 3.2 Adaptador (`lib/to-plan-card.ts`, de DSN-05)

`catalogPlanToCardData` añade `capabilities.admins = plan.limits.admins` y
`capabilities.profiles = plan.profileCount > 0 ? plan.profileCount : undefined`. Así la card del admin
pinta las seis capacidades como la del superadmin (DSN-05 CA 5).

### 3.3 Elegibilidad (`lib/plan-eligibility.ts`)

```ts
export const DOWNGRADE_REASON = 'Contáctanos para bajar de plan';

/** activa && vigenciaHasta > now (mirror of the backend rule; the backend decides). */
export function isCurrent(s: ISubscription, now?: Date): boolean;

/** planId → DOWNGRADE_REASON for catalog plans with tier < current tier, only while current. */
export function lowerTierReasons(plans: ICatalogPlan[], s: ISubscription | undefined): Partial<Record<string, string>>;

/** Some catalog plan with tier > current tier. */
export function canUpgrade(plans: ICatalogPlan[], s: ISubscription): boolean;

/** { planId, period } of the current plan if it is in the payable catalog and the period has a price
 *  (falls back to its first priced period); null otherwise (then «Renovar» is hidden). */
export function renewableSelection(plans: ICatalogPlan[], s: ISubscription): PlanPeriodSelection | null;
```

### 3.4 Estado de UI (`useCheckoutStore.ts`, Zustand)

```ts
export interface Acceptances { terms: boolean; policy: boolean }
export type PurchaseStep = 'plan' | 'fiscal' | 'review';
export type PurchaseIntent = 'purchase' | 'edit-fiscal';

interface CheckoutState {
  open: boolean;
  intent: PurchaseIntent;
  step: PurchaseStep;
  selection: PlanPeriodSelection | null;
  acceptances: Acceptances;
  openPurchase: (selection?: PlanPeriodSelection | null) => void; // step 'plan'
  openFiscalEdit: () => void;                                      // intent 'edit-fiscal', step 'fiscal'
  goTo: (step: PurchaseStep) => void;
  select: (selection: PlanPeriodSelection | null) => void;
  accept: (key: keyof Acceptances, value: boolean) => void;
  resetAcceptances: () => void;
  close: () => void; // resets everything (selection, acceptances, step)
}
export const allAccepted = (a: Acceptances): boolean => a.terms && a.policy;
```

Los datos fiscales siguen fuera del store (formulario + servidor), como hoy.

### 3.5 Página (`pages/BillingPage.tsx`)

```
header «Facturación» + subtítulo
[loadFailed] Alert con «Reintentar»
[pendingReactivation] PendingReactivationNotice
sub.estado === 'activa'
  ? CurrentPlanCard (sub, plans)          ← «Renovar» → openPurchase(renewableSelection) · «Mejorar plan» → openPurchase()
  : BillingEmptyState (sub)               ← «Ver planes» → openPurchase()
[sub activa && profile.complete] FiscalProfileSummary (variant 'page') ← «Editar» → openFiscalEdit()
[sub activa && !profile.complete] línea «Completa tus datos de facturación antes de tu próximo pago.» + «Completar» → openFiscalEdit()
section «Historial de pagos» → PaymentHistoryTable (con facturas, HU-BILL-07), si hay pagos o con plan
PurchaseDialog
usePurchaseUrl()
```

- **`CurrentPlanCard`:** `PlanCard mode="display"` sobre
  `restrictToPeriod(catalogPlanToCardData(sub.plan), sub.periodo)`; si el periodo contratado ya no
  tiene precio, se usa la card completa (con su `Select`, para comparar). `badges`: estado (`Badge`
  `success` «Activa»). `footer`: «{Periodo} · Vigente del {desde} al {hasta}», `daysRemainingText`
  (`text-warning` si ≤ 7) y los botones. `featured` → el brillo lo pone `PlanCard` (DSN-05). Si
  `sub.plan` es `null` (plan borrado), cae a una línea con `planName` y los mismos datos.
- **`BillingEmptyState`:** `Card` con ícono, título («Aún no tienes un plan» / «Tu plan {planName}
  venció el {fecha}»), una frase («Elige un plan para activar tu cuenta.» / «Renuévalo o elige otro
  para seguir usando SofiApp.») y `Button` «Ver planes».
- **`FiscalProfileSummary`:** `dl` con razón social, documento («NIT 800197268-4» / «CC …»), correo,
  teléfono y «{municipio}, {departamento}»; botón «Editar» (`variant="outline"`, `size="sm"`).
  Variante `'step'` para el paso 2 (sin borde propio).

### 3.6 Modal (`components/purchase/*`)

**`PurchaseDialog`:** `Dialog` controlado por `open`; `onOpenChange(false)` → `close()`.
`DialogContent` con `sm:max-w-4xl max-h-[90vh] overflow-y-auto` y el padding que deja ver el halo
(`PlanPeriodPicker` ya trae `p-2`/`pt-4`, nota de DSN-05). Título por intent: «Elige tu plan» /
«Datos de facturación».

- `intent === 'purchase'`: `PurchaseStepper` + el paso actual + footer:
  - `plan`: «Cancelar» · «Continuar» (deshabilitado sin `selection`).
  - `fiscal`: «Atrás» · «Continuar» (solo con perfil completo; con formulario, el submit es
    «Guardar y continuar»).
  - `review`: «Atrás» · «Pagar» (deshabilitado sin `allAccepted`, sin términos cargados o pagando;
    spinner «Abriendo el pago…»).
- `intent === 'edit-fiscal'`: sin stepper; `FiscalProfileForm` y al guardar bien `close()` + toast.

**`PurchaseStepper`:** `<ol aria-label="Pasos de la compra">` con tres `<li>`; el actual lleva
`aria-current="step"`, los completados un `Check`. Texto visible «1 Plan», «2 Datos de facturación»,
«3 Resumen». No es navegable por clic (se vuelve con «Atrás»).

**`PlanStep`:** `PlanPeriodPicker` con `plans.map(catalogPlanToCardData)`, `value={selection}`,
`onChange={select}`, `label="Planes disponibles"`, `disabledReasons={lowerTierReasons(plans, sub)}`,
`defaultPeriods` = `{ [sub.planId]: sub.periodo }` si hay plan. Sin `noneOption`. Sin planes: «Por
ahora no hay planes disponibles para pagar en línea. Escríbenos y activamos tu cuenta.». Si la
selección queda sobre un plan deshabilitado (no debería), «Continuar» sigue deshabilitado.

**`FiscalStep`:** `profile.complete` y no se pidió editar → `FiscalProfileSummary variant="step"` con
«Editar» (cambia a formulario en el mismo paso); si no → `FiscalProfileForm` con
`submitLabel="Guardar y continuar"`, y `onSaved` → `goTo('review')`.

**`FiscalProfileForm` (reescrito):**
- Campos: tipo de documento (`Select`), número, razón social, correo, teléfono, dirección,
  departamento, municipio. **Sin** input de DV.
- Con NIT: debajo del número, «DV {n}» calculado con `calculateNitCheckDigit` en vivo (o «Escribe el
  NIT sin puntos ni DV» si no hay dígitos válidos); el payload lleva `checkDigit` = ese valor. Con otro
  tipo, `checkDigit: null`.
- «Opciones avanzadas» (`Accordion type="single" collapsible`) contiene las responsabilidades
  (`Checkbox`es, mismas etiquetas). Si el perfil no trae ninguna, el estado inicial es `['R-99-PN']`.
  Si al enviar hay error en responsabilidades, el acordeón se abre.
- `validateProfile` deja de reportar `checkDigit` como error de usuario (el DV se calcula); el resto de
  reglas igual. El backend sigue validando el DV.
- Props: `{ state, saving, onSave, submitLabel }`. Sin el «Datos guardados» suelto.

**`ReviewStep`:** `CheckoutSummary` (plan, periodo con `periodDurationText`, base, IVA 19 %, total;
`FiscalProfileSummary` compacto en una línea con «Cambiar» → `goTo('fiscal')`; línea de vigencia) +
`LegalAcceptance` + texto «Pagas en la ventana segura de Wompi, con tarjeta, PSE o Nequi. Wompi te
pedirá aceptar sus términos.».

Línea de vigencia:
- `isCurrent(sub)`: «{Plan} aplica desde que se apruebe el pago. Los {N meses} se suman a tu vigencia
  actual (hasta el {vigenciaHasta}).» (D8 / regla de HU-BILL-03; la fecha final la calcula el backend
  al aprobar, aquí no se calcula).
- Si no: «Tu plan queda vigente desde que se apruebe el pago, por {N meses}.»

**`LegalAcceptance` (reescrito):** dos `Checkbox` + `Label`:
1. `accept-terms`: «Acepto los [Términos y Condiciones] de SofiApp.»
2. `accept-policy`: «Acepto la [Política de Privacidad] y la [Política de Tratamiento de Datos]
   (Habeas Data) de SofiApp.»
Enlaces de `terms.sofiapp`, `target="_blank" rel="noopener noreferrer"`.

**Pagar:**

```ts
createAttempt.mutate(
  { planId, period, acceptances: { sofiTermsVersion: versionOf('terms'), dataPolicyVersion: versionOf('privacy') } },
  {
    onSuccess: (checkout) => {
      close();  // Radix Dialog traps focus and blocks pointer events outside: the Wompi widget would be unusable
      openCheckout(checkout, (ref) => navigate(`/settings/billing/return?ref=${encodeURIComponent(ref)}`))
        .catch(() => toast.error('No pudimos abrir la ventana de pago. Revisa tu conexión e intenta de nuevo.'));
    },
    onError: (error) => { if (isTermsConflict(error)) resetAcceptances(); }, // toast + terms refetch in the hook
  },
);
```

`isTermsConflict(error)`: 409 cuyo `message` es «Los términos cambiaron; acéptalos de nuevo» (el
mensaje del contrato; el resto de 409 no tocan las casillas). `useCreateAttempt` ya muestra el
mensaje del backend (`motivo`) e invalida `terms`.

**`usePurchaseUrl`:** con `useSearchParams`: si `plans === 'open'` al montar o al cambiar, llama
`openPurchase()`; cuando el store pasa a `open: false` y el parámetro sigue, lo quita con
`setSearchParams(next, { replace: true })`. HU-BILL-09 solo navega a esa URL.

### 3.7 Hooks

- `useTerms`: `staleTime: 5 * 60_000` (ya no hay tokens que roten).
- `useSaveFiscalProfile`: igual; la pantalla decide avanzar o cerrar en `onSuccess` del `mutate`.
- `BILLING_KEYS` y el resto sin cambios. Tras volver de Wompi, `BillingReturnPage` ya invalida lo
  necesario (sin cambios).

### 3.8 Regla 7

Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` **antes** de
escribir `CurrentPlanCard`, `BillingEmptyState`, `FiscalProfileSummary`, `PurchaseDialog`,
`PurchaseStepper`, los pasos, `FiscalProfileForm`, `LegalAcceptance`, `CheckoutSummary` y la página.
Tokens semánticos, light y dark, foco visible, transición entre pasos ≤ 200 ms `ease-out` con
`motion-reduce:transition-none`, botones con estado pending sin salto de layout. Si falta `Collapsible`
no se instala: se usa el `Accordion` vendorizado.

## 4. Notas

- **Por qué la regla de mejora usa `obtenerSuscripcion`.** Es la lectura scoped y perezosa existente;
  el `tenantId` es el del token. `Plan` es catálogo global (sin scope), como en el resto del feature.
- **`tier` ausente → sin restricción.** El script de HU-SAAS-04 da `tier` a los planes legados y Zod lo
  exige en los nuevos; si aun así falta, no se inventa un orden (ADR 0024 §1). Un plan sin `tier`
  borrado o legado no bloquea al admin.
- **`daysRemaining` con `activa` pasada.** Entre que vence y el barrido de HT-PAY-03 la marca `vencida`,
  la suscripción puede seguir `activa` con fecha pasada: `0` días, y para la regla de mejora y la UI ya
  no es vigente (no se deshabilitan niveles).
- **Card del plan contratado y precio.** Muestra el precio de lista **actual** del periodo contratado
  (lo que costaría renovar). Lo pagado está en el historial. Un plan activado a mano sin precio de ese
  periodo cae a la card completa o, sin precios, al texto de DSN-05 «Sin precios de cobro».
- **El Widget y el `Dialog`.** Radix bloquea la interacción fuera del contenido modal; por eso el modal
  se cierra antes de `openCheckout`. Si el Widget se cierra sin pagar, el usuario vuelve a la página y
  reabre con «Ver planes».
- **Pendiente previo.** La reutilización del intento `PENDIENTE` (HU-BILL-02 decisión 7) no cambia; un
  pendiente creado antes con tokens se compara por plan, periodo, monto y fiscal, no por aceptaciones.
- **Sandbox (CA 19).** Lo verifica Johan (o quien implemente) abriendo el Widget en `test` con una
  referencia sin `acceptance_token`. Si el Widget no pidiera la aceptación de Wompi, se aplica el
  respaldo del ADR 0024 en otra spec antes de mergear esta.
- **Logs.** `createAttempt` no añade logs con PII; el 409 de nivel no se loguea (es esperado).
- **Migración.** Ninguna: el cambio de esquema es relajar un `required`; los campos nuevos de la API
  son aditivos excepto `/terms` (pierde `wompi`) y el body de `/attempts`, que se cambian junto con el
  frontend en esta rama.

## 5. Verificación

```
pnpm --filter @sofiapp/api typecheck
pnpm --filter @sofiapp/api test
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint
pnpm --filter @sofiapp/web test
rg "wompiAcceptanceToken|wompiPersonalDataToken|PeriodToggle|PlanOptionCard|SubscriptionSummaryCard|wompiTerms|wompiData" apps   # vacío (salvo modelo/fixtures legados de tokens en español)
```

Más el checklist de PR de `docs/multi-tenancy.md` §9. Sin Playwright: Johan verifica en el navegador
(light y dark, card destacada dentro del `Dialog`, Widget de sandbox).

| CA | Dónde se cubre |
|---|---|
| 1, 2 | 2.3, 2.5, 2.8 · `billing-attempt.service.test.ts`, `billing.routes.test.ts` |
| 3 | 2.1, 2.2 · `payment.service.test.ts` |
| 4 | 2.5, 2.9 · `billing.routes.test.ts` |
| 5, 6, 7 | 2.4, 2.8 · `billing-plan-rules.test.ts`, `billing-attempt.service.test.ts` |
| 8 | 2.4, 2.6, 2.7 · `billing-plan-rules.test.ts`, `billing.routes.test.ts` |
| 9 | 2.6 · `billing.routes.test.ts` |
| 10, 11, 12 | 3.3, 3.5 · `BillingPage.test.tsx`, `plan-eligibility.test.ts` |
| 13, 14, 15, 16 | 3.4, 3.6 · `PurchaseDialog.test.tsx`, `billing.test.tsx` |
| 17 | 3.6 · `BillingPage.test.tsx`, `billing.test.tsx` (retorno) |
| 18 | 3.8 · regla 7, revisión visual de Johan |
| 19 | 4 · prueba manual en sandbox + `docs/integrations/wompi.md` |
| 20 | 2.7, 2.8 · `billing.isolation.test.ts` |
| 21 | §5 |
