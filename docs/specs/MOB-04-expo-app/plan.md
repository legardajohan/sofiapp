# MOB-04 — Plan técnico

> El CÓMO de `spec.md`. Rama `feat/MOB-04`, apilada sobre `feat/ADR-0027` (ADR 0027 + MOB-01..03, en revisión hacia `develop`). Las versiones exactas se
> fijan al implementar con `npx expo install --check`; aquí van las decisiones y la forma.

## Archivos a crear / tocar

```
pnpm-workspace.yaml                                # TOCAR — catálogo: react/react-dom/@types/react a la versión exacta del SDK
.npmrc                                             # NUEVO solo si hace falta node-linker=hoisted (D6)
turbo.json                                         # TOCAR — tarea dev:mobile (persistent, dependsOn ^build)
package.json                                       # TOCAR — script dev:mobile
.github/workflows/ci.yml                           # NUEVO — CI mínimo (D11)
scripts/
├── sync-mobile-tokens.mjs                         # NUEVO — index.css de la web → tokens del móvil (--check para lint)
├── sync-mobile-tokens.test.mjs                    # NUEVO — node:test
├── check-mobile-billing.mjs                       # NUEVO — control anti-billing (D12)
└── check-mobile-billing.test.mjs                  # NUEVO — node:test con casos que fallan y que pasan
packages/eslint-config/
├── package.json                                   # NUEVO — @sofiapp/eslint-config (privado, sin build)
└── base.js                                        # NUEVO — JS + typescript-eslint + react-hooks
apps/frontend/
├── eslint.config.js                               # TOCAR — extiende @sofiapp/eslint-config/base (mismas reglas)
├── package.json                                   # TOCAR — devDependency @sofiapp/eslint-config
└── src/features/knowledge-base/pages/KnowledgeBasePage.test.tsx   # TOCAR — arreglar el desbordamiento de pila
apps/mobile/
├── CLAUDE.md                                      # TOCAR — comandos, variantes, tokens, estado
├── package.json                                   # NUEVO — @sofiapp/mobile
├── app.config.ts                                  # NUEVO — variantes (D7, D8, D9)
├── app.config.test.ts                             # NUEVO
├── eas.json                                       # NUEVO — perfiles development / staging / production
├── babel.config.js                                # NUEVO — preset expo + nativewind
├── metro.config.js                                # NUEVO — getDefaultConfig + withNativeWind
├── tailwind.config.js                             # NUEVO — mismo mapeo de colores/radios que la web
├── global.css                                     # GENERADO — tokens light/dark
├── nativewind-env.d.ts                            # NUEVO
├── components.json                                # NUEVO — config de react-native-reusables
├── tsconfig.json                                  # NUEVO — extends expo/tsconfig.base, strict
├── eslint.config.js                               # NUEVO — @sofiapp/eslint-config/base + eslint-config-expo
├── jest.config.js                                 # NUEVO — preset jest-expo
├── .env.example                                   # NUEVO — EXPO_PUBLIC_API_URL
├── app/                                           # expo-router
│   ├── _layout.tsx                                # NUEVO — global.css, ThemeProvider de navegación, PortalHost
│   └── index.tsx                                  # NUEVO — pantalla de muestra
└── src/
    ├── theme/
    │   ├── tokens.generated.ts                    # GENERADO — colores HSL light/dark para la navegación
    │   ├── nav-theme.ts                           # NUEVO — tema de React Navigation desde los tokens
    │   └── use-theme-colors.ts                    # NUEVO — esquema del sistema → tokens
    ├── components/ui/                             # NUEVO — text.tsx, button.tsx, card.tsx (react-native-reusables)
    ├── lib/utils.ts                               # NUEVO — cn() (clsx + tailwind-merge), como en la web
    ├── screens/showcase-screen.tsx                # NUEVO — contenido de la pantalla de muestra
    └── screens/showcase-screen.test.tsx           # NUEVO — render y tema
docs/architecture.md                               # TOCAR — apps/mobile existe; CI
CLAUDE.md                                          # TOCAR — comandos de calidad del móvil
```

## Contratos

### Versiones (D1–D3)

- `expo` (último SDK estable), `expo-router`, `expo-dev-client`, `expo-status-bar`,
  `react-native`, `react-native-reanimated`, `react-native-safe-area-context`,
  `react-native-screens`: todas con `npx expo install` para que coincidan con el SDK.
- `nativewind@^4`, `tailwindcss@^3.4` (igual que la web), `tailwindcss-animate`,
  `class-variance-authority`, `clsx`, `tailwind-merge`, `@rn-primitives/*` (los que pidan los
  componentes de `react-native-reusables`).
- Catálogo: `react`, `react-dom`, `@types/react` pasan de `^19.0.0` a la versión exacta del SDK.
  `@tanstack/react-query` se queda en el catálogo; el móvil aún no lo usa.
- Dev: `jest`, `jest-expo`, `@testing-library/react-native`, `eslint-config-expo`, `typescript`.

### `app.config.ts` (D7–D9)

```ts
type AppVariant = 'development' | 'staging' | 'production';

const VARIANTS: Record<AppVariant, { name: string; id: string; scheme: string }> = {
  development: { name: 'SofiApp (Dev)', id: 'co.sofiapp.app.dev', scheme: 'sofiapp-dev' },
  staging: { name: 'SofiApp (Staging)', id: 'co.sofiapp.app.staging', scheme: 'sofiapp-staging' },
  production: { name: 'SofiApp', id: 'co.sofiapp.app', scheme: 'sofiapp' },
};

export function resolveVariant(value: string | undefined): AppVariant; // desconocido → error claro
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name, slug: 'sofiapp', scheme,
  ios: { bundleIdentifier: id },
  android: { package: id },
  newArchEnabled: true,
  plugins: ['expo-router'],
  extra: { appVariant },
});
```

- `APP_VARIANT` sin valor → `development`. Un valor desconocido lanza error al resolver la config.
- `EXPO_PUBLIC_API_URL` no se lee en `app.config.ts`: Expo la incrusta en el bundle desde el entorno.
  El código la lee en un único módulo (`src/config/env.ts` cuando MOB-05 la use) y falla claro si
  falta.

### `eas.json`

| Perfil | `APP_VARIANT` | `developmentClient` | `distribution` | `EXPO_PUBLIC_API_URL` |
|---|---|---|---|---|
| `development` | `development` | `true` | `internal` | URL de desarrollo (túnel o LAN) |
| `staging` | `staging` | `false` | `internal` | API de staging (a confirmar) |
| `production` | `production` | `false` | `store` | API de producción (la de `VITE_API_BASE_URL`) |

Solo se compila `development` en esta spec. Credenciales y `submit` son MOB-09.

### Tokens (D4, D5)

`scripts/sync-mobile-tokens.mjs`:

1. Lee `apps/frontend/src/index.css` y extrae las variables `--*` del bloque `:root` y del bloque
   `.dark` dentro de `@layer base` (formato `H S% L%`).
2. Escribe `apps/mobile/global.css` con `@tailwind base/components/utilities`, `:root { … }` y
   `.dark:root { … }` (convención de NativeWind 4 y `react-native-reusables`).
3. Escribe `apps/mobile/src/theme/tokens.generated.ts`:
   `export const TOKENS = { light: { background: 'hsl(…)', … }, dark: { … } } as const`.
4. Ambos archivos empiezan con un aviso «Generado por scripts/sync-mobile-tokens.mjs; no editar».
5. `--check`: no escribe; sale con código 1 si lo generado difiere de lo que hay en disco. Va en el
   `lint` del móvil.

Se copian todos los tokens semánticos; los de librerías web (`--xy-*` de React Flow) se excluyen.

`tailwind.config.js` del móvil: `darkMode: 'class'`, `presets: [require('nativewind/preset')]` y el
mismo bloque `colors`/`borderRadius` de la web (`hsl(var(--token))`). Si el mapeo crece, se extrae
a un preset compartido en otra spec.

El tema sigue al sistema: `_layout.tsx` usa `useColorScheme()` de NativeWind (que por defecto sigue
al sistema) y pasa `NAV_THEME[colorScheme]` al `ThemeProvider` de React Navigation.
`useThemeColors()` devuelve `TOKENS[colorScheme]` para lo que no acepta `className` (barra de estado,
íconos).

### Pantalla de muestra

`app/index.tsx` → `ShowcaseScreen`: un `Card` con título «SofiApp móvil», el texto de
`roleLabel('admin', 'asesor')` de `@sofiapp/core`, una línea con el tema actual («Tema: claro» /
«Tema: oscuro») y un `Button` de muestra. Para validar los imports de `@sofiapp/api-client` y
`@sofiapp/shared/auth` usa `isApiError` y `SUBSCRIPTION_REQUIRED_CODE` sin hacer peticiones. Sin `tenantId`.
Textos en español; código y nombres en inglés.

### Control anti-billing (D12)

`scripts/check-mobile-billing.mjs [dir…]` (por defecto `apps/mobile/src` y `apps/mobile/app`):

| Regla | Patrón (sin distinguir mayúsculas) |
|---|---|
| billing | `billing` |
| Wompi | `wompi` |
| Ruta de cobro | `/api/billing` (ya cubierta, se reporta aparte por claridad) |
| Raíz de shared | `from '@sofiapp/shared'` (solo subrutas) |
| Palabras de cobro | `precio`, `suscripci[oó]n`, `pagar`, `factura`, `checkout`, `renovar` |
| Montos | `$` seguido de dígitos, `COP`, `/mes`, `mensual`, `anual` junto a un número |

- **Lista blanca:** `SUBSCRIPTION_REQUIRED` y `SUBSCRIPTION_REQUIRED_CODE` (código de acceso de
  `@sofiapp/shared/auth`, ADR 0027 D7). Las reglas en español (`suscripción`, `pagar`…) no lo tocan y
  `billing` no aparece en él; el test lo fija para que una regla futura no lo rompa.
- Recorre `.ts`, `.tsx`, `.js`, `.json`; ignora `*.test.*` y `__fixtures__`. Los comentarios **sí** se
  revisan (la regla es «no aparece»).
- Reporta `archivo:línea  regla` y sale con código 1.
- `check-mobile-billing.test.mjs` crea archivos temporales: cada regla con un caso que falla y textos
  legítimos que pasan («Plan de trabajo» no es un monto; «Asesor» no es «pagar»).

### `packages/eslint-config` (D13)

`base.js` exporta un arreglo de flat config: `js.configs.recommended`,
`tseslint.configs.recommended`, `react-hooks` recomendado y `@typescript-eslint/no-explicit-any:
error`. La web lo extiende y conserva sus `globals.browser`, React Refresh y excepciones de
shadcn: el resultado del lint de la web no cambia. El móvil añade `eslint-config-expo/flat`.

### Turborepo y scripts del móvil

```json
"scripts": {
  "dev": "expo start --dev-client",
  "android": "expo run:android",
  "ios": "expo run:ios",
  "typecheck": "tsc --noEmit",
  "lint": "eslint . && node ../../scripts/sync-mobile-tokens.mjs --check && node ../../scripts/check-mobile-billing.mjs",
  "test": "jest && node --test ../../scripts/check-mobile-billing.test.mjs ../../scripts/sync-mobile-tokens.test.mjs",
  "tokens": "node ../../scripts/sync-mobile-tokens.mjs"
}
```

`turbo.json`: `dev:mobile` (`cache: false`, `persistent: true`). `typecheck` y `test` ya dependen de
`^build`, así que `shared`, `core` y `api-client` se compilan antes. Para `expo start`, los paquetes
también deben estar compilados (`dist`): `dev:mobile` corre `turbo run build --filter
@sofiapp/mobile^...` antes.

### CI (`.github/workflows/ci.yml`, D11)

- Disparadores: `pull_request` y `push` a `develop` y `main`.
- `ubuntu-latest`, Node 24, `pnpm/action-setup` con la versión de `packageManager`, caché de pnpm.
- Servicio `redis:7` (los tests del backend lo intentan usar; MongoDB es `mongodb-memory-server`).
- `pnpm install --frozen-lockfile` y `pnpm turbo run build typecheck lint test`.
- Sin secretos ni EAS en CI en esta spec.

## Notas

- **Riesgo pnpm + Metro primero (D6).** La tarea 1 es una prueba mínima: scaffold, importar los tres
  paquetes y abrir en Android. Si falla, se prueba en este orden: actualizar a la config por defecto
  de Expo del SDK, ajustar `exports` de los paquetes, y solo después `node-linker=hoisted` en
  `.npmrc` (pnpm 9 no lo lee de `pnpm-workspace.yaml`). Si se usa `hoisted`, se corren otra vez build y
  test de la web y del backend, y se documenta el motivo en este plan.
- **Paquetes compilados:** `core` y `api-client` exportan `dist` con imports `.js`; Metro los consume
  ya compilados. Ningún paquete expone código TypeScript sin compilar a Metro.
- **`Intl` en Hermes:** `@sofiapp/core` usa `Intl.NumberFormat`/`DateTimeFormat` con `es-CO`
  (nota de MOB-03). La pantalla de muestra muestra un número y una hora formateados para comprobarlo
  en el dispositivo; si Hermes no los soporta, se documenta y se decide en MOB-06.
- **React exacto:** fijar la versión en el catálogo puede bajar o subir el parche de React en la web
  (hoy 19.2.7). Se corre build, lint y test de la web después.
- **`KnowledgeBasePage.test.tsx`:** se cae por desbordamiento de pila en cualquier rama (fallo previo
  a MOB-03). Se diagnostica y arregla aquí porque el CI nuevo lo correría.
- **Skills de diseño:** la pantalla de muestra y los componentes base siguen `apps/mobile/CLAUDE.md`
  §2: invocar `emil-design-eng`, `impeccable:impeccable` y `frontend-design:frontend-design` antes de
  escribirlos.
- **Regla 2:** la app no envía `tenantId`; en esta spec ni siquiera llama al API.

## Verificación

- Móvil: `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`.
- Control: el test del script anti-billing pasa (y demuestra los fallos); `--check` de tokens falla
  si se toca un token de la web sin regenerar.
- Android: `pnpm --filter @sofiapp/mobile android` (o EAS `development`) abre la pantalla de
  muestra; cambiar el tema del sistema la cambia.
- iOS: `eas build --profile development --platform ios` termina sin errores.
- Web: `pnpm --filter @sofiapp/web build && lint && test`.
- Backend: `pnpm --filter @sofiapp/api typecheck` · `test` (incluye aislamiento).
- `pnpm why react -r`: una sola versión.
- CI: el workflow queda en verde en el PR.

## Notas de implementación (2026-12-07)

- **SDK 58** (React Native 0.88.2, React 19.3.0): era el último estable al implementar. El catálogo
  fija `react`/`react-dom` 19.3.0 y `@types/react` ~19.3.0; hay una sola copia de React en todo el
  monorepo.
- **pnpm + Metro:** la config por defecto de Expo bastó. No hay `.npmrc` ni `node-linker=hoisted`.
- **`exports` de los paquetes:** `shared`, `core` y `api-client` añaden la condición `default` (mismo
  archivo que `import`). Sin ella Jest no los resolvía, porque pide `require`/`default`.
- **React Hooks fuera de `base.js`:** `eslint-config-expo` trae su propia copia del plugin
  (`react-hooks` 7) y dos copias con el mismo nombre de plugin chocan. Cada app añade el suyo. Las 91
  reglas efectivas del lint de la web quedan idénticas.
- **Tema:** `src/theme/color-scheme.ts` (`useAppColorScheme`) envuelve el `useColorScheme` de
  NativeWind; los tests lo simulan. El tema de navegación se importa de `expo-router`
  (`ThemeProvider`, `DefaultTheme`, `DarkTheme`).
- **Jest:** `testTimeout` de 20 s, porque en frío (CI) el primer render transforma React Native,
  NativeWind y el router y supera los 5 s por defecto. RNTL 14 hace async `render` y `fireEvent`.
- **`KnowledgeBasePage.test.tsx`:** el desbordamiento de pila venía de **dos copias de Radix**. Había
  `react-dialog` 1.1.19 (con `focus-scope` 1.1.12) junto al dialog 1.1.23 que trae
  `react-alert-dialog`, y `react-menu`/`react-select` en la versión vieja. Cada copia lleva su propia
  pila de focos: al abrir la confirmación sobre el modal se roban el foco en bucle. Se actualizó
  `@radix-ui/*` de la web dentro de sus rangos y quedó una sola copia de cada primitiva. Al dejar de
  romperse aparecieron dos expectativas viejas (contador «/ 10.000»; el tope es 15.000 desde
  HU-REP-05-V2), que se corrigieron.
- **`eas.json`:** las URLs de staging y producción son marcadores `*.invalid` hasta que el equipo las
  confirme (pregunta abierta), para que una build con ellas falle de forma visible.
