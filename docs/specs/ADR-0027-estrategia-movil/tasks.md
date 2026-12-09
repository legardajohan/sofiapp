# ADR-0027 — Tasks

> Checklist ejecutable. Marca cada casilla al completarla. Rama sugerida: `feat/ADR-0027` desde
> `develop`. Es la primera de la cadena móvil: `MOB-01` y `MOB-03` se apilan sobre ella.

## Implementación

### 1. Plan móvil en su lugar (criterio 4)
- [x] Crear `docs/plans/07-app-movil.md` con el contenido de `docs/mobile/estrategia-movil.md` y la
      cabecera «07 — App móvil (React Native + Expo): hoja de ruta de SPECs».
- [x] Borrar `docs/mobile/` (no está en git).
- [x] Agregar la fila `07-app-movil.md` al índice de `docs/plans/README.md`.

### 2. ADR 0027 (criterio 1)
- [x] Redactar `docs/adr/0027-estrategia-movil.md`: cabecera, Contexto, Decisión (D1–D14),
      Alternativas (B, C, D), Consecuencias (ver `plan.md`).
- [x] Agregar la fila 0027 en `docs/adr/README.md` con estado «Aceptada».

### 3. Reglas de la app (criterio 5)
- [x] Crear `apps/mobile/CLAUDE.md` con las 9 secciones de `plan.md` (diseño con
      `react-native-reusables` y tokens light/dark, cero billing enlazando `02-movil.md`, mensaje D7,
      api-client y guía de extracción, push, idioma, calidad).
- [x] Confirmar que `apps/mobile/` no tiene `package.json` (no entra al workspace).

### 4. Arquitectura (criterio 2)
- [x] `docs/architecture.md`: fila de stack móvil sin versión fija y con referencia a ADR 0027.
- [x] `docs/architecture.md`: árbol con `packages/core` y `packages/api-client` y su rol.

### 5. Audiencia y mapa (criterios 3 y 4)
- [x] `CLAUDE.md` l. 19: «para todos los roles de empresa (ADR 0027)».
- [x] `CLAUDE.md`: fila `apps/mobile/CLAUDE.md` en el mapa de documentación.
- [x] `docs/product.md` Fase 4: todos los roles de empresa.
- [x] `docs/plans/02-movil.md`: cabecera con la audiencia nueva y §7.2 tachada como resuelta (D9).

### 6. Contrato `TENANT_SUSPENDED` (criterio 6)
- [x] Crear `packages/shared/src/access-errors.ts` (constante + `AccessErrorCode`, comentarios en
      inglés).
- [x] Exportar desde `packages/shared/src/index.ts`.

## Tests

- [x] No hay tests nuevos: el feature es documentación y una constante sin lógica.
- [x] **Aislamiento multi-tenant: no aplica** (no toca modelos, queries ni rutas). Se deja constancia
      en el PR.

## Verificación final

- [x] `pnpm --filter @sofiapp/shared typecheck` ✅
- [x] `pnpm --filter @sofiapp/api typecheck` ✅ (criterio 7)
- [x] `grep -n "para los asesores\|para los \`admin\`" CLAUDE.md docs/product.md docs/plans/02-movil.md` vacío.
- [x] `grep -n "0.76\|SDK 52" docs/architecture.md` vacío.
- [x] `grep -rn "TENANT_SUSPENDED" apps/backend/src` vacío.
- [x] Enlaces relativos nuevos (ADR, plan 07, `apps/mobile/CLAUDE.md`, `02-movil.md`) resuelven.
- [x] `git status` sin `*.png`/`*.jpg` ajenos.

## Definición de "hecho"

- [x] Los 7 criterios de `spec.md` se cumplen.
- [x] `spec.md` → `**Estado:** implementado`.
- [x] Commits en Conventional Commits, en inglés (p. ej. `docs: add ADR 0027 mobile strategy`,
      `feat(shared): add TENANT_SUSPENDED access error code`).
