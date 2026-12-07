# MOB-03 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-03`, apilada sobre
> `feat/MOB-02`.

## Implementación

### 1. Monorepo
- [x] `pnpm-workspace.yaml`: `catalog` con `react`, `react-dom`, `@types/react`, `@tanstack/react-query`.
- [x] Web: esas dependencias con `catalog:`; `pnpm install`; `pnpm why react` con una sola versión.

### 2. `@sofiapp/shared/auth` (criterio 8)
- [x] `src/auth/roles.ts`: `USER_ROLES`, `COMPANY_ROLES`, `MOBILE_PLATFORMS` y sus tipos.
- [x] `src/auth/auth.schemas.ts`: esquemas de login, login móvil, refresh y cambio de contraseña
      (mismas reglas y mensajes); DTOs con `z.infer`; `ISessionUser`, `IMobileTokens`, `IMobileLoginResponse`.
- [x] `src/auth/index.ts` y `exports["./auth"]`; `zod` como dependencia (misma versión que el backend).
- [x] Backend: `auth.validation.ts` compone los esquemas; `auth.types.ts` usa los tipos (alias legados).

### 3. `@sofiapp/core` (criterios 1, 7)
- [x] `package.json` (build `tsc`, test `vitest`, lint = control de paquetes), `tsconfig` (ES2022, `types: []`).
- [x] Mover con nombres en inglés: `roles.ts`, `format.ts`, `currency.ts`, `agenda.ts`, `user-groups.ts` (genérico).
- [x] Tests: el de agenda migrado + roles, formato, moneda y grupos.

### 4. `@sofiapp/api-client` (criterios 1, 3, 4, 5)
- [x] `package.json`, `tsconfig`, `platform.d.ts`.
- [x] `errors.ts` (`ApiError`, `isApiError`, `apiErrorMessage`) y `access-events.ts`.
- [x] `transport.ts`: ejecución común (fetch, timeout, JSON, 204, `ApiError`, eventos).
- [x] `cookie-csrf.transport.ts`.
- [x] `bearer.transport.ts` con `TokenStore` y refresh en vuelo único.
- [x] `auth.api.ts`: `createAuthApi`.
- [x] `scripts/check-shared-packages.mjs` en el `lint` de `core` y `api-client`.

### 5. Web (criterios 2, 7)
- [x] `src/api/auth-client.ts` con `onAccessEvent` equivalente al interceptor actual.
- [x] `features/auth/api.ts` delega en `authApi` (firmas iguales); `changeOwnPassword` por `authApi`.
- [x] `LoginPage` y `motivoError` con `apiErrorMessage` (aceptan también axios).
- [x] `authStore`: `UserRol`/`RolEmpresa` desde `@sofiapp/shared/auth`.
- [x] Importaciones de `src/lib/*` → `@sofiapp/core` con los nombres nuevos; borrar los cinco archivos.

### 6. Docs
- [x] `apps/mobile/CLAUDE.md` §6: guía de extracción paso a paso (shared → core → api-client → web).
- [x] `apps/frontend/CLAUDE.md`: cliente HTTP durante la convivencia.
- [x] `docs/architecture.md`: estado de los paquetes.

## Tests

- [x] `core`: roles (jerarquía y `creatableRoles`), formato, moneda (`Sin calcular`, `—`), agenda,
      grupos (orden, inactivos, `groupForBackend`).
- [x] `CookieCsrfTransport`: `credentials: 'include'`; `X-CSRF-Token` solo en mutadoras; 401 →
      `session-ended`; 403 `TENANT_SUSPENDED` → `access-unavailable`; 204; timeout; `ApiError` con el
      `message` del backend.
- [x] `BearerTransport`: tres 401 simultáneos → un solo refresh y tres reintentos; petición que
      llega durante el refresh espera; refresh fallido → `clear`, `session-ended`, todas rechazadas;
      reintento único (un 401 después del refresh no vuelve a refrescar); login y refresh no refrescan;
      «Sesión revocada.» → motivo `revoked`; `TENANT_SUSPENDED`.
- [x] `createAuthApi`: rutas, métodos y cuerpos; ninguna petición lleva `tenantId`.
- [x] Web: `LoginPage.test.tsx` y tests de usuarios en verde con el cliente nuevo.
- [x] Backend: tests de auth y aislamiento en verde con los esquemas de `shared`.

## Verificación final

- [x] `core` y `api-client`: build, test y lint (control de plataforma y billing) en verde.
- [x] `pnpm --filter @sofiapp/web build && lint && test` en verde (1272 tests). `KnowledgeBasePage.test.tsx`
      se cae por desbordamiento de pila **también sin MOB-03** (fallo previo, fuera de alcance).
- [x] `pnpm --filter @sofiapp/api typecheck` y `test` en verde (incluye aislamiento).
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 (sin `tenantId` en peticiones del cliente).
- [ ] Prueba manual de la web: login, recarga, cambio de contraseña, logout, sesión expirada.
      _(Pendiente: sin Redis local no se pudo levantar el backend.)_
- [x] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

Los 10 criterios de `spec.md` cubiertos, todo en verde, docs actualizadas y `spec.md` con
`**Estado:** implementado`.
