# MOB-01 — Plan técnico

> El CÓMO de `spec.md`. Vive dentro del feature `auth` (no es un feature nuevo): suma un modelo y un
> servicio y amplía validation, types, controller y routes. Nombres nuevos en inglés (regla 8).

## Archivos a crear / tocar

```
apps/backend/
├── .env.example                                   # TOCAR — 3 variables nuevas (con default)
└── src/
    ├── config/env.ts                              # TOCAR — JWT_MOBILE_ACCESS_EXPIRES_IN, MOBILE_REFRESH_TTL_DAYS, RATE_LIMIT_MOBILE_LOGIN_MAX
    ├── features/auth/
    │   ├── auth.types.ts                          # TOCAR — MobileLoginDTO, RefreshTokenDTO, IMobileTokens, IMobileLoginResult
    │   ├── refresh-token.model.ts                 # NUEVO — colección refresh_tokens
    │   ├── auth.validation.ts                     # TOCAR — mobileLoginSchema, refreshTokenSchema
    │   ├── refresh-token.service.ts               # NUEVO — emisión, rotación, revocación, acceso
    │   ├── auth.service.ts                        # TOCAR — verifyCredentials, mobileLogin, refreshMobileSession, mobileLogout
    │   ├── session.service.ts                     # TOCAR — revokeUserSessions revoca también refresh
    │   ├── auth.controller.ts                     # TOCAR — 3 controllers delgados
    │   ├── auth.routes.ts                         # TOCAR — /mobile/login|refresh|logout
    │   ├── mobile-auth.routes.test.ts             # NUEVO
    │   ├── refresh-token.service.test.ts          # NUEVO
    │   └── refresh-token.isolation.test.ts        # NUEVO
    ├── middlewares/
    │   ├── authenticate-jwt.middleware.ts         # TOCAR — readAccessToken(req), rechaza typ refresh
    │   ├── csrf.middleware.ts                     # TOCAR — exime Bearer y /api/auth/mobile/*
    │   └── rate-limit.middleware.ts               # TOCAR — crearLimitadorLoginMovil (ip:email)
    └── utils/log-redaction.ts                     # TOCAR — refreshToken, accessToken, authorization
docs/
├── adr/0002-auth-token-transport.md               # TOCAR — sección «Actualización MOB-01»
├── api-contract.md                                # TOCAR — §2 y tabla de auth
└── data-model.md                                  # TOCAR — colección refresh_tokens
```

`app.ts` no cambia: `/api/auth` ya está montado y `csrfGuard` corre antes.

## Contratos

### Tipos (`auth.types.ts`)

```ts
export type MobilePlatform = 'ios' | 'android';

export interface MobileLoginDTO {
  email: string;
  password: string;
  deviceId: string;      // uuid generado por la app e instalado en secure store
  platform: MobilePlatform;
}

export interface RefreshTokenDTO {
  refreshToken: string;
}

export interface IMobileTokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number; // seconds
}

export interface IMobileLoginResult extends IMobileTokens {
  user: ISessionUser;
}
```

### Modelo (`refresh-token.model.ts`, colección `refresh_tokens`)

```ts
export interface IRefreshToken {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  deviceId: string;
  platform: MobilePlatform;
  family: string;          // uuid; all rotations of one login share it
  tokenHash: string;       // sha256 hex of the signed refresh JWT
  expiresAt: Date;
  usedAt: Date | null;     // set when rotated
  revokedAt: Date | null;  // set on reuse, logout, device re-login or session revocation
  createdAt: Date;
}
```

Índices (todos con `tenantId` primero):
- `{ tenantId: 1, tokenHash: 1 }` único.
- `{ tenantId: 1, userId: 1 }`, `{ tenantId: 1, family: 1 }`, `{ tenantId: 1, userId: 1, deviceId: 1 }`.
- TTL `{ expiresAt: 1 }` con `expireAfterSeconds: 0`.

Lectura y escritura **solo** con `*Scoped` de `repositories/base.repository.ts`.

### Refresh JWT

```
payload: { sub, tenantId, fam, jti, typ: 'refresh' }
options: { audience: 'sofiapp-refresh', expiresIn: `${MOBILE_REFRESH_TTL_DAYS}d` }
secret:  env.JWT_SECRET
```

`verifyRefreshJwt(token)` exige `audience` y `typ === 'refresh'`; cualquier fallo → `AppError(401)`.

### Validación (`auth.validation.ts`)

```ts
mobileLoginSchema = { body: z.object({ email: z.string().email(), password: z.string().min(1),
  deviceId: z.string().uuid(), platform: z.enum(['ios', 'android']) }).strict(), params: {}, query: {} }
refreshTokenSchema = { body: z.object({ refreshToken: z.string().min(1).max(4096) }).strict(), ... }
```

### Servicio (`refresh-token.service.ts`)

| Función | Qué hace |
|---|---|
| `issueRefreshToken(tenantId, userId, { deviceId, platform, family? }, session?)` | Firma el JWT, guarda el hash, devuelve el token en claro (una sola vez). |
| `rotateRefreshToken(token)` | `verifyRefreshJwt` → `tenantId` del token → `findOneAndUpdateScoped({ tokenHash, usedAt: null, revokedAt: null, expiresAt: { $gt: now } }, { usedAt: now })`. Si no actualiza: si existe por hash → reutilización → `revokeFamily` y `401`; si no existe → `401`. Si actualiza → `assertRefreshAccess` → emite refresh nuevo en la misma familia. Devuelve `{ tenantId, user, refreshToken }`. |
| `revokeFamily(tenantId, family)` | `updateManyScoped({ family, revokedAt: null }, { revokedAt: now })`. |
| `revokeDeviceFamilies(tenantId, userId, deviceId)` | Igual por dispositivo (login nuevo en el mismo equipo). |
| `revokeUserRefreshTokens(tenantId, userId, session?)` | Igual por usuario; lo llama `revokeUserSessions`. |
| `assertRefreshAccess(tenantId, userId)` | `findByIdScoped(User)`; `401` si no existe, inactivo o eliminado. Devuelve `ISessionUserSource`. Comentario: `// HU-SAAS-06: tenant suspension check goes here (ADR 0025, D14).` |

### `auth.service.ts`

- Extraer `verifyCredentials(email, password)` de `login()` (misma lógica y mismo `401` genérico).
  `login()` web queda con el mismo comportamiento.
- `firmarSesion(session, iat?, expiresIn?)`: `expiresIn` opcional; la web sigue con `JWT_EXPIRES_IN`.
- `mobileLogin(dto)`: `verifyCredentials` → si `rol === 'superadmin'` → `AppError(403)` →
  `revokeDeviceFamilies` → `issueRefreshToken` (familia nueva) → access con
  `JWT_MOBILE_ACCESS_EXPIRES_IN`.
- `refreshMobileSession(token)`: `rotateRefreshToken` → access nuevo con la sesión de
  `mapUserToSession(user)`.
- `mobileLogout(token)`: intenta `verifyRefreshJwt` **ignorando expiración**; si es válido, revoca la
  familia; cualquier error se traga (logout idempotente).

### `session.service.ts`

`revokeUserSessions(tenantId, userId, session?)` además llama
`revokeUserRefreshTokens(tenantId, userId, session)` antes de devolver `revokedAt`.

### Endpoints

| Método | Ruta | Middlewares | Respuesta |
|---|---|---|---|
| POST | `/api/auth/mobile/login` | `crearLimitadorLoginMovil()` → `validate(mobileLoginSchema)` → `asyncHandler` | `200 IMobileLoginResult` |
| POST | `/api/auth/mobile/refresh` | `validate(refreshTokenSchema)` → `asyncHandler` | `200 IMobileTokens` |
| POST | `/api/auth/mobile/logout` | `validate(refreshTokenSchema)` → `asyncHandler` | `204` |

Rutas públicas (sin `authenticateJWT`): el `tenantId` sale del refresh firmado (refresh, logout) o de
la resolución por email del login (ADR 0003). Ningún `tenantId` del body.

### Middlewares

- `authenticate-jwt.middleware.ts`: `readAccessToken(req)` — si existe el header `Authorization`, usa
  solo `Bearer <token>` (formato inválido → `401`); si no, la cookie `token`. Tras verificar, si
  `payload.typ === 'refresh'` → `401`. El resto (revocación, `rolEmpresa`) igual.
- `csrf.middleware.ts`: exime `Authorization: Bearer …` y las rutas `/api/auth/mobile/login`,
  `/refresh`, `/logout`.
- `rate-limit.middleware.ts`: `crearLimitadorLoginMovil()` con clave
  `${ipKeyGenerator(req.ip)}:${email normalizado}` (el limitador corre antes de `validate`: si el email
  no es string, usar solo la IP). Ventana 15 min, max `RATE_LIMIT_MOBILE_LOGIN_MAX`.

## Notas

- **Regla 2:** ningún endpoint lee `tenantId` del cliente. El refresh lo toma de un JWT firmado por el
  servidor, igual que el resto de la API lo toma del access token.
- **Carrera:** dos refresh simultáneos con el mismo token → el segundo revoca la familia. Es
  intencional; el cliente (MOB-03) debe serializar el refresh.
- **TTL de revocaciones:** `SESSION_REVOCATION_TTL_MS` (7 d) cubre de sobra el access móvil de 15 min;
  los refresh se revocan explícitamente, así que no dependen de ese TTL.
- **Logs:** nunca loguear el token ni el hash; solo `family` y `userId`.
- Mensajes de `AppError` en español; nombres, comentarios y tests en inglés (regla 8).

## Verificación

- `pnpm --filter @sofiapp/api typecheck`
- `pnpm --filter @sofiapp/api test`
- Manual: `curl` login móvil → `GET /api/auth/me` con Bearer → refresh dos veces con el mismo token (el
  segundo `401` y el refresh nuevo también muere) → desactivar al usuario desde la web → refresh `401`.
