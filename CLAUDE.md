# CLAUDE.md — SofiApp

> Archivo de contexto raíz para Claude Code. Léelo **completo** al iniciar cualquier sesión
> en este repositorio. Es el índice maestro y la fuente de las reglas no negociables.

## Qué es SofiApp

**CRM SaaS multi-tenant** para cualquier entidad comercial (no solo Pre-ICFES): captación de prospectos, comunicación omnicanal con IA y cierre de ventas. Un solo despliegue para muchas empresas; cada tenant conecta su propia WhatsApp Business API (modelo BSP, tipo Mercately).

Aunque hoy opere con un cliente, **todo es multi-tenant desde el día 1** para no reescribir después.

## Stack (resumen — detalle en `docs/architecture.md`)

- **Backend:** Node.js 24 LTS · Express 5 · TypeScript 5.6 (`strict`) · Mongoose 8 · Zod 4 · JWT 9.
- **Cola/Async:** BullMQ + ioredis (Redis como **broker de colas**; la caché semántica NO va en el MVP).
- **Frontend:** React 19 · Vite · Zustand · TanStack Query · Tailwind (SPA), alojado en **Vercel**.
- **IA:** Gemini 1.5 Flash detrás de la interfaz `ILlmProvider` (proveedor intercambiable).
- **Infra:** Droplet DigitalOcean (backend + worker + Redis) · MongoDB Atlas · DO Spaces (media de chat).
- **Móvil (Fase 4):** React Native + Expo, para todos los roles de empresa (ADR 0027).

## Reglas NO negociables (severidad máxima)

1. **Aislamiento multi-tenant.** Toda consulta a Mongo pasa por el *tenant-safe repository*
   (`findScoped`, `createScoped`, …). NUNCA `Model.find/create/findById` directos.
   Ver `docs/multi-tenancy.md`. Una fuga de datos entre tenants es el peor fallo posible.
2. **`tenantId` siempre nace del token** (`req.user!.tenantId`), nunca del body/params/query.
   Excepciones documentadas y únicas: `login`, el **webhook de Meta** (resuelve tenant por
   `phone_number_id`, ver `docs/integrations/meta-whatsapp.md`) y el **webhook de Wompi** (resuelve
   tenant por la `reference` del pago, ADR 0022, ver `docs/integrations/wompi.md`).
3. **Controllers delgados:** sin `try/catch`, sin lógica de negocio, sin acceso a Mongoose.
   La lógica vive en el `service`; los errores esperables se lanzan con `AppError(msg, code)`.
4. **Validación en el borde con Zod** (`{ body, params, query }`) antes del controller.
5. **TypeScript `strict`, prohibido `any`.** Tipos de retorno explícitos en funciones exportadas.
6. Webhooks de Meta responden **HTTP 200 inmediato** y delegan el trabajo pesado a BullMQ.
7. **Trabajo de frontend con skills de diseño.** Cada vez que se creen o modifiquen componentes, o se
   toque cualquier cosa de `apps/frontend`, hay que **invocar antes de escribir el componente** las
   skills `emil-design-eng` (Emil Kowalski), `impeccable:impeccable` y el plugin oficial
   `frontend-design:frontend-design` de Claude, y aplicar sus criterios. No es opcional ni "solo
   para pantallas nuevas": aplica también a retoques de componentes existentes. Además, **usar
   componentes de [shadcn/ui](https://ui.shadcn.com/) siempre que exista uno aplicable** (vendorizado
   en `src/components/ui/`, o instalado con la CLI si falta) en vez de reinventar el control a mano
   — mantiene consistencia visual. Todo componente nuevo o tocado debe quedar prolijo en **light y
   dark** con los tokens semánticos del proyecto.
8. **Idioma: el chat en español, todo lo demás en inglés.** (Norma desde 2026-11-28.)
   - **Chat con el usuario** (Claude Code): siempre en **español**, de "tú".
   - **Código en INGLÉS**, sin mezclar idiomas dentro de un mismo archivo nuevo: nombres de
     variables, funciones, tipos, interfaces, clases, archivos y carpetas; **colecciones y campos de
     base de datos**; rutas y claves JSON de la API; variables de entorno; valores de enums nuevos;
     **comentarios**; nombres de tests (`describe`/`it`); mensajes de commit.
   - **En ESPAÑOL**, porque es lo que lee la persona usuaria final: textos de UI (etiquetas, toasts,
     placeholders), el `message` de los `AppError` y respuestas de la API que se muestran tal cual, y la
     documentación (`docs/**`, specs, ADR). Los nombres propios y siglas (Wompi, DIAN, NIT, RUT,
     Habeas Data) se dejan como son.
   - **Legado:** el código anterior a esta norma (campos como `estadoComercial`, `periodo`, `estado`,
     `aceptaciones`) está en español y se migra **feature por feature con su propia spec**, porque
     renombrar datos exige migración de Mongo y cambios de contrato. No se renombra de paso al tocar
     otra cosa. Código nuevo que debe leer un campo legado lo usa solo en el borde y le pone nombre en
     inglés a todo lo que define él mismo.

## Arquitectura en una frase

Monolito modular funcional con **Screaming Architecture** (organización por feature/dominio),
**dos procesos** (web HTTP + worker BullMQ) sobre el mismo código de dominio, aislamiento
multi-tenant concentrado en un único repositorio base.

## Mapa de documentación (orden de lectura sugerido)

| Archivo | Para qué |
|---|---|
| `docs/product.md` | **Especificaciones generales** del proyecto: visión, alcance, roles, módulos, fases. |
| `docs/architecture.md` | Arquitectura, stack con versiones, procesos web/worker, despliegue. |
| `docs/multi-tenancy.md` | Reglas de aislamiento, repositorio scoped, tests del invariante. |
| `docs/domain.md` | Glosario, entidades, estados y transiciones del dominio. |
| `docs/data-model.md` | Esquemas Mongo (fuente de verdad de datos). |
| `docs/api-contract.md` | Convenciones REST, errores, paginación, auth. |
| `docs/integrations/meta-whatsapp.md` | Webhook, Embedded Signup, plantillas HSM, rate limits. |
| `docs/integrations/llm-provider.md` | Interfaz `ILlmProvider`, Gemini, slot filling, scoring. |
| `docs/integrations/push.md` | Push móvil: `IPushProvider`, Expo, cola `push`, datos que salen (Ley 1581). |
| `apps/backend/CLAUDE.md` | Reglas y patrón de feature del backend (6 archivos + montaje en `app.ts`). |
| `apps/frontend/CLAUDE.md` | Reglas del frontend (apiClient único, Zustand, guards de rol). |
| `apps/mobile/CLAUDE.md` | Reglas de la app móvil (diseño, cero billing, acceso, `api-client`). |
| `docs/adr/` | Decisiones de arquitectura registradas (ADR). |
| `docs/specs/<ID>/` | Spec-Driven: `spec.md` → `plan.md` → `tasks.md` por feature. |
| `docs/plans/` | Planes generales de iniciativas (ruta de specs por dependencia) e informes del orquestador. |

## Flujo de trabajo Spec-Driven Development (SDD)

Para cada feature del backlog (IDs `INF-*`, `AUTH-*`, `SAAS-*`, `M0X-*`). Cada fase la **invoca el
usuario** con su skill; ninguna se dispara automáticamente:

1. **Planeación** — elige según la complejidad del feature:
   - `/sdd-spec <ID>-<slug> — <desc>` (**compleja**): genera la tríada `spec.md` (QUÉ) +
     `plan.md` (CÓMO) + `tasks.md` (checklist). Úsala cuando haya diseño que revisar.
   - `/sdd-spec-quick <ID>-<slug> — <desc>` (**sencilla**): un solo `spec.md` con las tasks
     embebidas, para features mecánicos/CRUD sin diseño.
   - Ambas **solo planean** (no escriben código) y se detienen a esperar tu aprobación.
2. **Implementación** — `/sdd-implement <ID>-<slug>`: crea la rama `feat/<ID>` y ejecuta las tasks.
3. **Release** — `/sdd-release <ID>-<slug>`: revisión vs criterios, semver, CHANGELOG, tag y merge.

Disciplina: **un feature a la vez**, en orden de dependencias, validando `tsc --noEmit` y los tests
de aislamiento antes de cerrar cada uno. Ejemplo de tríada completa en
`docs/specs/INF-02-tenant-middleware/`.

Cada `spec.md` lleva una línea `**Estado:** creado|implementado|liberado`, que cada skill
actualiza al cerrar su fase (`/sdd-spec(-quick)` → `creado`, `/sdd-implement` → `implementado`,
`/sdd-release` → `liberado`). Sirve para ver de un vistazo en qué punto va cada feature sin abrir
`tasks.md` ni revisar git.

### Iniciativas de varias specs (plan general)

Cuando un objetivo necesita varias specs encadenadas, primero se consolida un **plan general** en
`docs/plans/NN-<slug>.md`: objetivo, lo que queda fuera, decisiones, ruta de specs por dependencia,
alcance por spec y preguntas abiertas (formato en `docs/plans/README.md`). Cada spec de la ruta se
sigue abriendo con `/sdd-spec` o `/sdd-spec-quick` y se implementa en su rama `feat/<ID>`, que parte
de la rama de la spec anterior (**ramas apiladas**). Se fusionan a `develop` en orden y con merge
commit, sin squash.

Johan puede ejecutar la cadena con su orquestador personal de Claude Code (nivel de usuario, fuera
del repo), que deja sus informes en `docs/plans/reports/`. Las skills `sdd-*` no cambian: siguen
siendo manuales para todo el equipo.

## Comandos de calidad

- Backend: `pnpm --filter @sofiapp/api typecheck` (`tsc --noEmit`) · `pnpm --filter @sofiapp/api test`
- Frontend: `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint`
- Móvil: `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` (el `lint` incluye el control
  anti-billing y la verificación de tokens; ver `apps/mobile/CLAUDE.md` §9)
- Todo el monorepo (lo mismo que corre el CI): `pnpm turbo run build typecheck lint test`

## Capturas de pantalla (Playwright / verificación visual)

Cuando necesites tomar screenshots para verificar un cambio visual (login, dashboard, temas, etc.):

1. **Nunca** las guardes sueltas en la raíz del repo ni en `apps/*`. Van dentro de `.playwright-mcp/`
   (ya está en `.gitignore`) o, si estás fuera del MCP de Playwright, en el directorio de scratchpad
   de la sesión.
2. Son material de verificación desechable, no artefactos del feature. Al terminar de revisarlas
   (confirmando visualmente el resultado), **bórralas** — no las dejes para que el usuario las
   limpie ni las incluyas en el commit del feature.
3. Antes de cualquier `git add`/commit de un feature, revisa `git status` en busca de `*.png`/`*.jpg`
   sin relación con el cambio; si aparecen, es señal de que una captura de verificación se coló y
   hay que quitarla antes de confirmar.
