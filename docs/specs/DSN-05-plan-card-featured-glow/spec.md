# DSN-05 — `PlanCard` compartida con periodo por card y borde destacado; página de planes del superadmin (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución en
> `tasks.md`. Fila 2 del plan `docs/plans/04-catalogo-planes-y-checkout-simple.md` (alcance §4
> «DSN-05», decisiones D4 y D5). Consume el contrato de **HU-SAAS-04** (`tier`, `featured`,
> `savingsPct`) y el ADR 0024. Solo frontend.

**Estado:** implementado

## Objetivo

Que un plan se vea **igual en todas partes** con un único componente, `PlanCard`: el nombre con el
precio del periodo elegido al lado, un selector de periodo **propio de cada card** que actualiza el
precio, el equivalente mensual y el texto de ahorro, y las capacidades con íconos. El plan
**destacado** (`featured`, nunca el nombre ni el periodo) lleva el borde de degradado cónico animado de
la referencia `glowing-gradient-border` y la etiqueta «Recomendado».

En esta spec la card se estrena en la página de planes del superadmin, que además gana los campos
`tier` y `featured` en su formulario. La API del componente queda lista para que **HU-SAAS-05**
(elegir plan al crear o activar una empresa) y **HU-BILL-08** (modal de compra y tarjeta del plan
contratado) la reutilicen sin tocarla.

## Alcance

Incluye (solo `apps/frontend`):
- **`PlanCard`** (`src/components/billing/`), con:
  - nombre y precio total del periodo elegido en la misma línea; periodo e «IVA incluido»;
    «equivale a X al mes» (periodos distintos de mensual); «Ahorras N % frente al mensual» cuando
    `savingsPct` no es `null`;
  - `Select` de periodo (shadcn) con **solo** los periodos que tienen precio; si hay uno solo, se
    muestra como texto, sin `Select`; si no hay ninguno, «Sin precios de cobro»;
  - capacidades con íconos de `lucide-react`: usuarios, administradores, mensajes al mes, leads,
    campañas al mes y perfiles. Cada una se muestra solo si el dato existe (el catálogo del admin no
    trae administradores ni perfiles);
  - modos **`display`** (solo lectura, `article`) y **`selectable`** (un radio accesible de shadcn
    `RadioGroup`, con teclado, foco visible y estado `selected`), y **`disabled` con motivo** visible
    y anunciado (lo usará HU-BILL-08 para «Contáctanos para bajar de plan»);
  - periodo **no controlado** (estado propio, con `defaultPeriod`) o **controlado**
    (`period` + `onPeriodChange`), para que el selector de HU-SAAS-05 sepa qué periodo enviar;
  - ranuras `badges` y `footer` para que cada pantalla añada lo suyo (estado del plan, acciones del
    superadmin) sin bifurcar la card.
- **`FeaturedGlow`** (`src/components/billing/`) + CSS global en `src/index.css` con el efecto de D5
  copiado de la referencia (valores, colores y tiempos idénticos), la etiqueta «Recomendado» y
  `prefers-reduced-motion` con el degradado quieto.
- **Tipos y adaptadores:** el espejo de tipos del frontend recibe los campos de HU-SAAS-04
  (`admin-plans`: `IPlan.tier/featured/savingsPct` y los payloads; `billing`: `ICatalogPlan.tier/
  featured`, `ICatalogPrice.savingsPct`). Un adaptador por origen convierte cada forma en el modelo de
  la card: `IPlan` del superadmin y `ICatalogPlan` del admin (este último queda listo y probado para
  HU-SAAS-05 y HU-BILL-08, sin pantallas).
- **Página de planes del superadmin:**
  - `PlanCards.tsx` pasa a `PlanCard` en modo `display`, con el estado (activo/inactivo, «No
    pagable»), el nivel y la referencia USD en las ranuras, y las acciones Editar/Eliminar en el pie;
  - `PlanForm.tsx` gana **Nivel** (`tier`, entero ≥ 1, obligatorio) y **Plan destacado**
    (`featured`, `Switch` de shadcn) con el aviso de que solo puede haber uno;
  - el error de guardado muestra el mensaje del backend cuando existe (p. ej. el 409 de destacado
    simultáneo de HU-SAAS-04).
- **Se retira el brillo por periodo:** desaparecen `glowClass`, las clases `.plan-card-glow` y
  `.plan-card--anual`, sus keyframes y los tokens `--plan-anual-*`.
- **Un solo cálculo de ahorro:** `PlanCards` y `PlanTable` leen `savingsPct` del backend; se retira
  `ahorroVsMensual` de `admin-plans/pricing.ts` (D3).

Fuera de alcance:
- `PlanPeriodPicker`, el `TenantForm` y el `AssignPlanForm` con cards, y «Cambiar plan» →
  **HU-SAAS-05**. `PlanOptionCard` y `PeriodToggle` siguen vivos hasta entonces y hasta HU-BILL-08.
- `/settings/billing`, el modal de compra, la tarjeta del plan contratado y la regla de mejora por
  `tier` → **HU-BILL-08**.
- Cualquier cambio de backend: el contrato lo entrega HU-SAAS-04. Agregar administradores o perfiles
  al catálogo del admin (`GET /api/billing/plans`) no es de esta spec.
- Página pública de precios, renovación automática, bajar de plan (fuera del plan 04).
- Migrar a inglés los campos legados (`nombre`, `precios`, `limites`…): regla 8, se leen en el borde
  (los adaptadores).

## Criterios de aceptación

1. **Precio y ahorro por periodo.** Al elegir otro periodo en el `Select` de una card, cambian en esa
   card el precio total, el equivalente mensual y el texto «Ahorras N % frente al mensual» (`N` es el
   `savingsPct` del API, sin recalcular). Con `savingsPct: null` no aparece texto de ahorro; en
   mensual no aparece «equivale a».
2. **Solo periodos con precio.** El `Select` lista solo los periodos con precio, en orden mensual →
   anual. Con un solo periodo no hay `Select` (texto fijo). Sin precios, la card dice «Sin precios de
   cobro» y no muestra precio.
3. **Periodo inicial.** Sin `period` ni `defaultPeriod`, la card arranca en el primer periodo con
   precio (orden de presentación). Un `defaultPeriod` sin precio se ignora.
4. **Independencia entre cards.** Cambiar el periodo de una card no cambia el periodo de otra ni la
   selección (no llama a `onSelect`).
5. **Capacidades con íconos.** Se listan usuarios, administradores, mensajes al mes, leads, campañas
   al mes y perfiles (conteo de `perfilesPermitidos`), cada una con su ícono decorativo
   (`aria-hidden`); las que no tienen dato no se pintan.
6. **Modo `selectable` accesible.** La card expone un `radio` dentro de un `radiogroup` con nombre
   accesible igual al nombre del plan y `aria-checked` según `selected`. Se elige con clic en la card,
   con clic en el radio y con teclado (flechas y Espacio del `RadioGroup`), con foco visible. Los
   clics dentro del `Select` (incluido su contenido en portal) no eligen la card.
7. **Deshabilitada con motivo.** Con `disabled`, el radio queda deshabilitado, ni el clic ni el teclado
   llaman a `onSelect`, y el motivo (`disabledReason`) se ve en la card y está enlazado con
   `aria-describedby`. El `Select` de periodo sigue usable para comparar precios.
8. **Modo `display`.** No hay `radio`; la card es un `article` con `aria-labelledby` al nombre.
9. **Brillo por `featured`.** Una card con `featured: true` se envuelve en `FeaturedGlow` (borde
   cónico animado + etiqueta «Recomendado»); con `featured: false` no hay brillo, tenga o no precio
   anual o semestral.
10. **Efecto fiel a la referencia.** El CSS usa `conic-gradient(from <ángulo>, #ff4545, #00ff99,
    #006aff, #ff0095, #ff4545)`, una propiedad registrada con `@property` (`<angle>`, `0deg`,
    `inherits: false`), giro lineal infinito de 3 s, `inset: -4px` en las dos capas y la capa
    `::before` con `filter: blur(1.5rem)` y `opacity: .8`. La cara de la card usa `bg-card`, legible en
    light y dark. Con `prefers-reduced-motion: reduce` no hay animación y el degradado queda quieto.
11. **Brillo anterior retirado.** No quedan `glowClass`, `.plan-card-glow`, `.plan-card--anual`,
    `plan-border-pan`, `plan-glow-pulse`, `plan-anual-aura` ni `--plan-anual-*` en `src/**`.
12. **Página de planes del superadmin.** La vista de tarjetas usa `PlanCard` en modo `display` con
    estado, «No pagable», nivel (o «Sin nivel»), referencia USD y las acciones Editar/Eliminar (con su
    confirmación). La vista de tabla muestra el ahorro desde `savingsPct`.
13. **Formulario.** `PlanForm` tiene «Nivel» (número entero ≥ 1, obligatorio; vacío en un plan legado
    sin `tier`) y «Plan destacado» (`Switch`), y los envía como `tier` (número) y `featured`
    (booleano) al crear y al editar. Tras guardar, la lista se recarga y el destacado anterior pierde
    el brillo. Si el backend responde con un mensaje (409 de destacado simultáneo), se muestra ese
    mensaje.
14. **Un solo cálculo.** `ahorroVsMensual` ya no existe; ningún archivo del frontend calcula el ahorro.
    El equivalente mensual del superadmin (que su API no trae) se deriva con la misma regla del
    backend (total ÷ meses, `ROUND_HALF_UP` a 2 decimales, en centavos `BigInt`).
15. **Regla 7 y tema.** Antes de escribir los componentes se invocan `emil-design-eng`,
    `impeccable:impeccable` y `frontend-design:frontend-design`; se usan `Card`, `Select`, `Badge`,
    `RadioGroup` y `Switch` de shadcn; cero colores arbitrarios en utilidades Tailwind (`bg-[#…]`):
    los colores del degradado viven solo en el CSS global del efecto. Todo queda bien en light y dark.
16. **Aislamiento y calidad.** No hay cambios de backend ni endpoints nuevos: el formulario escribe
    solo por `/admin/plans` (superadmin, ya autorizado en el backend) y ninguna pantalla de tenant
    puede editar planes. `pnpm --filter @sofiapp/web build` (incluye `tsc`), `lint` y `test` en verde.

## Dependencias

- **HU-SAAS-04** (contrato `tier`, `featured`, `savingsPct` en `GET /api/admin/plans` y
  `GET /api/billing/plans`). Esta rama parte de `feat/HU-SAAS-04`.
- **ADR 0024** (decisiones 1–3: niveles, destacado único, ahorro calculado en el backend) y **ADR 0005**
  (dinero como string decimal; nada de floats en cálculos).
- **DSN-03** (UI kit shadcn vendorizado, CLI 3.8.5, App Shell) e **INF-03** (tokens semánticos).
- Referencia visual: `E:\dev\design\glowing-gradient-border\style.css`.
- Habilita: **HU-SAAS-05** (`PlanPeriodPicker` sobre `PlanCard` `selectable`) y **HU-BILL-08**
  (modal de compra con `disabled` + motivo, y tarjeta del plan contratado en `display`).
