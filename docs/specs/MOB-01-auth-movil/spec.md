# MOB-01 — Autenticación móvil: Bearer, refresh rotativo y revocación (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 1 de `docs/plans/07-app-movil.md`; aplica ADR 0027 (D3, D4, D5, D14) y
> actualiza ADR 0002. Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token, regla 8).

**Estado:** implementado

> **Nota posterior (2026-12-07).** El ADR de la estrategia móvil se renumeró de 0025 a 0027. La
> verificación de empresa suspendida que este documento atribuye a HU-SAAS-06 no va en el refresh: el
> ADR 0025 (pago primero, HU-BILL-10) bloquea con `402 SUBSCRIPTION_REQUIRED` cada ruta de empresa, y
> el refresh, como el login web, no se bloquea.

## Objetivo

Que un usuario de empresa inicie sesión **una vez** en el móvil y mantenga la sesión de forma segura,
sin tocar nada de la web. Hoy no es posible: `authenticateJWT` solo lee la cookie, no hay refresh (el
token dura 8 h) y `csrfGuard` exige cookie + header en toda petición mutadora.

Se agregan un login móvil que devuelve tokens en el cuerpo, un access token corto, un refresh token
rotativo por dispositivo con detección de reutilización, y la aceptación de `Authorization: Bearer`
en todas las rutas protegidas. La revocación de sesiones del ADR 0016 alcanza también a los refresh.

## Decisiones

1. **El refresh token es un JWT firmado** (`typ: 'refresh'`, `aud: 'sofiapp-refresh'`, claims `sub`,
   `tenantId`, `fam`, `jti`, vida 30 días). El `tenantId` que usa `/refresh` sale de un token firmado
   por el servidor, así que se cumple la regla 2 sin abrir una excepción nueva. En BD solo se guarda
   `tokenHash = sha256(token)`. Un refresh nunca sirve como access token.
2. **Mismo `JWT_SECRET`**, sin variables obligatorias nuevas. Variables con default:
   `JWT_MOBILE_ACCESS_EXPIRES_IN` (`15m`), `MOBILE_REFRESH_TTL_DAYS` (`30`),
   `RATE_LIMIT_MOBILE_LOGIN_MAX` (`10` por 15 min).
3. **Si la petición trae `Authorization`, solo cuenta el Bearer**: no se cae a la cookie. Las
   peticiones con Bearer no pasan por CSRF (no usan credenciales ambientales). Los endpoints
   `/api/auth/mobile/*` son públicos para CSRF.
4. **Rotación con escritura condicional**: de dos refresh simultáneos con el mismo token solo uno
   consume el token; el otro se trata como reutilización y revoca la familia. El ganador vuelve a
   verificar la familia después de emitir, así que también puede recibir `401`: ninguna sesión queda
   viva. Sin ventana de gracia: el cliente debe hacer
   el refresh en vuelo único (criterio de MOB-03).
5. **Un login por dispositivo**: un login nuevo con el mismo `deviceId` revoca las familias anteriores
   de ese dispositivo.
6. **Revocación unificada**: `revokeUserSessions()` (ADR 0016) revoca también los refresh del
   usuario, en la misma transacción. Cambio de contraseña, desactivar, eliminar y cambiar rol lo
   heredan sin cambios.
7. **Punto único de validación de acceso** en el refresh (`assertRefreshAccess`), donde HU-SAAS-06
   agregará la verificación de empresa suspendida (ADR 0027, D14).
8. **Limitador del login móvil por `ip + email`**: con CGNAT de operadores muchos usuarios comparten IP,
   y un límite solo por IP los bloquearía entre sí.

## Alcance

Incluye:
- `POST /api/auth/mobile/login`, `/refresh` y `/logout`.
- Colección `refresh_tokens` (tenant-scoped) y su servicio.
- `authenticateJWT` con Bearer o cookie; exenciones de `csrfGuard`.
- Integración con `revokeUserSessions` (ADR 0016).
- Limitador del login móvil; redacción de tokens en logs.
- Actualización de ADR 0002, `docs/api-contract.md` y `docs/data-model.md`.

Fuera de alcance (otros features):
- Socket.IO con Bearer y registro de dispositivos para push → `MOB-02`.
- Transporte del cliente y refresh en vuelo único → `MOB-03`.
- Bloqueo de empresa suspendida → `HU-SAAS-06` (equipo de la pasarela).
- Limitador del login **web**: no existe hoy y no se agrega aquí (criterio 1); queda como observación.

## Criterios de aceptación

1. `POST /api/auth/login` (web) responde exactamente como hoy: cookies `token` y `csrfToken`, sesión en
   el cuerpo y **ningún** token en el cuerpo.
2. `POST /api/auth/mobile/login` con `{ email, password, deviceId (uuid), platform: 'ios' | 'android' }`
   → `200 { accessToken, refreshToken, accessTokenExpiresIn, user }` (`user` es `ISessionUser`), sin
   `Set-Cookie`. Credenciales inválidas, usuario inactivo o eliminado → `401` genérico. Superadmin con
   credenciales válidas → `403`.
3. Las rutas protegidas aceptan `Authorization: Bearer <accessToken>`. Con Bearer, un `POST` sin
   `X-CSRF-Token` pasa; con cookie y sin `X-CSRF-Token` sigue respondiendo `403`. Un refresh token
   enviado como Bearer → `401`. Un access token revocado por ADR 0016 → `401` también por Bearer.
4. `POST /api/auth/mobile/refresh` con `{ refreshToken }` → `200` con un par nuevo; el refresh usado
   queda marcado y no vuelve a servir. Reusar un refresh ya usado → `401` y **toda su familia** queda
   revocada (el refresh nuevo de esa familia también deja de servir). Refresh expirado, mal firmado,
   revocado o desconocido → `401`.
5. El refresh responde `401` si el usuario está inactivo, eliminado o con sesión revocada. La
   validación vive en un único punto (`assertRefreshAccess`), donde HU-SAAS-06 agregará la empresa
   suspendida.
6. `POST /api/auth/mobile/logout` con `{ refreshToken }` → `204` siempre (también si está expirado o ya
   revocado) y revoca su familia. Cambiar la propia contraseña, desactivar, eliminar o cambiar el rol
   de un usuario revoca todos sus refresh tokens.
7. Un login móvil con el mismo `deviceId` revoca las familias anteriores de ese dispositivo.
8. El login móvil responde `429` al superar `RATE_LIMIT_MOBILE_LOGIN_MAX` intentos para el mismo
   `ip + email`; otro email desde la misma IP no queda bloqueado.
9. `refreshToken`, `accessToken` y `authorization` se redactan en los logs; la BD solo guarda el hash
   SHA-256 del refresh.
10. ADR 0002 y `docs/api-contract.md` describen los endpoints móviles (se elimina el `POST
    /api/auth/refresh` anunciado y nunca implementado); `docs/data-model.md` describe `refresh_tokens`.
11. **Aislamiento multi-tenant:** un refresh del tenant A no se encuentra, rota ni revoca con el
    `tenantId` de B; revocar las sesiones de un usuario de A no toca refresh de B. Tests de aislamiento
    verdes y `pnpm --filter @sofiapp/api typecheck` y `test` en verde.

## Dependencias

- ADR-0027 (rama `feat/ADR-0027`).
- AUTH-03 / ADR 0016 (revocación de sesiones), ADR 0003 (login por email).
