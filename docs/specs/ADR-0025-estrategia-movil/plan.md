# ADR-0025 — Plan técnico

> El CÓMO de `spec.md`. Feature de documentación más una constante en `packages/shared`. No sigue el
> patrón de 6 archivos del backend porque no crea ningún feature de API.

## Archivos a crear / tocar

```
docs/
├── adr/
│   ├── 0025-estrategia-movil.md            # NUEVO — el ADR
│   └── README.md                           # TOCAR — fila 0025
├── plans/
│   ├── 05-app-movil.md                     # NUEVO — contenido de docs/mobile/estrategia-movil.md
│   ├── 02-movil.md                         # TOCAR — audiencia en cabecera, §7.2 resuelta
│   └── README.md                           # TOCAR — fila 05 en el índice
├── architecture.md                         # TOCAR — fila de stack móvil (~l. 89), árbol (~l. 122)
├── product.md                              # TOCAR — Fase 4 (§7, ~l. 121)
└── mobile/                                 # BORRAR — sin seguimiento en git; pasa a plans/05
apps/
└── mobile/
    └── CLAUDE.md                           # NUEVO — reglas de la app (única cosa en apps/mobile)
packages/shared/src/
├── access-errors.ts                        # NUEVO — TENANT_SUSPENDED
└── index.ts                                # TOCAR — export
CLAUDE.md                                   # TOCAR — stack móvil (l. 19) y mapa de documentación
```

`apps/mobile/` sin `package.json` no lo toma pnpm ni Turborepo como paquete del workspace, así que no
afecta builds ni CI.

## Contratos

### `packages/shared/src/access-errors.ts`

```ts
/**
 * Machine-readable access error codes shared by API, web and mobile.
 * TENANT_SUSPENDED is not emitted yet: HU-SAAS-06 will return it as
 * `403 { code: 'TENANT_SUSPENDED' }`. Clients must already map it to the
 * "access unavailable" screen (ADR 0025, D7 and D14).
 */
export const TENANT_SUSPENDED = 'TENANT_SUSPENDED' as const;

export type AccessErrorCode = typeof TENANT_SUSPENDED;
```

`index.ts`: `export { TENANT_SUSPENDED } from './access-errors.js';` y
`export type { AccessErrorCode } from './access-errors.js';`.

### ADR 0025 — estructura

Cabecera como ADR 0024: `**Estado:** aceptada · **Fecha:** <fecha de implementación> · **Contexto:**
plan docs/plans/05-app-movil.md · **Relacionado:** ADR 0002, 0006, 0016, 0018; docs/plans/02-movil.md`.

- **Contexto:** Fase 4. Bloqueos verificados en `develop`: auth solo por cookie
  (`authenticate-jwt.middleware.ts:15`), socket solo por cookie (`socket.gateway.ts:45`), sin
  `/auth/refresh` (token de 8 h), sin push, `@sofiapp/shared` pequeño (44 archivos de API/tipos y 83
  hooks en la web). Restricciones de tiendas en `02-movil.md`.
- **Decisión:** D1–D14 tal como están en el plan 05 (Expo; compartir lógica y no interfaz;
  transporte inyectable; login móvil separado; refresh rotativo; cero billing; mensaje único D7; push
  mínimo; audiencia D9; `minAppVersion`; `Idempotency-Key`; regla 8; diseño con NativeWind y
  `react-native-reusables`; HU-SAAS-06 fuera de la ruta).
- **Alternativas:** B) Expo universal reemplazando la web (reescribir ~50.000 líneas y perder
  shadcn/Radix y el editor de flujos); C) Capacitor (no es nativo, peor chat, audio y push; riesgo con
  Apple 4.2); D) React Native sin Expo (sin ventaja frente a dev builds).
- **Consecuencias:**
  - ADR 0002 se actualiza en MOB-01 (el Bearer prometido pasa a existir con login móvil separado).
  - Aparecen `packages/core` y `packages/api-client` (MOB-03).
  - `packages/shared` hoy exporta `billing.ts` desde su raíz: el móvil no debe importarlo; el control
    anti-billing de CI (MOB-04) lo vigila. Si el bundle lo arrastra, se evalúa un subpath de export.
  - `TENANT_SUSPENDED` es contrato desde ya; lo emite HU-SAAS-06.
  - El superadmin no tiene app.

### `apps/mobile/CLAUDE.md` — secciones

1. Qué es la app y a quién sirve (D9) · enlaces a ADR 0025, plan 05 y `02-movil.md`.
2. **Diseño (equivalente móvil de la regla 7):** `react-native-reusables` siempre que exista un
   componente aplicable; NativeWind con los tokens semánticos de `apps/frontend/src/index.css`; todo en
   light y dark; accesibilidad (tamaño de fuente dinámico, etiquetas de lector de pantalla); FlashList
   para listas largas, `expo-image` para imágenes.
3. **Cero billing:** remite a M1–M3 y §5 de `02-movil.md` sin copiarlos; resumen de una línea y el
   control de CI de MOB-04.
4. **Acceso no disponible (D7):** texto exacto *«Tu acceso no está disponible. Contacta al
   administrador de tu empresa.»*, solo botón «Cerrar sesión», disparado por `TENANT_SUSPENDED`,
   usuario desactivado o sesión revocada.
5. **Datos y API:** apiClient único vía `@sofiapp/api-client`; nunca `fetch`/`axios` sueltos; tokens:
   access en memoria, refresh en `expo-secure-store`; TanStack Query con `focusManager`/`onlineManager`.
6. **Guía de extracción a `api-client`:** mover un hook cuando el móvil lo necesite, migrar la web en
   el mismo PR, sin cambio de comportamiento web, sin DOM ni RN en el paquete, nada de billing.
7. **Push y privacidad:** payload solo con IDs (D8), nada de cobros por push.
8. **Idioma:** regla 8 del `CLAUDE.md` raíz.
9. **Calidad:** comandos (se completan en MOB-04).

### Cambios puntuales de texto

| Archivo | Antes | Después |
|---|---|---|
| `CLAUDE.md` l. 19 | «React Native + Expo, para los asesores.» | «React Native + Expo, para todos los roles de empresa (ADR 0025).» |
| `CLAUDE.md` mapa | — | fila `apps/mobile/CLAUDE.md` · «Reglas de la app móvil (diseño, cero billing, api-client)» |
| `docs/product.md` l. 121 | «para los `admin` que atienden la bandeja» | «para todos los roles de empresa (administrador, coordinador y asesor; ADR 0025)» |
| `docs/plans/02-movil.md` l. 3 | «para los `admin` que atienden la bandeja» | «para todos los roles de empresa (ADR 0025, D9)» |
| `docs/plans/02-movil.md` §7.2 | pregunta abierta | tachada: «Resuelta por ADR 0025 (D9): todos los roles; administración del tenant queda en la web (plan 05 §1)» |
| `docs/architecture.md` l. 89 | «React Native 0.76+ + Expo SDK 52+» | «React Native + Expo (último SDK estable al abrir MOB-04, ADR 0025)» |
| `docs/architecture.md` árbol | solo `shared` | + `core/` (lógica pura sin DOM) y `api-client/` (API + hooks, transporte inyectable) |
| `docs/adr/README.md` | — | fila 0025 «Estrategia móvil: Expo, lógica compartida y reglas de `apps/mobile`» · Aceptada |
| `docs/plans/README.md` | — | fila `05-app-movil.md` · «App móvil: ruta de SPECs» |

`docs/plans/05-app-movil.md`: mismo contenido que `docs/mobile/estrategia-movil.md`, con la cabecera
renombrada a «05 — App móvil (React Native + Expo): hoja de ruta de SPECs» y las autorreferencias
«este plan» intactas. Sigue en `**Estado:** borrador` salvo que el usuario lo apruebe.

## Notas

- Documentación en español; constante, tipo y comentarios de código en inglés (regla 8).
- No se repiten reglas de tiendas: siempre enlace a `02-movil.md`.
- Las líneas citadas son aproximadas (de `develop` en `1f2ec0e`); ubicar por contenido.

## Verificación

- `pnpm --filter @sofiapp/shared typecheck`
- `pnpm --filter @sofiapp/api typecheck`
- `grep -n "para los asesores\|para los \`admin\`" CLAUDE.md docs/product.md docs/plans/02-movil.md` → vacío.
- `grep -n "0.76\|SDK 52" docs/architecture.md` → vacío.
- `grep -rn "TENANT_SUSPENDED" apps/backend/src` → vacío.
- `ls docs/mobile` → no existe. Los enlaces relativos nuevos apuntan a archivos existentes.
