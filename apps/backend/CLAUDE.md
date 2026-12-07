# CLAUDE.md — Backend (apps/backend)

> Reglas y patrón del backend. Hereda y NO contradice el `CLAUDE.md` raíz y `docs/multi-tenancy.md`.

## Principios

- Express 5 + Mongoose 8 + Zod 4, **TypeScript `strict`, sin `any`**.
- Estilo **funcional**: sin clases, solo *named exports*. Funciones puras donde sea posible.
- **Screaming Architecture**: organización por feature/dominio. Sin `controllers/` ni
  `services/` globales planos.
- Inyección de dependencias para testear (servicios de terceros mockeables).

## Patrón de feature — 6 archivos + montaje en `app.ts`

Orden de creación de `src/features/<feature>/` (los 6 archivos del slice; el paso 7 es el montaje
del router en `app.ts`, no un archivo del feature):

1. `<feature>.types.ts` — enums, interfaces de dominio, DTOs (`Create<X>DTO`, `Update<X>DTO`, `I<X>Response`).
2. `<feature>.model.ts` — schema Mongoose con **`tenantId` requerido + indexado** + `I<X>`/`I<X>Document`.
3. `<feature>.validation.ts` — schemas Zod con forma `{ body, params, query }`.
4. `<feature>.service.ts` — lógica de negocio; **siempre** vía repositorio tenant-safe; `AppError` para errores esperables; `.lean()` en lecturas.
5. `<feature>.controller.ts` — capa HTTP delgada; `tenantId` del token; mapea a `I<X>Response`.
6. `<feature>.routes.ts` — endpoints + cadena de middlewares en orden fijo.
7. Montar en `app.ts`: `app.use('/api/<plural>', <feature>Routes)`.

> **Un feature puede no tener `model.ts`** cuando su dominio vive dentro de otra colección:
> `conversation/` proyecta sobre `Cliente` + `Message`, y `media/` guarda su metadata en
> `Message.media`. Inventar un modelo para ellos sería una colección vacía con un `tenantId`.

## Cadena de middlewares (orden fijo)

```ts
router.<m>('<path>',
  authenticateJWT,            // 1. autentica, carga req.user
  requireTenant,              // 2. valida tenantId (inmediatamente después)
  requireCurrentSubscription, // 3. 402 SUBSCRIPTION_REQUIRED si el tenant no está habilitado (HU-BILL-10)
  authorize([/* roles */]),   // 4. autoriza por rol
  validate(<schema>),         // 5. valida input con Zod
  asyncHandler(<controller>)  // 6. envuelve el controller
);
```
`requireCurrentSubscription` va **siempre justo detrás de `requireTenant`** (un tenant bloqueado recibe
402, nunca 403). Solo se omite en la lista cerrada de exentas del ADR 0025 §3 (`/api/auth`, y en
`/api/billing` los endpoints de planes, suscripción, perfil fiscal, términos, intentos, pagos,
descarga de factura y, desde HU-BILL-04 (ADR 0026 §10), tarjeta guardada (`/payment-method`) y
switch del cobro automático (`/subscription/auto-renew`)). `app.gating-inventory.test.ts` falla si una ruta de tenant nueva se salta el
middleware.
**Primera excepción admitida a la cadena:** la subida con multer (`subirArchivo` en
`POST /api/conversations/:id/messages/media`; `subirAudio` en `.../messages/audio`, HU-OMNI-07;
`subirImagenCampana` en `POST /api/campaigns/schedule` y `PATCH /api/campaigns/:id/schedule`,
HU-MARK-03; `subirImagenCabecera` en `POST /api/templates/media` y `POST /api/campaigns/media`,
HT-WA-04 — todas creadas con `crearSubidaUnica`; y `uploadInvoiceFiles` en
`POST /api/admin/invoices/:tenantId/:invoiceId/issue`, HU-BILL-07, creada con `createMultiFileUpload`:
dos archivos con nombre, `pdf` y `xml`, en una sola petición), y va **entre `authorize` y `validate`** — `validate`
parsea `req.body`, y en un multipart los campos de texto no existen hasta que multer ha consumido el
stream. El middleware además traduce los errores de multer a `AppError`: sin eso un
`LIMIT_FILE_SIZE` sale como 500 opaco en vez de 413.

**Segunda excepción (HT-PAY-05):** el limitador de creación de intentos de pago
(`crearLimitadorIntentosPago`) también va **entre `authorize` y `validate`**, para limitar *antes* de
parsear y validar. Su clave sale solo de `req.user` (el token), nunca del cuerpo, la query, los params
ni cabeceras. El de guardar tarjeta (`createPaymentMethodLimiter`, HU-BILL-04) es el **tercer uso**
de esta excepción, con la misma regla de clave. El del webhook de Wompi no entra en la cadena: se monta en `app.ts` antes de
`express.json()`. Todos fallan abiertos si Redis cae.

**Tercera excepción (MOB-01):** el limitador del login móvil (`crearLimitadorLoginMovil`) va
**antes de `validate`** en `POST /api/auth/mobile/login`, una ruta pública sin `req.user`. Su clave es
la IP más el SHA-256 del email del cuerpo (nunca el email en claro): con CGNAT de operadores, una clave
solo por IP bloquearía a usuarios distintos entre sí. Falla abierto si Redis cae, como los demás.

Rutas Superadmin (cross-tenant): omiten `requireTenant`, usan `authorize(['superadmin'])`.
Rutas públicas (`/login`, webhook): omiten `authenticateJWT`/`requireTenant`.

## Reglas duras

- **Controllers:** sin `try/catch`, sin `if (!user)`, sin acceso a Mongoose. Obtienen
  `const tenantId = req.user!.tenantId.toString();` y delegan al service.
- **Services:** reciben `tenantId` como argumento; usan **solo** `*Scoped` del `base.repository`;
  lanzan `AppError(msg, code)`; nunca conocen `req`/`res`.
- **Modelos:** todo modelo persistente lleva `tenantId` (`required`, `index`).
- **Errores:** `AppError` + `asyncHandler` + `errorHandler` central. Cero `try/catch` redundante.
- **Logs:** no registrar PII ni secretos (correos, teléfonos, documentos, llaves, firmas, cabeceras
  de autorización). `utils/logger.ts` redacta una lista cerrada de claves y patrones de valor, pero
  es defensa en profundidad, **no** la defensa: la regla es no pasarlos al logger. No sanea
  `console.*` directo.
- **Env:** un módulo `config/` valida TODAS las env vars con Zod al arranque. Sin `process.env`
  disperso. **Sin fallback inseguro** para `JWT_SECRET` (fallar el arranque si falta).

## Procesos

- `app.ts` → proceso WEB (Express + Socket.IO gateway).
- `worker.ts` → proceso WORKER (BullMQ): `llm-process`, `outbound-send`, `campaign-broadcast`,
  (Fase 3) `flow-runtime`. Comparte el código de dominio; usa el mismo `base.repository`.

## Naming

| Elemento | Convención | Ejemplo |
|---|---|---|
| Archivos | `kebab-case.<rol>.ts` | `cliente.service.ts` |
| Funciones | `camelCase` verbo+sustantivo | `getClienteById` |
| Controllers | sufijo `Controller` | `updateClienteController` |
| Interfaces | `I<Nombre>` / `I<Nombre>Document` | `ICliente`, `IClienteDocument` |
| DTO seguro | `I<Nombre>Response` / `Safe<Nombre>` | `IClienteResponse`, `SafeUser` |
| Modelo | `PascalCase` singular | `Cliente`, `MetaIntegration` |
| Constantes | `SCREAMING_SNAKE_CASE` | `JWT_SECRET` |
| Campos de dominio (código nuevo) | **inglés** (regla 8 del `CLAUDE.md` raíz) | `fiscalProfile`, `commercialStatus` |
| Campos de dominio (legado) | español, hasta que su feature se migre con su propia spec | `rol`, `estadoComercial`, `nivelInteres` |

> **Idioma (regla 8, desde 2026-11-28).** Identificadores, archivos, colecciones y campos de BD, rutas y
> claves JSON, variables de entorno, comentarios y nombres de tests, en **inglés**. Los mensajes que
> lee la persona usuaria (`AppError`, textos de UI) y `docs/**`, en **español**. Los ejemplos de arriba
> con sustantivos en español (`cliente.service.ts`, `getClienteById`) son legado, no modelo a copiar.

## Verificación antes de cerrar un feature

- `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) en verde.
- Test de **aislamiento multi-tenant** del feature añadido y en verde.
- Checklist de PR de `docs/multi-tenancy.md` §9 completo.
