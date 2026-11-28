# HU-BILL-02 — Plan técnico (CÓMO)

> **Nombres en inglés (regla 8, 2026-11-28).** Esta spec se escribió con nombres en español. El código
> implementado usa inglés; la tabla es el diccionario, y **el código manda** sobre los nombres de abajo.
>
> | Aquí (español) | Implementado (inglés) |
> |---|---|
> | `/api/billing/planes` · `suscripcion` · `perfil-fiscal` · `terminos` · `intentos` · `pagos` | `/plans` · `/subscription` · `/fiscal-profile` · `/terms` · `/attempts` · `/payments` |
> | `/settings/facturacion` · `/retorno` | `/settings/billing` · `/return` |
> | `tenant.perfilFiscal` · `payment.datosFiscales` | `tenant.fiscalProfile` · `payment.fiscalData` |
> | `tipoDocumento`, `numeroDocumento`, `dv`, `razonSocial`, `correoFacturacion`, `telefono`, `direccion`, `departamento`, `municipio`, `responsabilidadesFiscales`, `actualizadoEn` | `documentType`, `documentNumber`, `checkDigit`, `legalName`, `billingEmail`, `phone`, `address`, `state`, `city`, `taxResponsibilities`, `updatedAt` |
> | body `{ planId, periodo, aceptaciones }` | `{ planId, period, acceptances }` (`wompiAcceptanceToken`, `wompiPersonalDataToken`, `sofiTermsVersion`, `dataPolicyVersion`) |
> | respuestas `estado`, `periodo`, `finalizadoEn`, `ivaCop`, `equivalenteMensualCop` | `status`, `period`, `finishedAt`, `vatCop`, `monthlyEquivalentCop` |
> | `crearIntento`, `consultarIntento`, `listarPagos`, `obtenerPerfilFiscal`, `guardarPerfilFiscal`, `perfilCompleto` | `createAttempt`, `getAttemptStatus`, `listPayments`, `getFiscalProfile`, `saveFiscalProfile`, `isProfileComplete` |
> | `TIPOS_DOCUMENTO_FISCAL`, `RESPONSABILIDADES_FISCALES` | `FISCAL_DOCUMENT_TYPES`, `TAX_RESPONSIBILITIES` |
> | `LEGAL_TERMINOS_URL`, `LEGAL_PRIVACIDAD_URL`, `LEGAL_TRATAMIENTO_URL`, `LEGAL_VERSION_TERMINOS`, `LEGAL_VERSION_POLITICA` | `LEGAL_TERMS_URL`, `LEGAL_PRIVACY_URL`, `LEGAL_DATA_POLICY_URL`, `LEGAL_TERMS_VERSION`, `LEGAL_POLICY_VERSION` |
>
> Siguen en español por ser **legado** de HT-PAY-04 / HT-PAY-01 (se migran con su propia spec): los
> campos de `Payment` (`estado`, `periodo`, `precio`, `aceptaciones`…), los de `Plan` y los de la
> suscripción, los valores de enums (`PENDIENTE`, `mensual`…) y los nombres del cliente de pasarela
> (`crearIntento`, `obtenerTokensAceptacion` del proveedor).

## Archivos a crear / tocar

```
docs/
├── integrations/wompi.md                          # §6 aceptaciones (versionado), redirectUrl con ?ref=, LEGAL_*
├── api-contract.md                                # /api/billing/* (contratos, errores 403/409/429)
├── data-model.md / domain.md                      # tenant.perfilFiscal, payment.datosFiscales
├── 00-deploy.md                                   # LEGAL_*, BILLING_CHECKOUT_TTL_MIN
├── 01-pasarela.md                                 # §4 BILL-02: perfil en tenant + snapshot; solo principal
└── 02-movil.md                                    # nota: /settings/facturacion es solo web

packages/shared/src/billing.ts                     # + TIPOS_DOCUMENTO_FISCAL, RESPONSABILIDADES_FISCALES

apps/backend/src/
├── config/env.ts                                  # + LEGAL_TERMINOS_URL, LEGAL_PRIVACIDAD_URL, LEGAL_TRATAMIENTO_URL,
│                                                  #   LEGAL_VERSION_TERMINOS, LEGAL_VERSION_POLITICA, BILLING_CHECKOUT_TTL_MIN
├── middlewares/require-principal.middleware.ts    # NUEVO — requirePrincipal (+ test)
├── integrations/payments/
│   ├── payment-provider.interface.ts              # CrearIntentoParams.redirectUrl?: string
│   └── wompi.provider.ts / stub-payment.provider.ts  # usar params.redirectUrl ?? cfg.redirectUrl
├── utils/nit-dv.ts                                # NUEVO — calcularDvNit(), esDvValido() (+ test con vectores)
├── features/tenant/
│   ├── tenant.types.ts                            # + IPerfilFiscal
│   └── tenant.model.ts                            # + PerfilFiscalSchema (_id:false), perfilFiscal opcional
├── features/billing/
│   ├── billing.types.ts                           # + DTOs/Responses de los endpoints, IDatosFiscales
│   ├── payment.model.ts                           # + datosFiscales (DatosFiscalesSchema, requerido en nuevos)
│   ├── billing.validation.ts                      # + perfilFiscalSchema, crearIntentoSchema (.strict()), listarPagosSchema
│   ├── billing.mappers.ts                         # + aPlanCatalogo (sin costeo), aIntentoEstado, aPagoHistorial
│   ├── billing-catalogo.service.ts                # NUEVO — listarPlanesPagables()
│   ├── billing-perfil.service.ts                  # NUEVO — obtenerPerfilFiscal(), guardarPerfilFiscal(), perfilCompleto()
│   ├── billing-terminos.service.ts                # NUEVO — obtenerTerminos(), validarAceptaciones() (caché 10 min de tokens Wompi)
│   ├── billing-intento.service.ts                 # NUEVO — crearIntento(), consultarIntento(), listarPagos()
│   ├── billing.controller.ts                      # NUEVO — 8 controllers delgados
│   ├── billing.routes.ts                          # NUEVO — /api/billing/*
│   ├── billing.routes.test.ts                     # NUEVO
│   ├── billing-intento.service.test.ts            # NUEVO
│   ├── billing-perfil.service.test.ts             # NUEVO
│   └── billing.isolation.test.ts                  # AMPLIAR — casos HTTP A/B
└── app.ts                                         # app.use('/api/billing', billingRoutes)

apps/frontend/src/
├── components/RequirePrincipal.tsx                # NUEVO (patrón RequireConfiguracion)
├── components/layout/nav-config.ts                # + "Facturación" (CreditCard) con flag soloPrincipal; navGroupsForRole filtra esPrincipal
├── router.tsx                                     # + /settings/facturacion y /settings/facturacion/retorno (lazy)
└── features/billing/
    ├── api.ts                                     # NUEVO — 8 llamadas
    ├── hooks/                                     # NUEVO — useSuscripcion, usePlanesPagables, usePerfilFiscal(+update),
    │                                              #   useTerminos, useCrearIntento, useEstadoIntento (refetchInterval), usePagos
    ├── lib/wompi-widget.ts                        # NUEVO — cargarWidget() (script dinámico, una sola vez) + abrirCheckout(datos)
    ├── lib/nit-dv.ts                              # NUEVO — misma regla que el backend, para validar en línea
    ├── useCheckoutStore.ts                        # NUEVO — Zustand: paso, planId, periodo, aceptaciones (sin datos fiscales persistidos)
    ├── pages/BillingPage.tsx                      # NUEVO
    ├── pages/BillingReturnPage.tsx                # NUEVO
    ├── components/SubscriptionSummaryCard.tsx     # NUEVO
    ├── components/PeriodToggle.tsx                # NUEVO (ToggleGroup)
    ├── components/PlanOptionCard.tsx              # NUEVO
    ├── components/FiscalProfileForm.tsx           # NUEVO
    ├── components/LegalAcceptance.tsx             # NUEVO (4 checkboxes + enlaces)
    ├── components/CheckoutSummary.tsx             # NUEVO (base / IVA / total)
    ├── components/PaymentHistoryTable.tsx         # NUEVO
    └── types/index.ts                             # NUEVO
```

El perfil fiscal se edita sobre el propio tenant del token, con el mismo patrón que
`tenant-ajustes` (`getAjustesTenant`/`updateAjustesTenant` en `tenant.service.ts`). Las funciones viven
en `features/billing/billing-perfil.service.ts`, pero escriben `Tenant` por `_id = tenantId` del token
con el helper que usa `updateAjustesTenant`, nunca con un `findById` suelto.

## Contratos

### Shared

```ts
export const TIPOS_DOCUMENTO_FISCAL = ['NIT', 'CC', 'CE', 'PP'] as const;
export const RESPONSABILIDADES_FISCALES = ['O-13', 'O-15', 'O-23', 'O-47', 'R-99-PN'] as const;
```

### Perfil fiscal

```ts
// tenant.types.ts
export interface IPerfilFiscal {
  tipoDocumento: TipoDocumentoFiscal;
  numeroDocumento: string;               // solo dígitos para NIT/CC; alfanumérico para CE/PP
  dv: string | null;                     // 1 dígito, solo NIT
  razonSocial: string;
  correoFacturacion: string;
  telefono: string;
  direccion: string;
  departamento: string;
  municipio: string;
  responsabilidadesFiscales: ResponsabilidadFiscal[];   // ≥ 1, default ['R-99-PN']
  actualizadoEn: Date;
}

// billing.validation.ts
export const perfilFiscalSchema = z.object({ body: z.object({ ... }).strict().superRefine(dvSegunTipo) });
// superRefine: tipoDocumento === 'NIT' → dv requerido y esDvValido(numeroDocumento, dv); otro tipo → dv null
```

`utils/nit-dv.ts`: `calcularDvNit(nit: string): string` (módulo 11 con los pesos DIAN, de derecha a
izquierda; residuo 0 o 1 → el mismo residuo, otro → 11 − residuo) y
`esDvValido(nit, dv): boolean`. Se testea con NITs públicos conocidos.

`payment.datosFiscales` reutiliza el schema de `IPerfilFiscal` sin `actualizadoEn`. Es requerido para
los pagos nuevos y opcional en el schema: los pagos de los tests de HT-PAY-04 no lo traen y no hay
pagos reales en producción.

### Middleware

```ts
// require-principal.middleware.ts — va después de authenticateJWT + requireTenant + authorize(['admin'])
export function requirePrincipal(req: Request, _res: Response, next: NextFunction): void {
  if (req.user?.esPrincipal !== true) throw new AppError('Solo el usuario principal puede gestionar la facturación', 403);
  next();
}
```

### Rutas (`/api/billing`)

```ts
const base = [authenticateJWT, requireTenant, authorize(['admin']), requirePrincipal] as const;

router.get('/planes',              ...base, validate(vacioSchema),          asyncHandler(listarPlanesController));
router.get('/suscripcion',         ...base, validate(vacioSchema),          asyncHandler(obtenerSuscripcionController));
router.get('/perfil-fiscal',       ...base, validate(vacioSchema),          asyncHandler(obtenerPerfilFiscalController));
router.put('/perfil-fiscal',       ...base, validate(perfilFiscalSchema),   asyncHandler(guardarPerfilFiscalController));
router.get('/terminos',            ...base, validate(vacioSchema),          asyncHandler(obtenerTerminosController));
router.post('/intentos',           ...base, crearLimitadorIntentosPago(), validate(crearIntentoSchema), asyncHandler(crearIntentoController));
router.get('/intentos/:reference', ...base, validate(referenceParamSchema), asyncHandler(consultarIntentoController));
router.get('/pagos',               ...base, validate(listarPagosSchema),    asyncHandler(listarPagosController));
```

No llevan `requireActiveTenant` (D7). Se comenta en el router.

### Intento

```ts
// billing.validation.ts
export const crearIntentoSchema = z.object({
  body: z.object({
    planId: objectIdSchema,
    periodo: z.enum(PERIODOS_COBRO),
    aceptaciones: z.object({
      tokenAceptacionWompi: z.string().min(1),
      tokenDatosPersonalesWompi: z.string().min(1),
      versionTerminosSofi: z.string().min(1),
      versionPoliticaDatos: z.string().min(1),
    }).strict(),
  }).strict(),                               // CA 6: cualquier monto o clave extra → 400
});

// billing-intento.service.ts
export async function crearIntento(
  tenantId: string, actor: { userId: string; ip: string }, dto: CrearIntentoDTO,
): Promise<DatosCheckout>;
```

Algoritmo de `crearIntento`:
1. `plan = Plan.findOne({ _id, activo: true })`. Es un catálogo global: no lleva scope. Sin
   `precios[periodo]` → `409 'El plan no está disponible en ese periodo'`.
2. `perfil = obtenerPerfilFiscal(tenantId)`. Si no está completo → `409 'Completa tus datos de facturación'`.
3. `validarAceptaciones(dto.aceptaciones)`: si las versiones o los tokens no son los vigentes →
   `409 'Los términos cambiaron; acéptalos de nuevo'`.
4. Pendiente previo: buscar un payment `PENDIENTE` del tenant (scoped) y aplicar la decisión 7 de la
   spec. La rama terminal usa `aplicarTransaccionProveedor(tenantId, id, tx, 'consulta')` (HT-PAY-02).
5. `expiraEn = now + env.BILLING_CHECKOUT_TTL_MIN` (entero de 5 a 120, default 30).
6. `pago = crearPagoPendiente(tenantId, { planId, planVersion: plan.numeroVersion, periodo, precioTotalCop: plan.precios[periodo].toString(), aceptaciones: { ...dto.aceptaciones, aceptadoEn: new Date(), ip: actor.ip }, expiraEn, intentadoPor: actor.userId, datosFiscales: snapshot(perfil) })`.
   `CrearPagoPendienteDTO` gana `datosFiscales`.
7. `return getPaymentProvider().crearIntento({ reference: pago.reference, amountInCents: pago.amountInCents, expiraEn, redirectUrl: conRef(env.WOMPI_REDIRECT_URL, pago.reference) })`.

`consultarIntento(tenantId, reference)`:
1. `obtenerPagoPorReferencia` (scoped). Si no existe → 404.
2. Si está `PENDIENTE` y pasaron más de 5 s desde la última consulta (`SET NX EX 5` en Redis con la
   llave `billing:consulta:<paymentId>`): `tx = buscarPorReferencia(reference)`. Si hay `tx`, se
   aplica con `aplicarTransaccionProveedor(…, 'consulta')` y se vuelve a leer el pago.
3. Si Wompi falla, se devuelve el estado guardado y se registra un `warn`. El polling no debe romper
   la pantalla.

### Respuestas

```ts
interface IPlanCatalogo {
  id: string; nombre: string; descripcion: string | null;
  limites: { usuarios: number; mensajesMes: number; leads: number; campanasMes: number };
  precios: Partial<Record<PeriodoCobro, { totalCop: string; baseCop: string; ivaCop: string; equivalenteMensualCop: string }>>;
}
interface IIntentoEstado {
  reference: string; estado: EstadoPago; periodo: PeriodoCobro;
  plan: { id: string; nombre: string }; totalCop: string; finalizadoEn: string | null;
}
interface ITerminos {
  wompi: TokensAceptacion;
  sofiapp: { tipo: 'terminos' | 'privacidad' | 'tratamiento'; titulo: string; url: string; version: string }[];
}
```

### Frontend

- **`BillingPage`**: `SubscriptionSummaryCard` arriba y debajo un flujo de 4 pasos (Plan → Datos →
  Términos → Pago).
  - El paso se guarda en `useCheckoutStore`, en memoria. No se persisten datos fiscales en
    `localStorage`.
  - El botón "Continuar" solo se habilita cuando el paso es válido.
- **`wompi-widget.ts`**: inyecta `<script src="https://checkout.wompi.co/widget.js">` una sola vez,
  espera a `window.WidgetCheckout` y lo abre con `{ currency, amountInCents, reference, publicKey,
  signature: { integrity }, expirationTime, redirectUrl }`.
  - El callback del widget solo navega a la pantalla de retorno con `?ref=`.
  - El tipo de `WidgetCheckout` se declara en un `.d.ts`, sin `any`.
- **`useEstadoIntento(ref)`**: `refetchInterval` de 3000 ms mientras el estado sea `PENDIENTE`, y de
  15000 ms después de 2 min. Se detiene en un estado terminal.
- **`PaymentHistoryTable`**: fecha (zona `America/Bogota`), plan, periodo, total y estado (`Badge`).

## Notas

- **Sin `any`**: el widget de Wompi se tipa en `features/billing/types/wompi-widget.d.ts`.
- **Errores**: 409 y 429 muestran `motivo(error, …)` con un toast `sonner` (patrón de tenant-settings);
  `403` redirige a `/`.
- **Datos personales**: el perfil fiscal no se registra en los logs. La redacción de HT-PAY-05 cubre
  correo y teléfono por clave y por patrón. Hay que verificar que `numeroDocumento` esté en
  `CLAVES_REDACTADAS`, y agregarlo si no.
- **Plan inactivo después de crear el intento**: no afecta. El pago ya tiene el snapshot del precio, y
  el webhook concilia contra el payment, no contra el plan.
- **No se toca `apps/mobile`**: no existe. La regla queda en `02-movil.md`.

## Verificación

- `pnpm --filter @sofiapp/api typecheck` · `pnpm --filter @sofiapp/api test`
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test`
- Flujo con el stub (`PAYMENTS_PROVIDER=stub`): crear un intento por la API, sembrar la transacción en
  el stub y ver que `GET /intentos/:reference` la aplica.
- **El usuario**, en sandbox: pagar con la tarjeta de prueba APPROVED y con DECLINED, y con PSE en
  estado pendiente. Comprobar el retorno y el webhook (que llegue por HT-PAY-02).
