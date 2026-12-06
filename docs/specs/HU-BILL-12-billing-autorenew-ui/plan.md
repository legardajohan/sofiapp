# HU-BILL-12 — Plan técnico

> CÓMO se implementa `spec.md`. Respeta el `CLAUDE.md` raíz (reglas 7 y 8), `apps/frontend/CLAUDE.md`
> (UI kit shadcn, tokens semánticos, `apiClient` único sin prefijo `/api`, TanStack Query para estado
> de servidor, Zustand solo para UI) y el ADR 0026. Rama `feat/HU-BILL-12`, que parte de `develop`
> (HU-BILL-04 ya fusionada). Solo frontend: el patrón de 6 archivos del backend no aplica y no hay
> dependencias nuevas.

## 0. Modo de tokenización del Widget: opción B, verificar en sandbox antes del adaptador

Decidido (spec, decisión 14): Widget por `<script data-widget-operation="tokenize">` dentro de un
`<form>`, el único modo de tokenización que documenta Wompi (fuentes de pago, «Widget en modo de
tokenización», consultado el 2026-12-05). `WidgetCheckout` de JS no tokeniza (su callback solo trae
`result.transaction`), así que `lib/wompi-widget.ts` y `openCheckout` no sirven para esto. La
documentación no dice el nombre del campo del token ni el prefijo de sandbox. Antes de escribir
`lib/wompi-tokenize.ts`, en sandbox con `pub_test_…` y la tarjeta 4242:

1. Montar el `<form>` con el `<script>` (`data-render="button"`, `data-widget-operation="tokenize"`,
   `data-public-key`) en una página de prueba local (sin commit) y anotar:
   - el **nombre del campo** que agrega el Widget con el token (y qué otros campos agrega, que se
     descartan);
   - el **prefijo** del token de sandbox (debe cumplir `^tok_(test|prod)_`, la regex del backend);
   - **cómo envía** el formulario: evento `submit` (`requestSubmit`, clic en un `submit`) o
     `HTMLFormElement.submit()`, que no dispara el evento;
   - si el botón que pinta el script abre el Widget con un `click()` programático;
   - si el Widget avisa de alguna forma cuando se cierra sin tokenizar;
   - si convive con el `widget.js` que ya cargó `loadWidget()` para pagar (mismo `src`);
   - los orígenes que carga (para la CSP, §3).
2. Con el token, `POST /api/billing/payment-method` debe responder `201`.
3. Anotar todo en `docs/integrations/wompi.md` §12.1 (cerrar el ⚠️) y fijar el nombre del campo en
   una constante de `lib/wompi-tokenize.ts`.
4. **Detenerse y devolver `NEEDS_DECISION`** si el token no se puede leer sin navegar, si el prefijo
   de sandbox no cumple la regex del backend o si el Widget no se puede abrir sin pintar el botón de
   Wompi dentro del diálogo (eso cambiaría la decisión 3 y el CA 4). El respaldo es **C, el Web
   Checkout** (ADR 0026 §2), que cambia los CA 3–6 y se decide con Johan. Nunca un formulario propio
   de tarjeta ni `POST /v1/tokens/cards`.

## 1. Archivos a crear / tocar

```
apps/frontend/src/features/billing/
├── types/
│   ├── index.ts                                # TOCAR: tipos espejo de HU-BILL-04 (§2.1)
│   └── wompi-widget.d.ts                       # SIN CAMBIOS: el modo <script> no usa la API JS
├── api.ts                                      # TOCAR: 4 funciones nuevas (§2.2)
├── hooks/
│   └── useBilling.ts                           # TOCAR: clave payment-method + 4 hooks (§2.3)
├── lib/
│   ├── wompi-widget.ts                         # SIN CAMBIOS: sigue solo para pagar (openCheckout)
│   ├── wompi-tokenize.ts                       # NUEVO: tokenizeCard(publicKey), form + <script> (§2.4)
│   ├── wompi-tokenize.test.ts                  # NUEVO
│   ├── auto-renew.ts                           # NUEVO: reglas puras (§2.5)
│   ├── auto-renew.test.ts                      # NUEVO
│   └── format.ts                               # TOCAR: formatCardExpiry, CARD_BRAND_LABEL
├── components/
│   ├── auto-renew/
│   │   ├── AutoRenewSection.tsx                # NUEVO: contenedor de la sección
│   │   ├── SavedCardSummary.tsx                # NUEVO: marca, últimos 4, vencimiento, acciones
│   │   ├── SavedCardDialog.tsx                 # NUEVO: autorización + línea Wompi + Widget + guardado
│   │   ├── RemoveCardDialog.tsx                # NUEVO: AlertDialog de eliminar
│   │   ├── AutoRenewSwitch.tsx                 # NUEVO: Switch + Label + Tooltip
│   │   ├── RenewalNotices.tsx                  # NUEVO: Alert por aviso + CTA
│   │   ├── useSavedCardFlow.ts                 # NUEVO: estado local del diálogo y orquestación Widget → POST
│   │   └── AutoRenewSection.test.tsx           # NUEVO
│   ├── CurrentPlanCard.tsx                     # TOCAR: prop chargeInProgress (deshabilita y explica)
│   ├── PaymentHistoryTable.tsx                 # TOCAR: badge «Cobro automático»
│   └── PaymentHistoryTable.test.tsx            # NUEVO (o en BillingPage.test)
├── pages/
│   ├── BillingPage.tsx                         # TOCAR: monta AutoRenewSection; pasa chargeInProgress
│   └── BillingPage.test.tsx                    # TOCAR: fixtures con autoRenew/renewal; sección visible/oculta
└── billing.test-fixtures.ts                    # TOCAR: subscription con autoRenew/renewal; paymentMethodView

apps/frontend/
├── vercel.json                                 # TOCAR solo si §0 encuentra orígenes nuevos (§3, CSP)
└── src/lib/vercel-config.test.ts               # TOCAR en ese caso

docs/integrations/wompi.md                      # TOCAR: §12.1 con lo verificado
apps/frontend/CLAUDE.md                         # TOCAR: nota «Cobro automático (HU-BILL-12)»
PRUEBA-MANUAL-PASARELA.md                       # TOCAR: §2 y §4 por la UI
```

`components/ui/`: `dialog`, `alert-dialog`, `switch`, `tooltip`, `alert`, `badge`, `button`,
`checkbox`, `label` y `skeleton` ya están vendorizados. No hay que instalar nada.

## 2. Contratos

### 2.1 Tipos (`types/index.ts`, espejo de `apps/backend/src/features/billing/billing.types.ts`)

```ts
export type PaymentOrigin = 'checkout' | 'renewal';
export type CardBrand = 'VISA' | 'MASTERCARD';
export type RenewalIssueCode = 'price_missing' | 'plan_inactive';

export interface IRenewalFailure {
  attempt: 1 | 2;
  failedAt: string;
  /** When the single retry runs; null when no retry is left. */
  retryAt: string | null;
}

export interface IRenewalStatus {
  nextChargeAt: string | null;
  /** ADR 0005: money as a string. */
  nextChargeAmountCop: string | null;
  inProgress: boolean;
  lastFailure: IRenewalFailure | null;
  issue: RenewalIssueCode | null;
  cardExpiresBeforeNextCharge: boolean;
}

export interface ISavedCard {
  id: string;
  brand: CardBrand;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  createdAt: string;
}

export interface IPaymentMethodView {
  card: ISavedCard | null;
  legal: {
    recurring: { url: string; version: string };
    wompi: { termsUrl: string; personalDataUrl: string } | null;
  };
}

export interface SavePaymentMethodPayload {
  cardToken: string;
  recurringAuthorizationVersion: string;
}

// ISubscription gains:  autoRenew: boolean; renewal: IRenewalStatus;
// IPaymentHistoryItem gains: origin: PaymentOrigin;
```

### 2.2 API (`api.ts`, rutas sin `/api`)

```ts
/** The backend may poll Wompi up to 10 s: more than the apiClient default (10 s). */
export const SAVE_CARD_TIMEOUT_MS = 30_000;

export async function fetchPaymentMethod(): Promise<IPaymentMethodView>;          // GET    /billing/payment-method
export async function savePaymentMethod(p: SavePaymentMethodPayload): Promise<ISavedCard>; // POST /billing/payment-method, { timeout: SAVE_CARD_TIMEOUT_MS }
export async function removePaymentMethod(): Promise<void>;                        // DELETE /billing/payment-method
export async function setAutoRenew(enabled: boolean): Promise<ISubscription>;      // PATCH  /billing/subscription/auto-renew, { enabled }
```

### 2.3 Hooks (`hooks/useBilling.ts`)

```ts
BILLING_KEYS.paymentMethod = ['billing', 'payment-method'];

export function usePaymentMethod(options?: { enabled?: boolean }): UseQueryResult<IPaymentMethodView>;
// staleTime 30 s. No refetchInterval.

export function useSavePaymentMethod(): UseMutationResult<ISavedCard, unknown, SavePaymentMethodPayload>;
// retry: 0. onSuccess: invalidate paymentMethod + subscription; toast «Tarjeta guardada».
// onError: NO toast here: the dialog shows the error in place (spec decision 5).
// gcTime: 0. The flow calls reset() after settling so the token never stays as `variables` in the
// MutationCache (CA 6).

export function useRemovePaymentMethod(): UseMutationResult<void, unknown, void>;
// onSuccess: invalidate paymentMethod + subscription; toast «Tarjeta eliminada. El cobro automático quedó apagado».
// onError: 404 → invalidate both; toast motivo(error, 'No pudimos eliminar la tarjeta.').

export function useSetAutoRenew(): UseMutationResult<ISubscription, unknown, boolean>;
// onSuccess: setQueryData(subscription, data); toast activado/desactivado.
// onError: toast motivo(...); invalidate paymentMethod + subscription + profile.
```

Nota CA 6: TanStack guarda `variables` en el `MutationCache` hasta que la mutación se recolecta. Para
que el token no quede ahí, `useSavedCardFlow` llama a `mutateAsync` y, al terminar (éxito o error),
a `reset()`; la mutación se crea con `gcTime: 0`. El test de CA 6 recorre
`queryClient.getMutationCache().getAll()` y `getQueryCache().getAll()` buscando `tok_`.

### 2.4 Adaptador del Widget (`lib/wompi-tokenize.ts`)

```ts
const WIDGET_SRC = 'https://checkout.wompi.co/widget.js';
/** Name of the field the widget appends with the token. Verified in sandbox (§0); not documented. */
const TOKEN_FIELD = '<from §0>';
const CARD_TOKEN = /^tok_(test|prod)_[A-Za-z0-9_-]{1,120}$/;  // same shape the backend validates

export type TokenizeResult = { status: 'token'; token: string } | { status: 'closed' };

/**
 * Opens Wompi's widget in tokenization mode (ADR 0026 §2) through the documented
 * `<form><script data-widget-operation="tokenize"></form>` embed. Card data stays in Wompi's iframe:
 * this module only ever reads the single-use token field. It never logs nor stores it.
 */
export async function tokenizeCard(publicKey: string): Promise<TokenizeResult>;

/** Pure: reads TOKEN_FIELD from the submitted form data; missing or invalid → null. */
export function extractCardToken(data: FormData): string | null;
```

Funcionamiento (opción B, spec decisión 14):

- Crea un contenedor propio en `document.body`, **fuera** del `Dialog` de Radix (que ya está cerrado
  en el estado `widget`), visualmente oculto (`sr-only` o equivalente; no `display: none` si §0 ve que
  impide el clic), con un `<form method="POST">` y, dentro, un `<script>` **nuevo** con `src =
  WIDGET_SRC`, `data-render="button"`, `data-widget-operation="tokenize"` y `data-public-key`. No
  reutiliza `loadWidget()`: el script lee sus `data-*` del propio elemento, así que cada llamada monta
  el suyo. El `action` es una ruta del mismo origen (cubierta por `form-action 'self'`); nunca se
  llega a enviar.
- Cuando el script pinta su botón, lo pulsa con `click()` para abrir el Widget (§0 confirma que
  funciona; si no, se detiene, ver §0.4).
- **Intercepta el envío sin navegar:** listener de `submit` en el formulario con `preventDefault()`
  y, si §0 muestra que el Widget llama a `HTMLFormElement.submit()` (que no dispara el evento),
  además se sustituye ese método en **la instancia** del formulario por uno que no navega. En ambos
  caminos se construye `new FormData(form)` y se pasa a `extractCardToken`.
- `extractCardToken` lee **solo** `TOKEN_FIELD` y lo valida con `CARD_TOKEN`; ignora los demás campos
  que agregue el Widget. `null` → `tokenizeCard` lanza `Error('Invalid card token')` (mensaje fijo,
  sin el valor).
- Siempre (token, cierre o error) desmonta el contenedor, con lo que el campo del token sale del DOM.
- Si el Widget avisa del cierre sin tokenizar → `{ status: 'closed' }`. Si §0 muestra que no avisa, el
  flujo queda a la espera y el diálogo ofrece «Cancelar», que desmonta el contenedor.
- Nunca `console.*` con lo que entrega el Widget.

### 2.5 Reglas puras (`lib/auto-renew.ts`)

```ts
export type AutoRenewBlock = 'no-card' | 'fiscal-incomplete';

export interface AutoRenewAvailability {
  /** Whether the switch is interactive. */
  canToggle: boolean;
  /** Why it cannot be turned on; null when it can (or when it is already on). */
  block: AutoRenewBlock | null;
}

export function getAutoRenewAvailability(input: {
  autoRenew: boolean;
  hasCard: boolean;
  fiscalComplete: boolean;
}): AutoRenewAvailability;
// autoRenew → { canToggle: true, block: null }   (turning off is always allowed)
// !hasCard → { false, 'no-card' }; !fiscalComplete → { false, 'fiscal-incomplete' }; else { true, null }

export const AUTO_RENEW_BLOCK_TEXT: Record<AutoRenewBlock, string>;

export type RenewalNotice =
  | { kind: 'issue'; code: RenewalIssueCode; validUntil: string | null; period: PeriodoCobro | null }
  | { kind: 'failed'; retryAt: string | null; validUntil: string | null }
  | { kind: 'in-progress' }
  | { kind: 'card-expiring' };

/** Order: issue, failed, in-progress, card-expiring. Only for `activa`. Legacy fields read here only. */
export function getRenewalNotices(sub: ISubscription): RenewalNotice[];
// estado !== 'activa' → []
// autoRenew && issue → issue
// autoRenew && !issue && lastFailure → failed
// inProgress → in-progress
// cardExpiresBeforeNextCharge → card-expiring

export type NextChargeText = { kind: 'scheduled'; at: string; amountCop: string | null } | { kind: 'imminent' } | null;

export function getNextChargeText(sub: ISubscription, now: Date): NextChargeText;
// !autoRenew || !nextChargeAt → null
// nextChargeAt > now → scheduled
// else if !inProgress && !lastFailure && !issue → imminent; else null

export function isSectionVisible(sub: ISubscription | undefined, hasCard: boolean): boolean;
// sub?.estado === 'activa' || hasCard
```

`format.ts`: `CARD_BRAND_LABEL: Record<CardBrand, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard' }`,
`formatCardExpiry(m, y)` → `'12/2030'` o `null`, y `formatDateTime(iso)` para `retryAt` (fecha y
hora en Bogotá, p. ej. «6 dic 2026, 10:00 a. m.»).

### 2.6 Componentes

**`AutoRenewSection`** (`<section aria-labelledby="auto-renew">`, encabezado «Cobro automático»):
recibe `subscription`, `plans`, `fiscalComplete`; usa `usePaymentMethod()`. Pinta, en orden:
`RenewalNotices`, `SavedCardSummary` (o `Skeleton` mientras carga; si la query falla, una línea con
«Reintentar»), `AutoRenewSwitch` (solo con `estado === 'activa'`) y la línea del próximo cobro. Monta
`SavedCardDialog` y `RemoveCardDialog`, con su estado abierto/cerrado en estado local del componente
(no global: no se comparte con otra pantalla).

**`SavedCardSummary`**: con tarjeta, ícono `CreditCard` de `lucide-react`, «Visa •••• 4242» con
`tabular-nums`, «Vence 12/2030» en `text-muted-foreground`, y botones `outline` «Cambiar» y `ghost`
destructivo «Eliminar». Sin tarjeta, texto vacío y `Button` «Agregar tarjeta». Sin llave pública, los
botones de alta/cambio van deshabilitados con `Tooltip` «El pago con tarjeta no está configurado».

**`SavedCardDialog`** (`Dialog`), estados de `useSavedCardFlow`:

| Estado | Contenido |
|---|---|
| `consent` | Título «Agregar tarjeta» / «Cambiar tarjeta»; texto de reemplazo en cambio; `Checkbox` + `Label` de autorización recurrente con enlace (`target="_blank" rel="noopener noreferrer"`) y «Versión {version}»; línea de Wompi con dos enlaces, o el aviso de error con «Reintentar» (`refetch`); nota «Solo Visa y Mastercard. Escribes la tarjeta en Wompi: SofiApp nunca ve el número»; `Button` «Continuar con Wompi» |
| `widget` | Diálogo cerrado; el Widget de Wompi está abierto |
| `saving` | Diálogo abierto, sin cerrar con `Esc`/clic fuera; spinner y «Validando tu tarjeta con tu banco. Puede tardar unos segundos» (`aria-live="polite"`) |
| `error` | Mensaje (`Alert` destructivo, `role="alert"`) y «Intentar con otra tarjeta» (vuelve a `consent` con la casilla marcada, salvo 409 de versión) y «Cerrar» |

`useSavedCardFlow(view)`:

```ts
type FlowState = 'idle' | 'consent' | 'widget' | 'saving' | 'error';
// start(mode: 'add' | 'change') → consent
// continue(): requires accepted && view.legal.wompi && publicKey
//   → widget; const r = await tokenizeCard(publicKey)
//   → r.status === 'closed' ? idle : saving → await save.mutateAsync({ cardToken: r.token, recurringAuthorizationVersion: view.legal.recurring.version })
//   → success: idle (dialog closes) · error: classify(error) → error state with message
//   `r` and the token are local consts; nothing is stored in state except the message.
// classify(error): 409 + version message → refetch paymentMethod, accepted = false, fixed message;
//   others → motivo(error, 'No pudimos guardar tu tarjeta. Intenta de nuevo.')
```

Para distinguir el `409` de versión del de guardado concurrente sin depender del texto, se usa el
`code`/`message` que devuelve el backend: el de versión es el único `409` cuyo mensaje empieza por
«La autorización de cobro recurrente cambió» (`AppError` de HU-BILL-04 §2.7). Se compara con una
constante en `auto-renew.ts`; si el backend no trae `code` propio, esa constante es el único
acoplamiento con el texto y queda documentada.

**`RemoveCardDialog`** (`AlertDialog`): textos de la decisión 7; la acción usa `buttonVariants({
variant: 'destructive' })` y queda en `pending` (deshabilitada, «Eliminando…») mientras responde.

**`AutoRenewSwitch`**: `Switch` con `id="auto-renew"` y `Label htmlFor`; la descripción con
`aria-describedby`. Si `!canToggle`, el `Switch` va `disabled` dentro de un `<span tabIndex={0}>` que
es el `TooltipTrigger asChild`. `checked = subscription.autoRenew`; `onCheckedChange(v) →
setAutoRenew.mutate(v)`; `disabled` también mientras `isPending`.

**`RenewalNotices`**: un `Alert` por aviso (`variant` `destructive` para `issue` y `failed`, `warning`
para `card-expiring`, `default` para `in-progress`), con ícono de `lucide-react`, título corto y
descripción; los CTA son `Button size="sm"`:
- `issue` → «Ver planes» → `openPurchase()`;
- `failed` → «Pagar ahora» → `openPurchase(renewableSelection(plans, sub))`;
- `card-expiring` → «Cambiar tarjeta» → `start('change')`.
Fechas con `formatDate` (`validUntil`) y `formatDateTime` (`retryAt`); periodo con `PERIOD_LABEL`.

**`CurrentPlanCard`**: prop `chargeInProgress?: boolean`. Con `true`, «Renovar» y «Mejorar plan» van
`disabled` dentro de un envoltorio con `Tooltip` «Estamos procesando el cobro automático de tu plan».

**`PaymentHistoryTable`**: en la celda «Plan», `<span>{name}</span>` y, si `origin === 'renewal'`,
`<Badge variant="outline">Cobro automático</Badge>` (`ml-2`, `whitespace-nowrap`).

**`BillingPage`**: `const card = usePaymentMethod()`; monta `AutoRenewSection` si
`isSectionVisible(sub, !!card.data?.card)`, tras el plan actual; pasa
`chargeInProgress={sub.renewal.inProgress}` a `CurrentPlan`. El `loadFailed` de la página no incluye
la tarjeta (la sección maneja su propio error).

### 2.7 Diseño (regla 7)

- Se invocan las tres skills antes de escribir `AutoRenewSection` y sus hijos, y antes de tocar
  `CurrentPlanCard` y `PaymentHistoryTable`. Criterios mínimos ya fijados: jerarquía (aviso arriba,
  luego tarjeta, luego switch), copy corto y en segunda persona, foco visible en todos los
  disparadores (incluido el envoltorio del switch), estados `pending` explícitos, transiciones ≤ 200 ms
  con `motion-reduce:transition-none`, nada de colores arbitrarios (`text-warning`, `bg-warning-subtle`,
  `text-destructive`, `bg-muted`, `border-border`…), y revisión en light y dark.
- Sin logotipos de marca descargados: la marca va como texto («Visa», «Mastercard»). Si las skills
  piden un ícono, se usa `CreditCard` de `lucide-react`.

## 3. Notas y riesgos

- **Foco del Widget y del `Dialog`.** El `Dialog` de Radix atrapa el foco y bloquea los clics fuera;
  el Widget de Wompi monta su propio modal en un iframe. Por eso el diálogo se cierra antes de abrir el
  Widget y se reabre en `saving`. El estado del flujo vive en `useSavedCardFlow`, no en el diálogo.
- **Timeout.** El `POST` puede tardar: `obtenerTokensAceptacion` + crear la fuente + hasta 10 s de
  consulta + `GET` de la fuente. 30 s cubre el peor caso con margen. Un timeout del cliente no
  significa que la tarjeta no se guardó: el estado de error dice «No sabemos si se guardó tu tarjeta.
  Revisa en unos segundos» y revalida `payment-method` antes de ofrecer otro intento.
- **CSP.** La de `vercel.json` (HT-PAY-05) ya cubre el modo B: `script-src` y `frame-src` admiten
  `https://checkout.wompi.co`, `connect-src` admite `https://*.wompi.co` y `form-action` admite
  `'self'` y `https://checkout.wompi.co`. El formulario no navega y su `action` es del mismo origen,
  así que no hace falta otro destino en `form-action`. Si §0 ve otros orígenes (por ejemplo, un
  `script-src` o `frame-src` distinto que cargue el modo tokenización), se agregan a `vercel.json` y
  a `vercel-config.test.ts` con el mismo criterio de lista cerrada; si no, los dos quedan sin cambios
  y su test sigue en verde. Nada de `'unsafe-inline'` en `script-src`: el `<script>` se crea con
  `src`, no inline.
- **Token en el DOM.** Mientras el formulario está montado, el campo del token vive en el DOM. El
  adaptador lo desmonta al leerlo (o al cerrar o fallar), y el token no se copia a ningún otro sitio.
- **Token de un uso.** Wompi no acepta el mismo token dos veces; por eso no hay reintento ni botón
  «Reintentar» con el mismo token: todo nuevo intento pasa por el Widget.
- **`legal.wompi: null`.** Si Wompi no responde al leer los `permalink`, el backend tampoco podrá crear
  la fuente (usa el mismo `GET /merchants/info`). Bloquear antes del Widget evita que la persona escriba
  su tarjeta para nada.
- **Entornos.** `VITE_WOMPI_PUBLIC_KEY` (`pub_test_`/`pub_prod_`) debe corresponder a `WOMPI_ENV` del
  backend; si no, el backend responde `400` «Token de tarjeta inválido». Se menciona en la guía manual.
- **Acoplamiento con el texto del 409 de versión.** Ver §2.6. Alternativa limpia (un `code` propio en el
  backend) queda fuera: no se cambia el backend en esta spec.
- **Banner global.** `BillingNoticeBanner` sigue avisando «tu plan vence en N días» fuera de Facturación
  aunque el cobro automático esté encendido. No se toca (fuera del plan); se deja anotado como posible
  ajuste.
- **`nextChargeAt` en el pasado.** Ocurre dentro de la ventana de `RENEWAL_DAYS_BEFORE` antes de que el
  barrido (cada hora) cree el cobro. La UI lo dice como «en las próximas horas» y no muestra una fecha
  pasada.

## 4. Verificación

- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` · `pnpm --filter @sofiapp/web test`.
- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test` (sin cambios, siguen en
  verde).
- `rg -n "tokens/cards|cc-number|cc-csc|cc-exp" apps/frontend/src` → sin resultados (CA 19).
- Checklist de `docs/multi-tenancy.md` §9 aplicable a frontend: ninguna petición nueva envía
  `tenantId` (CA 20).
- Sin Playwright (memoria del proyecto): dejar a Johan la lista de casos de la guía manual §2–§4 para
  revisar en el navegador con sandbox, en light y dark.
