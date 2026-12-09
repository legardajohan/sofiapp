# MOB-01 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-01`, apilada sobre
> `feat/ADR-0027`.

## Implementación

### 1. Configuración
- [x] `config/env.ts`: `JWT_MOBILE_ACCESS_EXPIRES_IN` (default `15m`), `MOBILE_REFRESH_TTL_DAYS`
      (default `30`), `RATE_LIMIT_MOBILE_LOGIN_MAX` (default `10`).
- [ ] `.env.example` con las tres variables comentadas. **Pendiente:** sin permiso de lectura sobre el archivo; las variables tienen default.

### 2. Types (`auth.types.ts`)
- [x] `MobilePlatform`, `MobileLoginDTO`, `RefreshTokenDTO`, `IMobileTokens`, `IMobileLoginResult`.

### 3. Model (`refresh-token.model.ts`)
- [x] Esquema `IRefreshToken` con `tenantId` requerido e indexado.
- [x] Índices: `{ tenantId, tokenHash }` único, `{ tenantId, userId }`, `{ tenantId, family }`,
      `{ tenantId, userId, deviceId }`, TTL `{ expiresAt }`. Colección `refresh_tokens`.

### 4. Validation (`auth.validation.ts`)
- [x] `mobileLoginSchema` (`.strict()`, `deviceId` uuid, `platform` enum).
- [x] `refreshTokenSchema` (`.strict()`).

### 5. Service
- [x] `refresh-token.service.ts`: `verifyRefreshJwt`, `issueRefreshToken`, `rotateRefreshToken`
      (escritura condicional + detección de reutilización), `revokeFamily`, `revokeDeviceFamilies`,
      `revokeUserRefreshTokens`, `assertRefreshAccess` (con el comentario de HU-SAAS-06). Solo `*Scoped`.
- [x] `auth.service.ts`: extraer `verifyCredentials` sin cambiar `login()`; `firmarSesion` con
      `expiresIn` opcional; `mobileLogin` (403 superadmin, revoca familias del dispositivo),
      `refreshMobileSession`, `mobileLogout` (idempotente).
- [x] `session.service.ts`: `revokeUserSessions` llama `revokeUserRefreshTokens` con la misma `session`.

### 6. Controller (`auth.controller.ts`)
- [x] `mobileLoginController`, `mobileRefreshController`, `mobileLogoutController`: sin `try/catch`,
      sin lógica, sin cookies.

### 7. Routes (`auth.routes.ts`)
- [x] `POST /mobile/login` con `crearLimitadorLoginMovil()` → `validate` → `asyncHandler`.
- [x] `POST /mobile/refresh` y `POST /mobile/logout` con `validate` → `asyncHandler`.

### 8. Middlewares
- [x] `authenticate-jwt.middleware.ts`: `readAccessToken(req)` (Bearer exclusivo si hay
      `Authorization`; si no, cookie) y rechazo de `typ: 'refresh'`.
- [x] `csrf.middleware.ts`: exención por Bearer y por `/api/auth/mobile/*`.
- [x] `rate-limit.middleware.ts`: `crearLimitadorLoginMovil` (clave `ip:email`).

### 9. Redacción de logs
- [x] `utils/log-redaction.ts`: `refreshToken`, `accessToken`, `authorization` (y su test de claves). Ya estaban desde HT-PAY-05; sin cambios.

### 10. Documentación
- [x] ADR 0002: sección «Actualización MOB-01» (login móvil separado, refresh JWT rotativo, Bearer
      exclusivo, CSRF exento).
- [x] `docs/api-contract.md`: §2 y tabla de auth con los 3 endpoints; quitar `POST /api/auth/refresh`.
- [x] `docs/data-model.md`: colección `refresh_tokens` con índices.

## Tests

### `mobile-auth.routes.test.ts`
- [x] Web login intacto: cookies `token`/`csrfToken` y sin tokens en el cuerpo (CA-1).
- [x] Login móvil `200` con la forma de `IMobileLoginResult` y sin `Set-Cookie`; credenciales malas,
      inactivo o eliminado `401`; superadmin `403`; body con campos extra o `deviceId` no uuid `400` (CA-2).
- [x] `GET /api/auth/me` con Bearer `200`; `POST` mutador con Bearer sin CSRF pasa; con cookie sin
      CSRF `403`; refresh usado como Bearer `401`; access revocado por ADR 0016 `401` (CA-3).
- [x] Refresh `200` con par nuevo; reusar el viejo `401` y el nuevo también muere; expirado, mal
      firmado, revocado y desconocido `401` (CA-4).
- [x] Refresh `401` con usuario desactivado, eliminado y tras `PATCH /api/auth/me/password` (CA-5, CA-6).
- [x] Logout `204` también con token expirado o revocado; luego refresh `401` (CA-6).
- [x] Login en el mismo `deviceId` mata la familia anterior; otro `deviceId` no (CA-7).
- [x] Limitador: `429` al exceder con el mismo `ip + email`; otro email desde la misma IP pasa (CA-8).

### `refresh-token.service.test.ts`
- [x] En BD solo está el hash (nunca el token en claro) (CA-9).
- [x] Carrera: dos `rotateRefreshToken` en paralelo con el mismo token → uno gana, la familia queda
      revocada.
- [x] `revokeUserSessions` revoca los refresh del usuario dentro de la transacción.

### `refresh-token.isolation.test.ts`
- [x] Un refresh del tenant A no se encuentra ni rota con el `tenantId` de B (CA-11).
- [x] `revokeUserRefreshTokens` y `revokeFamily` en A no tocan documentos de B (CA-11).

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` ✅
- [x] `pnpm --filter @sofiapp/api test` ✅ (incluye aislamiento)
- [ ] Prueba manual con `curl` (ver `plan.md` → Verificación).
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 revisado.
- [x] `git status` sin `*.png`/`*.jpg` ajenos.

## Definición de "hecho"

- [x] Los 11 criterios de `spec.md` se cumplen.
- [x] `spec.md` → `**Estado:** implementado`.
- [ ] Commits en Conventional Commits, en inglés.
