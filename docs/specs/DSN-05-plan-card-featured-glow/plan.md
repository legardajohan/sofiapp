# DSN-05 — Plan técnico

> El CÓMO de `spec.md`. Manda el `CLAUDE.md` raíz (regla 7: skills de diseño + shadcn + light/dark;
> regla 8: código en inglés, UI en español) y `apps/frontend/CLAUDE.md` (UI kit, tokens semánticos,
> apiClient único, TanStack Query para datos del servidor). Solo frontend: no hay patrón de 6 archivos
> del backend ni montaje en `app.ts`.

## Archivos a crear / tocar

```
apps/frontend/src/
├── index.css                                          ← RETIRAR .plan-card-glow/.plan-card--anual,
│                                                        sus keyframes y --plan-anual-* (:root y .dark);
│                                                        AÑADIR @property + .featured-glow (D5)
├── components/billing/                                ← NUEVA carpeta (compartida entre features)
│   ├── plan-card.types.ts                             ← NUEVO: PlanCardData, PlanCardPrice, PlanCardCapabilities, props
│   ├── plan-card.periods.ts                           ← NUEVO: availablePeriods, resolveInitialPeriod, PERIOD_TEXT
│   ├── FeaturedGlow.tsx                               ← NUEVO: envoltorio del borde + «Recomendado»
│   ├── PlanCapabilities.tsx                           ← NUEVO: lista con íconos lucide
│   ├── PlanCard.tsx                                   ← NUEVO: display | selectable, Select de periodo
│   ├── PlanCard.test.tsx                              ← NUEVO
│   └── index.ts                                       ← NUEVO: barrel (PlanCard, FeaturedGlow, tipos)
├── features/admin-plans/
│   ├── types/domain.ts                                ← AMPLIAR: IPlan.tier/featured/savingsPct, PlanSavings
│   ├── types/api.ts                                   ← AMPLIAR: CreatePlanPayload.tier/featured, UpdatePlanPayload.tier?/featured?
│   ├── pricing.ts                                     ← RETIRAR ahorroVsMensual; AÑADIR monthlyEquivalentCop
│   ├── pricing.test.ts                                ← AJUSTAR: fuera ahorroVsMensual, vectores de monthlyEquivalentCop
│   ├── lib/to-plan-card.ts                            ← NUEVO: adminPlanToCardData(IPlan)
│   ├── lib/to-plan-card.test.ts                       ← NUEVO
│   ├── components/PlanCards.tsx                       ← REESCRIBIR sobre PlanCard (display)
│   ├── components/PlanCards.test.tsx                  ← NUEVO: brillo por featured, no por periodo
│   ├── components/PlanTable.tsx                       ← AJUSTAR: ahorro desde plan.savingsPct
│   ├── components/PlanForm.tsx                        ← AMPLIAR: Nivel (Input) + Plan destacado (Switch)
│   ├── components/PlanForm.test.tsx                   ← NUEVO: payload con tier/featured
│   └── pages/AdminPlansPage.tsx                       ← AJUSTAR: mensaje del backend al guardar; currentFeaturedName
└── features/billing/
    ├── types/index.ts                                 ← AMPLIAR: ICatalogPrice.savingsPct, ICatalogPlan.tier/featured
    ├── lib/to-plan-card.ts                            ← NUEVO: catalogPlanToCardData(ICatalogPlan)
    └── lib/to-plan-card.test.ts                       ← NUEVO
```

No se instala nada: `card`, `select`, `badge`, `radio-group`, `switch`, `input`, `label` ya están en
`src/components/ui/`. No se tocan `PlanOptionCard`, `PeriodToggle` ni `BillingPage` (los reemplazan
HU-SAAS-05 y HU-BILL-08). No hay cambios en `src/api/admin-plans.ts`: los payloads crecen por tipo.

## Contratos

### Espejo de tipos (lo que entrega HU-SAAS-04)

```ts
// features/admin-plans/types/domain.ts
export type PlanSavings = Record<PeriodoCobro, number | null>;
export interface IPlan {
  /* ...existing... */
  tier: number | null;
  featured: boolean;
  /** Derived by the backend (ADR 0024 §3). `mensual` is always null. */
  savingsPct: PlanSavings;
}

// features/admin-plans/types/api.ts
export interface CreatePlanPayload { /* ...existing... */ tier: number; featured?: boolean; }
export interface UpdatePlanPayload { /* ...existing... */ tier?: number; featured?: boolean; }

// features/billing/types/index.ts
export interface ICatalogPrice { /* ...existing... */ savingsPct: number | null; }
export interface ICatalogPlan { /* ...existing... */ tier: number | null; featured: boolean; }
```

### Modelo de la card (`components/billing/plan-card.types.ts`)

La card no conoce ni `IPlan` ni `ICatalogPlan`: recibe un modelo neutro, en inglés. Los campos legados
se leen solo en los adaptadores (regla 8).

```ts
import type { PeriodoCobro } from '@sofiapp/shared';

export interface PlanCardPrice {
  /** COP, VAT included, decimal string (ADR 0005). */
  totalCop: string;
  /** null = not shown (never for mensual). */
  monthlyEquivalentCop: string | null;
  /** From the backend; null = no savings text. */
  savingsPct: number | null;
}

export interface PlanCardCapabilities {
  users?: number;
  admins?: number;
  messagesPerMonth?: number;
  leads?: number;
  campaignsPerMonth?: number;
  profiles?: number;           // count of perfilesPermitidos
}

export interface PlanCardData {
  id: string;
  name: string;
  description: string | null;
  featured: boolean;
  /** Only periods with a price. Missing key = period not offered. */
  prices: Partial<Record<PeriodoCobro, PlanCardPrice>>;
  capabilities: PlanCardCapabilities;
}

interface PlanCardBaseProps {
  plan: PlanCardData;
  /** Controlled period. Requires onPeriodChange. */
  period?: PeriodoCobro;
  /** Uncontrolled initial period; ignored if it has no price. */
  defaultPeriod?: PeriodoCobro;
  onPeriodChange?: (period: PeriodoCobro) => void;
  /** Extra badges next to the name (status, tier…). */
  badges?: React.ReactNode;
  /** Bottom slot (actions, notes). Rendered after the capabilities, separated by a border. */
  footer?: React.ReactNode;
  className?: string;
}

export interface PlanCardDisplayProps extends PlanCardBaseProps { mode: 'display'; }

export interface PlanCardSelectableProps extends PlanCardBaseProps {
  mode: 'selectable';
  /** Must be rendered inside a shadcn <RadioGroup>; the radio value is plan.id. */
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
  /** Visible text + aria-describedby on the radio (e.g. «Contáctanos para bajar de plan»). */
  disabledReason?: string;
}

export type PlanCardProps = PlanCardDisplayProps | PlanCardSelectableProps;
```

Unión discriminada por `mode`: TypeScript impide pasar `onSelect` en `display` o olvidarlo en
`selectable`.

### Periodos (`plan-card.periods.ts`)

```ts
export function availablePeriods(prices: PlanCardData['prices']): PeriodoCobro[];   // PERIODOS_COBRO order
export function resolveInitialPeriod(prices, defaultPeriod?: PeriodoCobro): PeriodoCobro | null;
export const PERIOD_TEXT: Record<PeriodoCobro, { label: string; perUnit: string }>;
// label: 'Mensual' | 'Trimestral' | 'Semestral' | 'Anual'; perUnit: '/ mes' | '/ trimestre' | '/ semestre' | '/ año'
```

En modo no controlado, si `plan.prices` cambia y el periodo actual deja de tener precio, la card vuelve
a `resolveInitialPeriod` (efecto sobre `availablePeriods`).

### `PlanCard.tsx` (estructura)

```
FeaturedGlow (active = plan.featured)
└── Card (shadcn) rounded-2xl bg-card — article (display) | div con onClick (selectable)
    ├── header
    │   ├── [selectable] RadioGroupItem value=plan.id id=… aria-labelledby=nameId aria-describedby=priceId reasonId
    │   ├── h3#nameId {plan.name}  ·  precio total (tabular-nums) + perUnit   ← misma línea (flex-wrap baseline)
    │   └── badges (ranura)
    ├── description (si hay)
    ├── fila de periodo: Select (≥ 2 periodos, aria-label «Periodo de {name}») | texto (1) | «Sin precios de cobro» (0)
    ├── p#priceId: «{Periodo}, IVA incluido · equivale a {X} al mes»
    ├── «Ahorras {N} % frente al mensual» (Badge variante success) si savingsPct !== null
    ├── PlanCapabilities
    ├── [disabled] p#reasonId {disabledReason}
    └── footer (ranura)
```

- **Formato:** `formatCurrency(Number(totalCop), 'COP')` de `src/lib/currency.ts` (solo formatea) y
  `formatEntero` de `src/lib/format.ts` para capacidades. La card no hace cuentas de dinero.
- **Selección en `selectable`:** el contenedor llama a `onSelect` en `onClick` solo si
  `!disabled` y `event.currentTarget.contains(event.target as Node)` y el objetivo no está dentro del
  bloque del `Select` (marcado con `data-plan-card-period`). La comprobación con `contains` es la que
  filtra los clics del `SelectContent`, que vive en un portal pero propaga por el árbol de React. El
  `RadioGroupItem` maneja teclado, foco (`focus-visible:ring-2 ring-ring`) y `disabled`; el
  `RadioGroup` de la pantalla que lo usa (HU-SAAS-05, HU-BILL-08) controla `value` y traduce
  `onValueChange` al `onSelect` de la card.
- **Estado visual:** `selected` → `border-primary` + `bg-primary/5` (como `PlanOptionCard`);
  `disabled` → `opacity-60`, `cursor-not-allowed` en la superficie, sin hover. Transiciones cortas
  `ease-out` (≤ 200 ms) con `motion-reduce:transition-none`; el cambio de precio puede llevar un
  fundido corto según `emil-design-eng`, también desactivado con `motion-reduce`.
- **Un `Select` por card**, con su propio estado: no hay store compartido; por eso cambiar el periodo
  de una no toca otra (CA 4). `onPeriodChange` nunca llama a `onSelect`.

### `PlanCapabilities.tsx`

| Clave | Ícono `lucide-react` | Texto |
|---|---|---|
| `users` | `Users` | «{n} usuarios» |
| `admins` | `ShieldCheck` | «{n} administradores» |
| `messagesPerMonth` | `MessageSquare` | «{n} mensajes al mes» |
| `leads` | `Target` | «{n} leads» |
| `campaignsPerMonth` | `Megaphone` | «{n} campañas al mes» |
| `profiles` | `IdCard` | «{n} perfiles» |

`<ul>` con íconos `aria-hidden="true"` y color `text-primary`; se omite la clave `undefined`.

### `FeaturedGlow.tsx`

```ts
interface FeaturedGlowProps {
  active: boolean;
  /** Default «Recomendado». */
  label?: string;
  className?: string;
  children: React.ReactNode;
}
export function FeaturedGlow(props: FeaturedGlowProps): React.ReactElement;
```

- `active: false` → `<div className={cn('relative rounded-2xl', className)}>{children}</div>` (mismo
  contenedor, sin efecto: el layout no salta al marcar o desmarcar).
- `active: true` → mismo contenedor + clase `featured-glow` + `data-featured="true"` y un `Badge`
  «Recomendado» centrado sobre el borde superior (`absolute -top-3 left-1/2 -translate-x-1/2`, `z-10`).
- La etiqueta es texto real (se lee con el lector de pantalla); el borde es decorativo.

### CSS global (`src/index.css`)

`@property` debe estar a nivel superior (fuera de `@layer`); la clase va en `@layer components`.
Valores **idénticos** a la referencia; solo cambian los nombres, con prefijo, porque Tailwind ya define
`@keyframes spin` (lo usa `animate-spin` de los `Loader2`) y un `--angle` global es demasiado genérico.

```css
@property --featured-glow-angle {
  syntax: '<angle>';
  initial-value: 0deg;
  inherits: false;
}

@keyframes featured-glow-spin {
  to { --featured-glow-angle: 360deg; }
}

@layer components {
  .featured-glow {
    position: relative;
    z-index: 1; /* keep the face above the gradient layers */
  }
  .featured-glow::after,
  .featured-glow::before {
    content: '';
    position: absolute;
    inset: -4px;
    z-index: -1;
    border-radius: inherit;
    background: conic-gradient(from var(--featured-glow-angle), #ff4545, #00ff99, #006aff, #ff0095, #ff4545);
    animation: featured-glow-spin 3s linear infinite;
    pointer-events: none;
  }
  .featured-glow::before {
    filter: blur(1.5rem);
    opacity: 0.8;
  }
  @media (prefers-reduced-motion: reduce) {
    .featured-glow::after,
    .featured-glow::before { animation: none; }
  }
}
```

- La cara es la `Card` hija con `bg-card` opaco (`rounded-[inherit]` o el mismo `rounded-2xl`): tapa el
  degradado y deja ver solo el anillo de 4 px y el halo. Se ve en light y dark sin variantes.
- Los hex del degradado viven solo aquí (CA 15): no son utilidades Tailwind arbitrarias.
- El halo desenfocado sobresale ~1,5 rem: las grillas que pinten cards llevan `gap-6` y padding, y un
  contenedor con `overflow-hidden` lo recortaría (nota para el `Dialog` de HU-BILL-08).

### Adaptadores

```ts
// features/admin-plans/lib/to-plan-card.ts
export function adminPlanToCardData(plan: IPlan): PlanCardData;
// prices: for each period with precios[p] !== null →
//   { totalCop: precios[p], monthlyEquivalentCop: p === 'mensual' ? null : monthlyEquivalentCop(precios[p], p),
//     savingsPct: plan.savingsPct[p] ?? null }
// capabilities: users, admins (limites.administradores, may be undefined), messagesPerMonth, leads,
//   campaignsPerMonth, profiles: perfilesPermitidos?.length (undefined if empty/absent)

// features/billing/lib/to-plan-card.ts
export function catalogPlanToCardData(plan: ICatalogPlan): PlanCardData;
// prices: { totalCop, monthlyEquivalentCop: p === 'mensual' ? null : monthlyEquivalentCop, savingsPct }
// capabilities: users, messagesPerMonth, leads, campaignsPerMonth (the admin catalog has no admins/profiles)
```

```ts
// features/admin-plans/pricing.ts
/** total / months, ROUND_HALF_UP to 2 decimals, in BigInt cents (same rule as the backend
 *  billing-catalog: redondearComercial(total.div(months))). null if `total` is not a valid decimal. */
export function monthlyEquivalentCop(total: string, period: PeriodoCobro): string | null;
```

Vectores: `321300` trimestral → `107100.00` (el mismo del test de rutas del backend); `100000`
trimestral → `33333.33`; `200000` trimestral → `66666.67`; `1142400` anual → `95200.00`; `'abc'` → `null`.

### Página de planes del superadmin

- **`PlanCards.tsx`:** `plans.map(p => <PlanCard mode="display" plan={adminPlanToCardData(p)} … />)`
  en `grid gap-6 sm:grid-cols-2 lg:grid-cols-3`, con:
  - `badges`: estado (`activo`/`inactivo`), «No pagable» (si `activo && !pagable`) y «Nivel {tier}» o
    «Sin nivel» (`Badge` `outline`).
  - `footer`: referencia de costeo USD ≈ COP (como hoy) y los botones Editar/Eliminar con su
    `AlertDialog` (se conservan textos y comportamiento). Los botones pasan a `Button` de shadcn
    `variant="ghost" size="icon"` con `aria-label`.
  - Se eliminan `glowClass`, `PLAN_ICONS` (ícono por posición) y `features()`.
  - Estado vacío sin cambios.
- **`PlanTable.tsx`:** el `−N %` sale de `plan.savingsPct[periodo]` (si no es `null`).
- **`PlanForm.tsx`:**
  - Estado: `tier: String(plan?.tier ?? '')`, `featured: plan?.featured ?? false`.
  - «Nivel» (`Input type="number" min={1} step={1} required`, `Label` + ayuda «1 = el más básico.
    Ordena el catálogo y define qué es subir de plan.»).
  - «Plan destacado» (`Switch` + `Label`), ayuda: «Lleva el borde brillante y la etiqueta
    “Recomendado”. Solo puede haber uno: al marcarlo, {currentFeaturedName} deja de serlo.» (sin
    nombre si no hay destacado o si es el mismo plan).
  - Payload: `tier: Number.parseInt(form.tier, 10)`, `featured: form.featured`, en crear y editar.
  - Nueva prop opcional `currentFeaturedName?: string`.
- **`AdminPlansPage.tsx`:** pasa `currentFeaturedName` (el `nombre` del plan con `featured` en `data`,
  distinto del que se edita). El error de guardado muestra `error.response.data.message` si es string
  (patrón de `LoginPage`/`flows/lib/errors.ts`) y si no, el texto genérico actual. Las mutaciones ya
  invalidan `['admin-plans']`, así que el destacado anterior se repinta sin brillo.

## Notas

- **Por qué un modelo neutro.** Las dos fuentes difieren (`precios` string legado vs `prices` con
  desglose; `limites` vs `limits`). Un adaptador por feature mantiene la card libre de campos legados y
  hace que HU-SAAS-05 y HU-BILL-08 solo llamen al adaptador ya probado.
- **Por qué `RadioGroupItem` y no `role="radio"` en toda la card.** El rol `radio` tiene hijos
  presentacionales: un `Select` dentro quedaría oculto para el lector de pantalla y sería un control
  interactivo anidado. La card entera sigue siendo clicable, pero el radio accesible es el
  `RadioGroupItem`, nombrado por el título del plan.
- **Periodo inicial = primero con precio** (normalmente mensual), por ser el orden de presentación;
  cada pantalla puede pasar `defaultPeriod` (p. ej. HU-BILL-08 podría abrir en el periodo contratado).
- **Ahorro.** La card nunca calcula `savingsPct`: lo muestra. El equivalente mensual del superadmin sí
  se deriva en el cliente porque `IPlanResponse` no lo trae; usa la regla del backend y está cubierto
  por vectores. No es un cálculo de descuento (D3 se cumple).
- **Destacado inactivo.** El Pro nuevo puede ser `featured` e inactivo: en la página del superadmin
  brilla igual (dice «inactivo» en sus badges). El catálogo del admin no lo muestra hasta activarlo.
- **Multi-tenancy.** Sin cambios de backend. La página `/admin/plans` ya está tras el guard de
  `superadmin` y el backend revalida con `authorize(['superadmin'])` (HU-SAAS-04, CA 11).
- **Soporte de `@property`.** Navegadores actuales (Chrome/Edge, Safari 16.4+, Firefox 128+). Sin
  soporte, el degradado no gira o no se pinta; la card sigue legible porque la cara es `bg-card`.

## Verificación

```bash
pnpm --filter @sofiapp/web test
pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint
# CA 11: no debe devolver nada
rg "plan-card-glow|plan-card--anual|plan-anual|plan-border-pan|plan-glow-pulse|glowClass|ahorroVsMensual" apps/frontend/src
```

Visual: Johan verifica en el navegador (memoria `feedback-live-verification`: sin Playwright) la página
de planes en light y dark, con y sin `prefers-reduced-motion`.
