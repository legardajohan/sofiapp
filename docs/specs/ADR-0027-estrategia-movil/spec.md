# ADR-0027 — Estrategia móvil y reglas de `apps/mobile` (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 0 de la ruta móvil (`docs/plans/07-app-movil.md`, antes en
> `docs/mobile/estrategia-movil.md`). Las reglas de tiendas viven en `docs/plans/02-movil.md` y no se
> repiten aquí. Manda el `CLAUDE.md` raíz.

**Estado:** implementado

> **Nota posterior (2026-12-07).** Esta spec se escribió como `ADR-0025`; pasó a `ADR-0027` porque
> develop ya usaba los ADR 0025 y 0026. El contrato `TENANT_SUSPENDED` que entregó se retiró sin
> emitirse: el ADR 0025 (pago primero) bloquea con `402 SUBSCRIPTION_REQUIRED`. Ver la enmienda del
> ADR 0027.

## Objetivo

Antes de abrir cualquier spec `MOB-*`, dejar registrada la decisión de arquitectura móvil (ADR 0027),
escritas las reglas de `apps/mobile` y coherente la documentación raíz. Hoy la documentación se
contradice:

- La audiencia: `CLAUDE.md` dice «para los asesores»; `docs/product.md` §7 y `docs/plans/02-movil.md`
  dicen «para los admin». La decisión D9 es **todos los roles de empresa** (administrador, coordinador
  y asesor); el superadmin no usa el móvil.
- Las versiones: `docs/architecture.md` fija «React Native 0.76+ + Expo SDK 52+», que ya está
  desactualizado.

También se publica en `packages/shared` el contrato del código de error `TENANT_SUSPENDED` (D14), para
que los clientes lo reconozcan aunque el backend todavía no lo emita (lo hará HU-SAAS-06).

## Alcance

Incluye:
- `docs/adr/0027-estrategia-movil.md` con las decisiones D1–D14 del plan 07 y las alternativas
  descartadas.
- `apps/mobile/CLAUDE.md` con las reglas de la app móvil.
- Mover el plan móvil a `docs/plans/07-app-movil.md` y enlazarlo en el índice de planes.
- Ajustes en `CLAUDE.md`, `docs/architecture.md`, `docs/product.md`, `docs/plans/02-movil.md`,
  `docs/adr/README.md` y `docs/plans/README.md`.
- La constante `TENANT_SUSPENDED` y su tipo en `packages/shared`.

Fuera de alcance (otros features):
- Crear la app Expo → `MOB-04`.
- Crear `packages/core` y `packages/api-client` → `MOB-03` (aquí solo se documentan).
- Cualquier cambio de backend: Bearer, refresh, socket, push → `MOB-01`, `MOB-02`.
- Emitir `TENANT_SUSPENDED` desde el backend → `HU-SAAS-06` (equipo de la pasarela).
- Sacar `billing.ts` de `packages/shared` o crear subpaths de export: se registra como consecuencia en
  el ADR y lo vigila el control anti-billing de `MOB-04`.

## Criterios de aceptación

1. Existe `docs/adr/0027-estrategia-movil.md` con la plantilla de `docs/adr/README.md` (Estado · Fecha
   · Contexto · Decisión · Alternativas · Consecuencias), en estado «Aceptada», y tiene su fila en
   `docs/adr/README.md`.
2. `docs/architecture.md` ya no fija «RN 0.76 / Expo 52»: la fila del stack móvil dice «último SDK
   estable de Expo al abrir MOB-04» y referencia ADR 0027. El árbol de carpetas muestra
   `packages/core` y `packages/api-client` con su rol.
3. `CLAUDE.md`, `docs/product.md` §7 y `docs/plans/02-movil.md` dicen lo mismo sobre la audiencia:
   todos los roles de empresa, sin el superadmin. La pregunta §7.2 de `02-movil.md` queda tachada como
   resuelta por ADR 0027 (D9).
4. El mapa de documentación de `CLAUDE.md` enlaza `apps/mobile/CLAUDE.md`. El plan vive en
   `docs/plans/07-app-movil.md`, aparece en el índice de `docs/plans/README.md`, y `docs/mobile/` ya no
   existe.
5. `apps/mobile/CLAUDE.md` exige:
   - usar `react-native-reusables` cuando exista un componente aplicable;
   - tokens semánticos con light y dark (NativeWind sobre los HSL de `apps/frontend/src/index.css`);
   - el mensaje único de acceso no disponible (D7);
   - cero billing (M1–M3), enlazando `02-movil.md` sin repetir sus reglas;
   - la guía de extracción a `api-client` por feature;
   - la regla 8 de idioma.
6. `packages/shared` exporta `TENANT_SUSPENDED` y su tipo desde `src/index.ts`. Ningún archivo del
   backend lo usa todavía.
7. `pnpm --filter @sofiapp/shared typecheck` y `pnpm --filter @sofiapp/api typecheck` en verde.
   **No aplica criterio de aislamiento multi-tenant:** el feature no toca modelos, queries ni rutas.

## Dependencias

- Ninguna. Insumos: `docs/mobile/estrategia-movil.md` (plan 07), `docs/plans/02-movil.md`, ADR 0002,
  0006, 0016 y 0018.
