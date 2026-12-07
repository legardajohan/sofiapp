# MOB-04 — App Expo en el monorepo con tema compartido (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 4 de `docs/plans/07-app-movil.md`; aplica ADR 0027 (D1, D6, D7, D12, D13) y las
> reglas de `apps/mobile/CLAUDE.md`. Las reglas de tiendas son las de `docs/plans/02-movil.md`
> (M1–M3 y §5.1). Manda el `CLAUDE.md` raíz (regla 8: código en inglés, UI en español).

**Estado:** creado

## Historia

Como equipo de desarrollo quiero la app Expo integrada al monorepo con el sistema de diseño del
proyecto para construir pantallas consistentes con la web.

## Objetivo

`apps/mobile` hoy solo tiene su `CLAUDE.md`. Se crea la app `@sofiapp/mobile` con Expo, `expo-router`
y dev builds, conectada a los paquetes de MOB-03 (`@sofiapp/shared`, `@sofiapp/core`,
`@sofiapp/api-client`) y con el mismo sistema de diseño de la web: los tokens semánticos de
`apps/frontend/src/index.css` en light y dark, servidos con NativeWind y los componentes de
`react-native-reusables`.

También se crea el **primer CI del repo** (GitHub Actions) y en él el control que hace fallar el build
si aparece facturación en el código móvil (D6). No hay pantallas de producto: login y sesión son
MOB-05.

## Decisiones

| # | Decisión | Por qué |
|---|---|---|
| D1 | **Último SDK estable de Expo** al implementar (hoy SDK 57: React Native 0.86, React 19.2), Nueva Arquitectura, `expo-router` y `expo-dev-client`. No se usa Expo Go. | ADR 0027 D1. El push y los módulos nativos de MOB-07/08 exigen dev build. |
| D2 | **Una sola versión de React** en el monorepo: el catálogo de pnpm fija `react`, `react-dom` y `@types/react` a la versión **exacta** que pide el SDK; la web la adopta. | Criterio de MOB-03 y riesgo «dos instancias de React» del plan 05 §6. |
| D3 | **NativeWind 4 + Tailwind CSS 3.** NativeWind 5 sigue en *release candidate* y `react-native-reusables` no lo soporta; la web también usa Tailwind 3. Se revisa al abrir la spec si cambió. | Estabilidad y mismas clases que la web. |
| D4 | **Una sola fuente de tokens:** `apps/frontend/src/index.css`. Un script genera los tokens del móvil (`global.css` y los colores para la navegación) y el `lint` del móvil falla si están desactualizados. No se copian a mano. | `apps/mobile/CLAUDE.md` §2.2: mismos nombres, prohibido hardcodear. Evita que web y móvil se separen. |
| D5 | **El tema sigue al sistema** (claro u oscuro del teléfono), sin selector manual en esta spec. | Criterio de aceptación; el selector, si se quiere, va con los ajustes de MOB-05. |
| D6 | **Metro con la configuración por defecto de Expo** para monorepos con pnpm (aislado). `node-linker=hoisted` **solo** si un módulo nativo falla, documentando cuál y por qué. Es lo primero que se valida. | Expo soporta instalaciones aisladas desde SDK 54; `hoisted` cambia también la web y el backend. |
| D7 | **Variantes `development`, `staging` y `production`** elegidas con `APP_VARIANT` en `app.config.ts`, cada una con nombre, esquema de enlaces e identificador propios, para poder instalarlas juntas. | Probar staging sin borrar la app de producción. |
| D8 | **Identificador** en notación inversa del dominio `sofiapp.co`: `co.sofiapp.app` (prod), `co.sofiapp.app.staging` y `co.sofiapp.app.dev`; mismo valor para el bundle ID de iOS y el package de Android. Queda fijo al publicar en las tiendas (MOB-09). | El dominio del producto es `sofiapp.co` (la web corre en `app.sofiapp.co`). |
| D9 | **`EXPO_PUBLIC_API_URL` por variante**, definida en los perfiles de `eas.json` y en `.env` locales no versionados. Es pública (va en el bundle): nunca un secreto. | Equivalente móvil de `VITE_API_BASE_URL`. |
| D10 | **Verificación de plataformas:** Android en emulador o dispositivo local. iOS: el dev build se compila en **EAS Build** (no se puede en Windows); instalarlo en un iPhone queda pendiente hasta tener la cuenta Apple Developer. | Decidido el 2026-12-07. |
| D11 | **CI mínimo en GitHub Actions:** en cada PR y push a `develop`/`main`, `pnpm install --frozen-lockfile` y `turbo run build typecheck lint test` de **todo** el monorepo. El control anti-billing corre dentro del `lint` del móvil. | Decidido el 2026-12-07. Hoy el repo no tiene CI. |
| D12 | **Control anti-billing** como script (`scripts/check-mobile-billing.mjs`), con su propio test que demuestra que falla. Prohíbe en `apps/mobile/src` y `apps/mobile/app`: `billing`, `wompi`, `/api/billing`, la raíz de `@sofiapp/shared` y textos de precio (palabras de cobro y montos). **Permite** el código de acceso `SUBSCRIPTION_REQUIRED` / `SUBSCRIPTION_REQUIRED_CODE` de `@sofiapp/shared/auth`: es la señal de acceso no disponible (ADR 0025 §4, ADR 0027 D7), no un cobro. | 02-movil.md §5.1, ADR 0027 D6. Un script es más simple de probar que una regla de ESLint. |
| D13 | **ESLint compartido:** `packages/eslint-config` con la base común (JS + TypeScript + reglas de hooks) que usan la web y el móvil; cada app añade lo suyo (Vite/React Refresh en la web, `eslint-config-expo` en el móvil). | Tarea de la spec. Mismas reglas de código en ambas apps. |
| D14 | **Tests con Jest (`jest-expo`) y React Native Testing Library.** El resto del repo sigue con Vitest. | `jest-expo` es el camino soportado para módulos nativos de Expo. |

## Alcance

**Incluye**

- `apps/mobile` (`@sofiapp/mobile`): Expo con `expo-router`, `expo-dev-client`, TypeScript `strict`.
- `app.config.ts` con las tres variantes (D7, D8) y `eas.json` con perfiles `development`, `staging`
  y `production` (solo para compilar; publicar es MOB-09).
- Metro para el monorepo y validación temprana de que importa `shared`, `core` y `api-client`.
- NativeWind 4, `global.css` generado desde los tokens de la web y `tailwind.config` con el mismo
  mapeo de colores y radios que la web.
- `react-native-reusables`: configuración y los componentes base `Text`, `Button` y `Card`.
- Una pantalla de muestra (español) que usa los tres paquetes y cambia de tema con el sistema.
- Jest + RNTL, ESLint, `typecheck` y `test` en Turborepo; tarea `dev:mobile`.
- `packages/eslint-config` y la web usándolo sin cambiar sus reglas.
- `scripts/sync-mobile-tokens.mjs` y `scripts/check-mobile-billing.mjs` con sus tests.
- `.github/workflows/ci.yml`.
- Arreglar `KnowledgeBasePage.test.tsx` de la web: se cae por desbordamiento de pila desde antes de
  MOB-03 y dejaría el CI en rojo desde el primer día.
- Docs: `apps/mobile/CLAUDE.md` (comandos, variantes, tokens), `docs/architecture.md`, README raíz o
  sección de comandos del `CLAUDE.md` raíz.

**Fuera**

- Login, sesión, `TokenStore` con `expo-secure-store`, pantalla de acceso no disponible (MOB-05).
- Bandeja, hilo y cualquier pantalla de producto (MOB-06, MOB-07).
- Push de extremo a extremo (MOB-08).
- Publicación en tiendas, credenciales de firma de producción, OTA (MOB-09).
- Selector manual de tema.
- Cambios en el backend.

## Criterios de aceptación

1. **Arranque Android.** El dev build de la variante `development` se instala y abre en un emulador
   o dispositivo Android y muestra la pantalla de muestra sin errores en la consola de Metro.
2. **Compilación iOS.** El perfil `development` de EAS compila para iOS sin errores (D10).
3. **Paquetes compartidos.** La pantalla de muestra importa y usa `@sofiapp/shared/auth`,
   `@sofiapp/core` y `@sofiapp/api-client`; Metro los resuelve con pnpm sin rutas relativas entre
   paquetes.
4. **Tema.** La pantalla cambia entre light y dark al cambiar el tema del sistema, con los colores de
   los tokens de la web. Un test lo comprueba en ambos esquemas.
5. **Tokens sincronizados.** Los tokens del móvil se generan desde `apps/frontend/src/index.css`; si
   alguien cambia un token de la web sin regenerar, el `lint` del móvil falla.
6. **Variantes.** `APP_VARIANT=development|staging|production` produce nombre, identificador
   (`co.sofiapp.app[.dev|.staging]`) y `EXPO_PUBLIC_API_URL` distintos. Un test de `app.config.ts`
   lo comprueba.
7. **Anti-billing.** `scripts/check-mobile-billing.mjs` falla con exit code distinto de 0 si
   `apps/mobile/src` o `apps/mobile/app` contiene `billing`, `wompi`, `/api/billing`, un import de la
   raíz de `@sofiapp/shared` o textos de precio; su test lo demuestra con casos que deben fallar y
   casos que deben pasar (entre ellos, `SUBSCRIPTION_REQUIRED_CODE` importado de
   `@sofiapp/shared/auth`, que pasa). Corre en el `lint` del móvil.
8. **Turborepo y CI.** `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` pasa en local, y
   el workflow de GitHub Actions corre `build`, `typecheck`, `lint` y `test` de todo el monorepo y
   queda en verde en el PR.
9. **Una sola versión de React** en todo el monorepo (`pnpm why react -r`), igual a la que pide el
   SDK de Expo; build, lint y test de la web en verde con ella.
10. **Sin regresiones.** Web: build, lint y test en verde (incluido `KnowledgeBasePage.test.tsx`).
    Backend: `pnpm --filter @sofiapp/api typecheck` y `test` en verde, incluidos los tests de
    aislamiento multi-tenant (esta spec no toca el backend, pero el CI los corre).
11. **Sin `tenantId` del cliente.** Nada en `apps/mobile` envía `tenantId` (regla 2); el código de
    muestra no hace peticiones al API.

## Dependencias

- **MOB-03** (paquetes `core` y `api-client`, catálogo de pnpm). Rama apilada: `feat/MOB-04` parte
  de `feat/ADR-0027`, que ya integra ADR 0027 y MOB-01 a MOB-03 y está en revisión hacia `develop`.
  Al fusionarse ese PR, se trae `develop` a `feat/MOB-04` y su PR va contra `develop`. Si el revisor
  pide cambios, se hacen en `feat/ADR-0027` y se fusionan aquí.
- Cuenta de Expo (plan gratis) para EAS Build de iOS. Cuenta Apple Developer: no hace falta en esta
  spec (D10).
- URL del API de staging y producción para `EXPO_PUBLIC_API_URL` (la de producción es la que usa
  `VITE_API_BASE_URL` en Vercel).
