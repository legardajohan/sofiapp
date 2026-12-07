# MOB-03 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-03`, apilada sobre
> `feat/MOB-02`.

## Implementación

### 1. Monorepo
- [ ] `pnpm-workspace.yaml`: `catalog` con `react`, `react-dom`, `@types/react`, `@tanstack/react-query`.
- [ ] Web: esas dependencias con `catalog:`; `pnpm install`; `pnpm why react` con una sola versión.

### 2. `@sofiapp/shared/auth` (criterio 8)
- [ ] `src/auth/roles.ts`: `USER_ROLES`, `COMPANY_ROLES`, `MOBILE_PLATFORMS` y sus tipos.
- [ ] `src/auth/auth.schemas.ts`: esquemas de login, login móvil, refresh y cambio de contraseña
      (mismas reglas y mensajes); DTOs con `z.infer`; `ISessionUser`, `IMobileTokens`, `IMobileLoginResponse`.
- [ ] `src/auth/index.ts` y `exports["./auth"]`; `zod` como dependencia (misma versión que el backend).
- [ ] Backend: `auth.validation.ts` compone los esquemas; `auth.types.ts` usa los tipos (alias legados).

### 3. `@sofiapp/core` (criterios 1, 7)
- [ ] `package.json` (build `tsc`, test `vitest`, lint = control de paquetes), `tsconfig` (ES2022, `types: []`).
- [ ] Mover con nombres en inglés: `roles.ts`, `format.ts`, `currency.ts`, `agenda.ts`, `user-groups.ts` (genérico).
- [ ] Tests: el de agenda migrado + roles, formato, moneda y grupos.

### 4. `@sofiapp/api-client` (criterios 1, 3, 4, 5)
- [ ] `package.json`, `tsconfig`, `platform.d.ts`.
- [ ] `errors.ts` (`ApiError`, `isApiError`, `apiErrorMessage`) y `access-events.ts`.
- [ ] `transport.ts`: ejecución común (fetch, timeout, JSON, 204, `ApiError`, eventos).
- [ ] `cookie-csrf.transport.ts`.
- [ ] `bearer.transport.ts` con `TokenStore` y refresh en vuelo único.
- [ ] `auth.api.ts`: `createAuthApi`.
- [ ] `scripts/check-shared-packages.mjs` en el `lint` de `core` y `api-client`.

### 5. Web (criterios 2, 7)
- [ ] `src/api/auth-client.ts` con `onAccessEvent` equivalente al interceptor actual.
- [ ] `features/auth/api.ts` delega en `authApi` (firmas iguales); `changeOwnPassword` por `authApi`.
- [ ] `LoginPage` y `motivoError` con `apiErrorMessage` (aceptan también axios).
- [ ] `authStore`: `UserRol`/`RolEmpresa` desde `@sofiapp/shared/auth`.
- [ ] Importaciones de `src/lib/*` → `@sofiapp/core` con los nombres nuevos; borrar los cinco archivos.

### 6. Docs
- [ ] `apps/mobile/CLAUDE.md` §6: guía de extracción paso a paso (shared → core → api-client → web).
- [ ] `apps/frontend/CLAUDE.md`: cliente HTTP durante la convivencia.
- [ ] `docs/architecture.md`: estado de los paquetes.

## Tests

- [ ] `core`: roles (jerarquía y `creatableRoles`), formato, moneda (`Sin calcular`, `—`), agenda,
      grupos (orden, inactivos, `groupForBackend`).
- [ ] `CookieCsrfTransport`: `credentials: 'include'`; `X-CSRF-Token` solo en mutadoras; 401 →
      `session-ended`; 403 `TENANT_SUSPENDED` → `access-unavailable`; 204; timeout; `ApiError` con el
      `message` del backend.
- [ ] `BearerTransport`: tres 401 simultáneos → un solo refresh y tres reintentos; petición que
      llega durante el refresh espera; refresh fallido → `clear`, `session-ended`, todas rechazadas;
      reintento único (un 401 después del refresh no vuelve a refrescar); login y refresh no refrescan;
      «Sesión revocada.» → motivo `revoked`; `TENANT_SUSPENDED`.
- [ ] `createAuthApi`: rutas, métodos y cuerpos; ninguna petición lleva `tenantId`.
- [ ] Web: `LoginPage.test.tsx` y tests de usuarios en verde con el cliente nuevo.
- [ ] Backend: tests de auth y aislamiento en verde con los esquemas de `shared`.

## Verificación final

- [ ] `core` y `api-client`: build, test y lint (control de plataforma y billing) en verde.
- [ ] `pnpm --filter @sofiapp/web build && lint && test` en verde.
- [ ] `pnpm --filter @sofiapp/api typecheck` y `test` en verde (incluye aislamiento).
- [ ] Checklist de PR de `docs/multi-tenancy.md` §9 (sin `tenantId` en peticiones del cliente).
- [ ] Prueba manual de la web: login, recarga, cambio de contraseña, logout, sesión expirada.
- [ ] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

Los 10 criterios de `spec.md` cubiertos, todo en verde, docs actualizadas y `spec.md` con
`**Estado:** implementado`.
