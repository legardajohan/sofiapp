# MOB-04 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama: `feat/MOB-04`, apilada sobre
> `feat/ADR-0027` (en revisión hacia `develop`; al fusionarse, traer `develop` aquí antes del PR).

## Implementación

### 1. Validación temprana pnpm + Metro (criterios 1, 3)
- [x] Scaffold de `apps/mobile` con el último SDK estable (`expo-router`, `expo-dev-client`), nombre
      `@sofiapp/mobile`, TypeScript `strict`.
- [x] Catálogo: `react`, `react-dom`, `@types/react` a la versión exacta del SDK; `pnpm install`;
      `pnpm why react -r` con una sola versión.
- [x] `metro.config.js` con la config por defecto de Expo; dependencias `workspace:*` de `shared`,
      `core` y `api-client`; una pantalla mínima que los importa abre en Android.
      _Hecho sin dispositivo: `expo export --platform android` empaqueta los tres paquetes (Metro +
      pnpm aislado). Falta abrirla en un emulador o teléfono (sin Android SDK en esta máquina)._
- [x] ~~Solo si falla: `node-linker=hoisted` en `.npmrc`~~ No hizo falta.

### 2. Variantes y entorno (criterios 2, 6)
- [x] `app.config.ts` con `resolveVariant` y las tres variantes (`co.sofiapp.app[.dev|.staging]`).
- [x] `eas.json` con perfiles `development`, `staging` y `production` y su `EXPO_PUBLIC_API_URL`.
- [ ] `.env.example` con `EXPO_PUBLIC_API_URL` y su descripción _(pendiente: lo crea el equipo; los
      permisos de la sesión bloquean `.env*`. Contenido en `apps/mobile/CLAUDE.md` §9)_.
- [x] `.env*` locales en `.gitignore`.

### 3. Tema y componentes (criterios 4, 5)
- [x] `scripts/sync-mobile-tokens.mjs` (genera `global.css` y `src/theme/tokens.generated.ts`;
      `--check`).
- [x] NativeWind 4: `babel.config.js`, `metro.config.js` con `withNativeWind`, `tailwind.config.js`
      con el mapeo de la web, `nativewind-env.d.ts`.
- [x] `react-native-reusables`: `components.json`, `src/lib/utils.ts`, `Text`, `Button`, `Card`.
- [x] `src/theme/nav-theme.ts` y `use-theme-colors.ts`; `app/_layout.tsx` con el tema del sistema.
- [x] Invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` y
      escribir `ShowcaseScreen` (`app/index.tsx`), prolija en light y dark.

### 4. Calidad y control (criterios 7, 8)
- [x] `packages/eslint-config` (`base.js`); la web lo extiende sin cambiar su resultado.
- [x] `eslint.config.js` del móvil (base + `eslint-config-expo`).
- [x] Jest con `jest-expo` + RNTL (`jest.config.js`).
- [x] `scripts/check-mobile-billing.mjs`.
- [x] Scripts del móvil (`dev`, `android`, `ios`, `typecheck`, `lint`, `test`, `tokens`); `turbo.json`
      y `package.json` raíz con `dev:mobile`.

### 5. CI (criterio 8)
- [x] Arreglar `KnowledgeBasePage.test.tsx` (desbordamiento de pila previo).
- [x] `.github/workflows/ci.yml` (Node 24, pnpm, Redis, `turbo run build typecheck lint test`).

### 6. Docs
- [x] `apps/mobile/CLAUDE.md`: comandos, variantes e identificadores, tokens generados, estado.
- [x] `docs/architecture.md`: `apps/mobile` y CI.
- [x] `CLAUDE.md` raíz: comandos de calidad del móvil.

## Tests

- [x] `ShowcaseScreen`: renderiza los textos en español y usa `core` (`roleLabel`).
- [x] Tema: con el esquema `light` y `dark` simulado, `useThemeColors()` devuelve los tokens de cada
      uno y la pantalla muestra «Tema: claro» / «Tema: oscuro».
- [x] `app.config.test.ts`: cada variante con su nombre, identificador y esquema; valor desconocido
      lanza error; sin valor → `development`.
- [x] `check-mobile-billing.test.mjs`: cada regla con un caso que falla (código 1) y textos legítimos
      que pasan, incluido `SUBSCRIPTION_REQUIRED_CODE` de `@sofiapp/shared/auth`.
- [x] `sync-mobile-tokens.test.mjs`: extrae light y dark de un CSS de ejemplo; `--check` falla si el
      generado está desactualizado.
- [x] Web: suite completa en verde, incluido `KnowledgeBasePage.test.tsx`.
- [x] Backend: tests de aislamiento en verde (sin cambios en el backend).

## Verificación final

- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` en verde.
- [ ] Dev build `development` abre en Android y cambia de tema con el sistema; sin errores en Metro.
- [ ] `eas build --profile development --platform ios` compila.
- [x] `pnpm --filter @sofiapp/web build && lint && test` en verde.
- [x] `pnpm --filter @sofiapp/api typecheck` y `test` en verde (incluye aislamiento).
- [x] `pnpm why react -r`: una sola versión.
- [ ] Workflow de CI en verde en el PR.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 (sin `tenantId` en el cliente).
- [x] `git status` sin capturas ni archivos ajenos.

## Definición de "hecho"

Los 11 criterios de `spec.md` cubiertos, todo en verde, docs actualizadas y `spec.md` con
`**Estado:** implementado`.
