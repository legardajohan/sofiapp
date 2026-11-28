# HU-BILL-02 — Selección y pago del plan por el admin (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Es el sexto paso de la pasarela (`docs/plans/01-pasarela.md`, orden 6): el usuario
> principal del tenant elige plan y periodo, registra sus datos fiscales, acepta los términos y paga
> en el Widget de Wompi. El retorno solo **consulta** el estado real.

**Estado:** implementado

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

## Historia

> Como **usuario principal** de una empresa quiero elegir un plan y un periodo, dejar mis datos de
> facturación y pagar con cualquier medio de Wompi, para activar o renovar mi suscripción a SofiApp
> sin depender del superadministrador.

## Objetivo

Con el webhook (HT-PAY-02) y los precios por periodo (HU-BILL-01) en su lugar, falta la cara del
tenant: los endpoints `/api/billing/*` y la pantalla de Facturación. El monto **siempre** sale del
plan en el backend (D3). Las aceptaciones quedan versionadas con fecha e IP (Habeas Data,
Ley 1581). Los datos fiscales se guardan en un perfil reutilizable y además se congelan en el pago,
para la factura DIAN (HU-BILL-07). El retorno de Wompi nunca activa nada: consulta el estado real y
lo aplica con la función de dominio única de HT-PAY-02.

## Alcance

Incluye:
- **Perfil fiscal del tenant** (`tenant.perfilFiscal`): tipo y número de documento, DV (obligatorio
  con NIT y validado), razón social, correo de facturación, teléfono, dirección, departamento,
  municipio y responsabilidad fiscal. Se precarga desde `tenant.nit` y se sincroniza con él.
- **Snapshot fiscal en el pago** (`payment.datosFiscales`), congelado al crear el intento.
- **Middleware `requirePrincipal`** (backend) y **guard `RequirePrincipal`** (frontend): solo el
  usuario principal paga (D7, AUTH-05).
- **Endpoints `/api/billing`** (sin `requireActiveTenant`, D7):
  - `GET /planes`: catálogo pagable, sin datos de costeo;
  - `GET /suscripcion`;
  - `GET /perfil-fiscal` y `PUT /perfil-fiscal`;
  - `GET /terminos`: tokens de Wompi + los 3 documentos legales de SofiApp con su versión;
  - `POST /intentos`: crea el `payment` `PENDIENTE` y devuelve los datos firmados del Widget;
  - `GET /intentos/:reference`: estado real; si sigue pendiente, consulta Wompi y aplica;
  - `GET /pagos`: historial paginado del tenant.
- **Documentos legales** configurables por entorno (URL + versión), con default en la landing oficial:
  `https://landing-page-sofiapp-final.vercel.app/#terminos`. Ahí están la Política de Privacidad, la
  Política de Tratamiento de Datos (Ley 1581) y los Términos y Condiciones, con vigencia de noviembre
  de 2026.
- **Frontend `/settings/facturacion`**: suscripción actual → periodo y plan → datos fiscales →
  aceptaciones → resumen → Widget de Wompi. Página de retorno con polling.
- Ajuste menor a HT-PAY-01: `CrearIntentoParams.redirectUrl` opcional, para incluir la referencia en
  la URL de retorno.

Fuera de alcance (otros features):
- Activar la suscripción y calcular la vigencia cuando el pago queda `APROBADO` → **HU-BILL-03**. Hasta
  entonces, la pantalla dice "Pago aprobado; tu plan se activará en breve".
- Barrido de los `PENDIENTE` abandonados → **HT-PAY-03**. Aquí solo se expira el pendiente previo del
  mismo tenant cuando se crea uno nuevo.
- Factura DIAN y su descarga → **HU-BILL-07**.
- Tarjeta suscrita y cobro automático → **HU-BILL-04**.
- Cualquier pantalla de pago en la app móvil: **prohibido** (`docs/plans/02-movil.md` M1–M3).
- Cambio de plan con prorrateo (fuera de la pasarela, §1 de `01-pasarela.md`).

## Decisiones de esta spec

1. **Stack.** HU-BILL-02 sale de `feat/HU-BILL-01`. Es la **última** de la pila: el PR único a `develop`
   se abre desde `feat/HU-BILL-02` y contiene HT-PAY-02, HU-BILL-01 y HU-BILL-02.
2. **Solo el usuario principal.** Toda la superficie `/api/billing/*` exige `rol: 'admin'` **y**
   `esPrincipal`. Se eligió así porque la información de pagos y los datos fiscales son sensibles, y
   AUTH-05 ya define al principal como el titular de la cuenta. Los demás admins no ven el ítem
   "Facturación" en el menú.
3. **Perfil fiscal en el tenant con snapshot en el pago.** Se carga una vez, se reutiliza y se puede
   editar. El pago guarda la copia vigente al crear el intento, para que un cambio posterior no
   altere lo que se factura (lo mismo que hace el precio).
4. **DV del NIT.** Se valida con el algoritmo módulo 11 de la DIAN (pesos 3, 7, 13, 17, 19, 23, 29,
   37, 41, 43, 47, 53, 59, 67, 71). CC, CE y pasaporte no llevan DV.
5. **Responsabilidad fiscal.** Es una lista cerrada de códigos del RUT: `O-13` gran contribuyente,
   `O-15` autorretenedor, `O-23` agente de retención IVA, `O-47` régimen simple y `R-99-PN` no
   aplica/otros. El default es `R-99-PN`. Se puede elegir más de uno.
6. **Aceptaciones versionadas.**
   - El intento exige `versionTerminosSofi` y `versionPoliticaDatos` iguales a las vigentes
     (`LEGAL_VERSION_TERMINOS` y `LEGAL_VERSION_POLITICA`, default `2026-11`).
   - También exige los dos tokens de Wompi iguales a los que devuelve hoy `GET /merchants/info`
     (con caché de 10 minutos).
   - Si no coinciden → `409`, y el frontend vuelve a pedir la aceptación.
   - La IP sale de `req.ip`, que ya es confiable gracias a `TRUST_PROXY_HOPS` (HT-PAY-05).
7. **Un solo `PENDIENTE` por tenant** (índice de HT-PAY-04). Al crear un intento con uno vigente:
   - si es el **mismo plan, periodo y monto**, y le quedan más de 5 minutos, se **reutiliza** (se
     devuelven sus datos firmados);
   - si no, se consulta en Wompi `buscarPorReferencia(reference)`:
     - sin transacción → se pasa a `EXPIRADO` (`origen: 'consulta'`) y se crea el nuevo;
     - con transacción `PENDING` (PSE en curso) → `409` "Tienes un pago en proceso";
     - con transacción terminal → se aplica con `aplicarTransaccionProveedor` y luego se crea el nuevo.
8. **La URL de retorno lleva la referencia**: `WOMPI_REDIRECT_URL?ref=<reference>`. La referencia es
   opaca (D8) y en el backend solo sirve como llave de búsqueda **scoped**. El `id` de transacción que
   agrega Wompi se ignora.
9. **Polling del retorno.** `GET /intentos/:reference` consulta Wompi solo si el pago sigue
   `PENDIENTE`, y como máximo una vez cada 5 s por pago (marca en memoria o en Redis). Así un
   frontend que hace polling cada 3 s no golpea a Wompi en cada llamada.
10. **El catálogo del tenant no expone el costeo.** `GET /planes` devuelve el nombre, la descripción,
    los límites, los `precios` (solo los periodos con precio) y el desglose base/IVA de cada precio.
    No incluye `costoEstimado`, `fotografiaFinanciera`, `precio` USD, `margen` ni nada de HU-SAAS-02.
11. **El desglose lo calcula el backend.** Usa `desglosarIva` (`services/pricing/money.util.ts`), y el
    frontend solo formatea (ADR 0005 §3).
12. **Widget.** Se carga dinámicamente `https://checkout.wompi.co/widget.js`, ya permitido en la CSP de
    `vercel.json`. La llave pública llega en `DatosCheckout`, así que no hace falta leer
    `VITE_WOMPI_PUBLIC_KEY` en runtime.
13. **Regla 7.** Las pantallas se construyen invocando antes `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`, con shadcn/ui, en light y en dark.

## Criterios de aceptación

1. **Perfil fiscal: modelo.** `tenant.perfilFiscal` es un subdocumento opcional con los campos de
   alcance. `GET /api/billing/perfil-fiscal` devuelve el perfil, o uno precargado con
   `{ tipoDocumento: 'NIT', numeroDocumento: tenant.nit }` si no existe (sin persistirlo), junto con
   `completo: boolean`.
2. **Perfil fiscal: validación.** `PUT /api/billing/perfil-fiscal`:
   - rechaza con `400` un NIT sin DV o con un DV incorrecto (vectores conocidos), un correo inválido o
     una responsabilidad fuera de la lista;
   - acepta una CC sin DV;
   - al guardar un NIT, actualiza también `tenant.nit`.
3. **Principal.** Un `admin` no principal recibe `403` en todos los `/api/billing/*`, y un superadmin
   también. Un principal de un tenant `suspendido`, en `prueba` o con la suscripción `vencida` **sí**
   puede usarlos (sin `requireActiveTenant`).
4. **Catálogo.** `GET /api/billing/planes` lista solo los planes `pagable`, con los periodos que
   tienen precio y `{ totalCop, baseCop, ivaCop }` como strings. El JSON **no contiene**
   `costoEstimado`, `fotografiaFinanciera` ni `precio` (test por claves).
5. **Términos.** `GET /api/billing/terminos` devuelve los tokens de aceptación de Wompi (con sus URLs)
   y los 3 documentos de SofiApp `{ tipo, titulo, url, version }`, con los defaults de la landing
   cuando no hay variables de entorno.
6. **Intento: el monto nunca viene del cliente.** El body de `POST /api/billing/intentos` es estricto:
   `{ planId, periodo, aceptaciones }`. Un `amountInCents`, `precio`, `amount` o cualquier clave extra
   → `400`. El `amountInCents` del pago creado es igual a `aCentavos(plan.precios[periodo])`.
7. **Intento: precondiciones.**
   - `409` si el plan no existe o no es pagable, si no tiene precio para ese periodo, o si el perfil
     fiscal está incompleto.
   - `409` si las versiones de términos o política no son las vigentes, o si los tokens de Wompi no
     son los actuales.
   - Cada caso tiene su propio mensaje en español.
8. **Intento: resultado.** Un intento válido:
   - crea un `payment` `PENDIENTE` con el snapshot del precio y del perfil fiscal (`datosFiscales`),
     `aceptaciones` (incluida la IP de `req.ip` y `aceptadoEn`), `intentadoPor = req.user.sub` y
     `expiraEn = ahora + BILLING_CHECKOUT_TTL_MIN`;
   - responde `201` con `DatosCheckout` (`publicKey`, `currency`, `amountInCents`, `reference`,
     `expirationTime`, `signatureIntegrity`, `redirectUrl` con `?ref=`).
9. **Intento: pendiente previo.** Hay un test por cada rama de la decisión 7: reutilizar, expirar,
   `409` por transacción `PENDING` y aplicar una transacción terminal antes de crear el nuevo.
10. **Límite de intentos.** `POST /api/billing/intentos` lleva `crearLimitadorIntentosPago` entre
    `authorize`/`requirePrincipal` y `validate`. Superado el máximo, responde `429`.
11. **Retorno.**
    - `GET /api/billing/intentos/:reference` devuelve `{ reference, estado, periodo, plan, totalCop,
      finalizadoEn }` del pago del tenant del token.
    - Si el pago está `PENDIENTE`, consulta `buscarPorReferencia` (como máximo cada 5 s) y aplica con
      `aplicarTransaccionProveedor(…, 'consulta')`.
    - Ningún query param de la URL de retorno se usa para decidir el estado.
12. **Historial.** `GET /api/billing/pagos?page&limit` devuelve los pagos del tenant ordenados por
    `createdAt` descendente, con la paginación de `docs/api-contract.md`.
13. **Suscripción.** `GET /api/billing/suscripcion` devuelve `obtenerSuscripcion` (lectura perezosa,
    `sin_plan` si no hay documento) y el nombre del plan.
14. **Frontend: acceso.** El ítem "Facturación" (icono `CreditCard`, grupo Configuración) solo lo ve
    el usuario principal. `/settings/facturacion` está protegida por `RequireRole admin` +
    `RequirePrincipal`, y un no principal es redirigido.
15. **Frontend: flujo.**
    - La pantalla muestra la suscripción actual.
    - El selector de periodo (`ToggleGroup`) ofrece solo los periodos que tiene algún plan, y cada
      tarjeta de plan muestra el total y el equivalente mensual.
    - Siguen los pasos del formulario fiscal (precargado, con DV que se valida en línea), las
      aceptaciones (4 checkboxes con enlace al documento, todos obligatorios) y el resumen con base,
      IVA 19% y total tal como los devuelve el backend.
    - **Pagar** abre el Widget con los datos del backend. Los errores 409 y 429 se muestran con el
      mensaje del servidor.
16. **Frontend: retorno.**
    - `/settings/facturacion/retorno?ref=…` hace polling cada 3 s hasta un estado terminal.
    - Cada estado tiene su mensaje: `APROBADO` → "Pago aprobado; tu plan se activará en breve";
      `RECHAZADO` / `ERROR` → con botón "Intentar de nuevo"; `EXPIRADO`.
    - A los 2 min muestra "Seguimos verificando tu pago" y deja de hacer polling agresivo.
    - Se ve bien en light y en dark.
17. **Móvil.** Nada de esta HU se importa en `apps/mobile` (`docs/plans/02-movil.md` §5). Hoy la app no
    existe: queda anotado en `02-movil.md`.
18. **Calidad.** `pnpm --filter @sofiapp/api typecheck` y `test` en verde. `pnpm --filter @sofiapp/web
    build`, `lint` y `test` en verde, incluido `check-bundle-secrets`.
19. **Aislamiento multi-tenant.**
    - Con pagos en A y B, el principal de A recibe `404` en `GET /api/billing/intentos/<ref de B>`;
      `GET /pagos` solo lista los de A; y `PUT /perfil-fiscal` solo modifica el tenant A.
    - Un `tenantId` en el body, la query o los params no cambia nada (el `tenantId` nace del token).
    - `tsc --noEmit` en verde.

## Dependencias

- **Requiere:**
  - HT-PAY-02: `aplicarTransaccionProveedor`.
  - HU-BILL-01: `Plan.precios`, `pagable` y el periodo mensual.
  - HT-PAY-04: `crearPagoPendiente`, `obtenerPagoPorReferencia`, `transicionarPago`,
    `obtenerSuscripcion` y `referenceParamSchema`.
  - HT-PAY-01: `crearIntento`, `obtenerTokensAceptacion` y `buscarPorReferencia`.
  - HT-PAY-05: `crearLimitadorIntentosPago` y la CSP.
  - AUTH-05: `esPrincipal`.
- **Habilita:** HU-BILL-03 (activación sobre el pago aprobado), HU-BILL-07 (factura con el snapshot
  fiscal) y HT-PAY-03.
- **Preguntas abiertas:**
  1. La política de privacidad anuncia como URL definitiva `https://sofiapp.co/privacidad`. Cuando ese
     dominio exista, se cambian las variables `LEGAL_*_URL` (sin tocar código).
  2. Los Términos y Condiciones de la landing no mencionan el cobro recurrente ni la renovación. Hay
     que agregarlo antes de HU-BILL-04.
- **Descartado:** el código DIVIPOLA del municipio no se pide. Departamento y municipio se guardan
  como texto (decisión del usuario, 2026-11-26).
