# HU-BILL-02 — Tasks (checklist ejecutable)

> Claude Code: ejecuta en orden. Marca cada casilla al terminar. No cierres el feature hasta que
> TODO esté en verde. Rama: `feat/HU-BILL-02`, creada **desde `feat/HU-BILL-01`** (que sale de
> `feat/HT-PAY-02`, que sale de `develop`). **No empieces hasta que HU-BILL-01 esté implementada y en
> verde.** Es la última de la pila: el **PR único a `develop`** se abre desde esta rama con HT-PAY-02,
> HU-BILL-01 y HU-BILL-02, y `/sdd-release` se corre una sola vez, desde aquí.

## Implementación

### Shared y configuración

- [ ] `packages/shared/src/billing.ts`: `TIPOS_DOCUMENTO_FISCAL` y `RESPONSABILIDADES_FISCALES`.
- [ ] `config/env.ts`: `LEGAL_TERMINOS_URL`, `LEGAL_PRIVACIDAD_URL` y `LEGAL_TRATAMIENTO_URL` (url,
      default `https://landing-page-sofiapp-final.vercel.app/#terminos`); `LEGAL_VERSION_TERMINOS` y
      `LEGAL_VERSION_POLITICA` (default `2026-11`); `BILLING_CHECKOUT_TTL_MIN` (entero 5–120,
      default 30). (CA 5, 8)
- [ ] `integrations/payments`: `CrearIntentoParams.redirectUrl?` respetado por wompi y por el stub,
      con su test. (CA 8)
- [ ] `utils/nit-dv.ts`: `calcularDvNit` y `esDvValido`. (CA 2)

### Backend (patrón de 6 archivos + middleware)

- [ ] **types**: `IPerfilFiscal` (`tenant.types.ts`); `IDatosFiscales`, DTOs y responses
      (`billing.types.ts`); `CrearPagoPendienteDTO.datosFiscales`. (CA 1, 8)
- [ ] **model**: `PerfilFiscalSchema` en `tenant.model.ts`; `datosFiscales` en `payment.model.ts`.
      (CA 1, 8)
- [ ] **validation**: `perfilFiscalSchema` (DV según el tipo), `crearIntentoSchema` (`.strict()` en
      body y aceptaciones), `listarPagosSchema` y `vacioSchema`. (CA 2, 6, 12)
- [ ] **middleware** `requirePrincipal`. (CA 3)
- [ ] **services**:
  - [ ] `billing-perfil.service.ts`: obtener (precarga desde `tenant.nit`), guardar (sincroniza
        `tenant.nit`) y `perfilCompleto`. (CA 1, 2)
  - [ ] `billing-catalogo.service.ts`: `listarPlanesPagables` con desglose (`desglosarIva`) y el
        equivalente mensual. (CA 4)
  - [ ] `billing-terminos.service.ts`: `obtenerTerminos` y `validarAceptaciones` (caché de tokens de
        10 min). (CA 5, 7)
  - [ ] `billing-intento.service.ts`: `crearIntento` (precondiciones → pendiente previo → crear →
        firmar), `consultarIntento` (throttle de 5 s en Redis) y `listarPagos`. (CA 6–9, 11, 12)
  - [ ] `payment.service.ts`: `crearPagoPendiente` persiste `datosFiscales`. (CA 8)
- [ ] **mappers**: `aPlanCatalogo` (lista blanca de campos), `aIntentoEstado` y `aPagoHistorial`. (CA 4, 11, 12)
- [ ] **controller** `billing.controller.ts`: 8 controllers delgados; `crearIntentoController` pasa
      `{ userId: req.user!.sub, ip: req.ip }` y responde 201. (CA 8)
- [ ] **routes** `billing.routes.ts`: la cadena del plan, con el limitador antes de `validate` en
      `POST /intentos` y sin `requireActiveTenant`. (CA 3, 10)
- [ ] **Montaje en `app.ts`**: `app.use('/api/billing', billingRoutes)` junto a las rutas de tenant.
- [ ] `utils/log-redaction.ts`: `numeroDocumento` en `CLAVES_REDACTADAS`, si falta.

### Frontend (regla 7)

- [ ] **Antes de escribir componentes**: invocar `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design`, y aplicar sus criterios. Usar shadcn (`card`, `toggle-group`,
      `checkbox`, `input`, `label`, `select`, `button`, `badge`, `alert`, `table`, `skeleton`,
      `separator`). (CA 15, 16)
- [ ] `components/RequirePrincipal.tsx`; `nav-config.ts` con el ítem "Facturación" y el filtro por
      `esPrincipal`; las rutas lazy en `router.tsx`. (CA 14)
- [ ] `features/billing/api.ts` + hooks (TanStack Query, query keys `const`). (CA 15, 16)
- [ ] `lib/nit-dv.ts` (misma regla que el backend) y `lib/wompi-widget.ts`, con el tipo `.d.ts` del
      widget. (CA 15)
- [ ] `useCheckoutStore.ts` (Zustand, sin persistir datos fiscales). (CA 15)
- [ ] `BillingPage` + componentes (resumen de suscripción, periodo, planes, formulario fiscal,
      aceptación, resumen de pago, historial). (CA 13, 15)
- [ ] `BillingReturnPage` con polling 3 s → 15 s, mensajes por estado y "Intentar de nuevo". (CA 16)
- [ ] Light y dark con los tokens semánticos; móvil responsivo (el admin puede pagar desde el
      navegador del celular). (CA 15, 16)

### Documentación

- [ ] `docs/integrations/wompi.md` §6 (aceptaciones versionadas, `LEGAL_*`, `redirectUrl` con `?ref=`).
- [ ] `docs/api-contract.md`: `/api/billing/*`.
- [ ] `docs/data-model.md` y `docs/domain.md`: `tenant.perfilFiscal` y `payment.datosFiscales`.
- [ ] `docs/00-deploy.md`: las variables nuevas.
- [ ] `docs/01-pasarela.md` §4 HU-BILL-02 (perfil en el tenant + snapshot; solo el principal) y
      `docs/02-movil.md` (Facturación es solo web). (CA 17)

## Tests

- [ ] `nit-dv.test.ts`: vectores de NIT conocidos (correctos e incorrectos). (CA 2)
- [ ] `require-principal.middleware.test.ts`: principal pasa; admin no principal y superadmin → 403. (CA 3)
- [ ] `billing-perfil.service.test.ts`: precarga sin persistir, guardado y sincronización de
      `tenant.nit`, `completo`. (CA 1, 2)
- [ ] `billing-intento.service.test.ts` (stub del proveedor):
  - [ ] el monto sale del plan (`aCentavos(precios[periodo])`); (CA 6)
  - [ ] 409 por plan no pagable, periodo sin precio, perfil incompleto, versión vieja y token Wompi
        distinto; (CA 7)
  - [ ] el pago creado lleva `datosFiscales`, `aceptaciones.ip` y `aceptadoEn`, `intentadoPor` y
        `expiraEn`; `redirectUrl` lleva `?ref=`; (CA 8)
  - [ ] pendiente previo: reutilizar, expirar, 409 por PENDING y aplicar el terminal antes de crear
        el nuevo; (CA 9)
  - [ ] `consultarIntento`: pendiente + transacción APPROVED en el stub → `APROBADO`; dos llamadas
        dentro de 5 s → una sola consulta a Wompi; Wompi caído → estado guardado sin error. (CA 11)
- [ ] `billing.routes.test.ts`:
  - [ ] el body con `amountInCents`, `precio` o una clave extra → 400; (CA 6)
  - [ ] el catálogo no contiene `costoEstimado`, `fotografiaFinanciera` ni `precio`; (CA 4)
  - [ ] términos con los defaults de la landing; (CA 5)
  - [ ] tenant `suspendido` / `prueba` → el principal puede crear un intento; (CA 3)
  - [ ] superar el límite → 429; (CA 10)
  - [ ] el historial está paginado y ordenado; (CA 12)
  - [ ] suscripción `sin_plan` sin documento. (CA 13)
- [ ] `billing.isolation.test.ts` (ampliado): A → 404 en `intentos/<ref de B>`; `pagos` solo de A;
      `PUT perfil-fiscal` solo toca A; un `tenantId` en body/query/params no cambia nada. (CA 19)
- [ ] Frontend:
  - [ ] `RequirePrincipal` redirige al no principal y el ítem del menú está oculto; (CA 14)
  - [ ] `FiscalProfileForm` valida el DV en línea; (CA 15)
  - [ ] `LegalAcceptance` exige los 4 checkboxes; (CA 15)
  - [ ] `BillingReturnPage` muestra el mensaje de cada estado y deja de hacer polling en un estado
        terminal (con timers falsos). (CA 16)

## Verificación final

- [ ] `pnpm --filter @sofiapp/api typecheck` sin errores.
- [ ] `pnpm --filter @sofiapp/api test` en verde (la suite completa).
- [ ] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint && pnpm --filter @sofiapp/web test`
      en verde (incluye `check-bundle-secrets`). (CA 18)
- [ ] `grep -rn "billing\|wompi" apps/mobile`: vacío (o la carpeta no existe). (CA 17)
- [ ] Checklist de PR de `docs/multi-tenancy.md` §9: el `tenantId` siempre sale del token; `plans` se
      lee global (catálogo); `payments` y `tenant` se tocan por scoped o por el `_id` del token.
- [ ] `git status`: ninguna captura ni `.env` en el cambio.
- [ ] `spec.md` → `**Estado:** implementado`.
- [ ] **Pila lista para `/sdd-release`**: las tres specs (HT-PAY-02, HU-BILL-01 y HU-BILL-02) están en
      `implementado` y `feat/HU-BILL-02` contiene las tres ramas.

### Verificación manual del usuario (no la ejecuta Claude)

- [ ] Sandbox de Wompi: tarjeta APPROVED → el retorno muestra "Pago aprobado" y el pago queda
      `APROBADO` (por el webhook o por el polling).
- [ ] Tarjeta DECLINED → "Intentar de nuevo" funciona y crea un intento nuevo.
- [ ] PSE pendiente → la pantalla sigue verificando y, al aprobarse, se actualiza.
- [ ] La consola del navegador no muestra violaciones de CSP al abrir el widget.
- [ ] Light y dark, escritorio y celular.

## Definición de "hecho"

El usuario principal de cualquier empresa (activa, en prueba, suspendida o vencida) puede elegir plan
y periodo, dejar sus datos fiscales validados, aceptar las versiones vigentes de los términos de
SofiApp y de Wompi, y pagar en el Widget. El monto lo pone siempre el backend, el retorno solo consulta,
y nadie ve los pagos ni el perfil fiscal de otra empresa. La pila HT-PAY-02 → HU-BILL-01 → HU-BILL-02
queda lista para un único `/sdd-release`.
