# MOB-03 — Paquetes `core` y `api-client` con transporte inyectable (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 3 de `docs/plans/07-app-movil.md`; aplica ADR 0027 (D2, D3, D6, D7, D12, D14) y
> la guía de extracción de `apps/mobile/CLAUDE.md` §6. Manda el `CLAUDE.md` raíz (regla 8: código en
> inglés).

**Estado:** implementado

> **Nota posterior (2026-12-07).** El ADR de la estrategia móvil se renumeró de 0025 a 0027. Al traer
> develop (ADR 0025, pago primero), el evento `access-unavailable` lo dispara el
> `402 { code: 'SUBSCRIPTION_REQUIRED' }` y no el `403 TENANT_SUSPENDED` (retirado sin emitirse);
> `@sofiapp/shared/auth` exporta `SUBSCRIPTION_REQUIRED_CODE` e `ISessionProfile`
> (`subscriptionRequired`), y el transporte de la web avisa el 402 igual que el cliente axios.

## Historia

Como equipo de desarrollo quiero la lógica y el acceso al API en paquetes compartidos para escribir
una sola vez lo que usan la web y el móvil.

## Objetivo

Hoy toda la lógica de cliente vive en `apps/frontend`: el cliente HTTP es axios con cookie y CSRF
leído de `document.cookie`, los roles y formatos están en `src/lib` y los tipos de sesión se repiten
en backend y web. La app móvil (MOB-04 en adelante) no puede reutilizar nada de eso.

Se crean dos paquetes sin DOM ni React Native:

- **`@sofiapp/core`**: lógica pura (roles, formatos, moneda, agenda, grupos de usuarios).
- **`@sofiapp/api-client`**: funciones del API sobre un `HttpTransport` inyectable, con dos
  implementaciones: `CookieCsrfTransport` (web) y `BearerTransport` con `TokenStore` (móvil).

Y `@sofiapp/shared` recibe los esquemas Zod de auth y sesión. Solo se migran **auth, sesión y roles**;
lo demás se extrae cuando el móvil lo necesite (MOB-06, MOB-07).

## Decisiones

1. **Nombres en inglés en los paquetes nuevos (regla 8).** Al mudar `lib/roles.ts`, `format`,
   `currency`, `agenda` y `grupos-usuarios` a `core` se renombran sus exports al inglés (tabla en
   `plan.md`) y la web actualiza sus importaciones; los archivos de `src/lib` se borran (una sola
   fuente, sin reexportaciones de compatibilidad). Los **campos legados** del API (`rolEmpresa`,
   `esPrincipal`, `nombre`, `activo`, `coordinadorId`) y los **valores** de enums legados
   (`'administrador'`, `'asesor'`…) no cambian: son datos del borde. Los textos de UI siguen en español.
2. **Sin DOM ni React Native, comprobado.** Los `tsconfig` de los paquetes usan `lib: ["ES2022"]`
   sin `DOM` y `types: []`. Lo que ambos entornos tienen en común (`fetch`, `AbortController`,
   `setTimeout`) se declara en un archivo de tipos mínimo del paquete. Un script falla si el código
   menciona `document`, `window`, `localStorage`, `react-native` o `expo`.
3. **`fetch` inyectado, no axios.** Los transportes reciben `fetch` por parámetro (la web y React
   Native lo tienen). La web conserva axios (`apiClient`) para todo lo que **no** se migra en esta
   spec; convive con `api-client` hasta que cada feature se extraiga.
4. **CSRF inyectado.** `CookieCsrfTransport` recibe `readCsrfToken()`; la web la implementa con
   `document.cookie`. Peticiones mutadoras con `X-CSRF-Token`, `credentials: 'include'`, timeout de
   10 s: lo mismo que hace hoy `apiClient`.
5. **Refresh en vuelo único** en `BearerTransport`: varios `401` simultáneos comparten **una** sola
   llamada a `/api/auth/mobile/refresh` (MOB-01 no tiene ventana de gracia: dos refresh con el mismo
   token revocan la familia). Las peticiones que arrancan mientras se renueva esperan el token nuevo.
   Cada petición se reintenta **una** vez; si el refresh falla, se borran los tokens.
6. **Eventos de acceso, no pantallas.** Los transportes no navegan: emiten `AccessEvent`
   (`session-ended` con motivo `expired` | `revoked`, y `access-unavailable` con código
   `TENANT_SUSPENDED`) a un `onAccessEvent` inyectado. La web lo traduce a su logout actual; el móvil
   (MOB-05) al mensaje único de D7.
7. **Errores tipados.** `api-client` lanza `ApiError { status, message, code?, data }` con el
   `message` del backend. La web acepta `ApiError` y errores de axios en sus helpers de mensajes
   mientras conviven los dos clientes.
8. **Esquemas en `shared` por subruta.** Los esquemas Zod de auth y sesión van a
   `@sofiapp/shared/auth` (subruta nueva) y los DTOs se derivan con `z.infer`. El backend los compone
   en su `validation` sin cambiar el contrato. `core` y `api-client` importan solo esa subruta, nunca
   la raíz de `shared` (que exporta `billing.ts`, D6).
9. **Misma versión de React** con el *catalog* de pnpm (`pnpm-workspace.yaml`): `react`,
   `react-dom`, `@types/react` y `@tanstack/react-query` se declaran una vez y la web los usa con
   `catalog:`. MOB-04 hará lo mismo en `apps/mobile`. `api-client` **no** trae hooks de React en esta
   spec (se agregan con la primera pantalla que los use, MOB-06), así que no depende de React todavía.

## Alcance

Incluye:
- `packages/core` y `packages/api-client`: `package.json`, `tsconfig`, `exports`, build, tests y
  tareas de Turborepo.
- `core`: roles, formato, moneda, agenda y grupos de usuarios, con sus tests.
- `api-client`: `HttpTransport`, `CookieCsrfTransport`, `BearerTransport`, `TokenStore`, `ApiError`,
  `AccessEvent` y `createAuthApi` (login web, `me`, logout, cambio de contraseña, login, refresh y
  logout móviles).
- `shared/auth`: esquemas Zod y tipos de auth y sesión; el backend los usa.
- Web: auth y sesión por `api-client` (`features/auth/api.ts`, `changeOwnPassword`, arranque de
  sesión, manejo de 401); roles y formatos desde `core`.
- Catálogo de pnpm para React; control de plataforma y de billing para los paquetes.
- Docs: guía de extracción en `apps/mobile/CLAUDE.md`, `apps/frontend/CLAUDE.md` (cliente HTTP) y
  `docs/architecture.md`.

Fuera de alcance:
- Hooks de TanStack Query en `api-client` (MOB-06).
- Migrar el resto de features de la web (bandeja, contactos, reportes…): MOB-06, MOB-07 y siguientes.
- Socket compartido (`lib/socket.ts` sigue en la web; el móvil lo resuelve en MOB-06).
- La app Expo y su `TokenStore` con `expo-secure-store` (MOB-04, MOB-05).
- Emitir `TENANT_SUSPENDED` en el backend (HU-SAAS-06).

## Criterios de aceptación

1. `@sofiapp/core` y `@sofiapp/api-client` compilan con `lib: ["ES2022"]` sin `DOM` ni `types` de
   Node o React Native, y el control de plataforma pasa (sin `document`, `window`, `localStorage`,
   `react-native` ni `expo` en su código).
2. La web usa `api-client` para login, `me`, logout y cambio de la propia contraseña **sin cambio de
   comportamiento**: mismas cookies, mismo `X-CSRF-Token` en peticiones mutadoras, mismos mensajes de
   error en el login y en el diálogo de contraseña, mismo cierre de sesión ante un `401` con sesión
   activa y sin bucle con el `401` del arranque.
3. `BearerTransport` agrega `Authorization: Bearer <access>`; ante varios `401` simultáneos hace
   **una** sola llamada de refresh, guarda el par nuevo y reintenta cada petición pendiente una vez.
   Si el refresh falla, borra los tokens, emite `session-ended` y rechaza las pendientes con
   `ApiError` 401. Las rutas de login y refresh nunca disparan un refresh.
4. Un `403 { code: 'TENANT_SUSPENDED' }` emite `access-unavailable` en ambos transportes; un `401`
   sin sesión recuperable emite `session-ended` (`revoked` si el backend dice «Sesión revocada.»,
   `expired` en otro caso). Ningún transporte navega ni toca la interfaz.
5. Ningún archivo de `core` ni de `api-client` importa ni exporta billing (D6): importan
   `@sofiapp/shared/auth`, nunca la raíz de `shared`; un control lo comprueba.
6. `react`, `react-dom`, `@types/react` y `@tanstack/react-query` se declaran en el catálogo de pnpm
   y la web los consume con `catalog:`; `pnpm why react` muestra una sola versión.
7. Los exports de `core` están en inglés; los campos y valores legados del API se conservan. La web
   importa de `@sofiapp/core` y ya no existen `src/lib/{roles,format,currency,agenda,grupos-usuarios}.ts`.
8. El backend valida login, login móvil, refresh y cambio de contraseña con los esquemas de
   `@sofiapp/shared/auth`, con el mismo contrato y mensajes de hoy.
9. Tests en verde: `core` (lo que había más roles y grupos), `api-client` (refresh concurrente,
   reintento, fallo de refresh, suspensión, CSRF y cookie), web (`build`, `lint`, `test`) y backend
   (`typecheck`, `test`).
10. **Aislamiento multi-tenant:** ningún paquete ni la web envían `tenantId`; sale del token (regla 2).
    Los tests de aislamiento del backend siguen en verde y `pnpm --filter @sofiapp/api typecheck`
    (`tsc --noEmit`) en verde.

## Dependencias

- **ADR-0027**. **MOB-01** para el contrato de `/api/auth/mobile/*` que usa `BearerTransport`.
- Rama apilada sobre `feat/MOB-02` (la cadena va en orden). Lo consumen MOB-04, MOB-05 y MOB-06.
