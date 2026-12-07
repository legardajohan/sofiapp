# DSN-06 — `PlanCard` sobria: select de periodo compacto y selección opaca con barrido de luz (spec ligero)

> SDD camino ligero: el QUÉ y las tasks en un solo archivo. Sin plan.md ni tasks.md.
> Fila 2 del plan `docs/plans/05-alta-sin-plan-y-bloqueo-por-pago.md` (D9 y §4 «DSN-06»). Retoca la
> `PlanCard` y el `.featured-glow` de [DSN-05](../DSN-05-plan-card-featured-glow/spec.md). Solo
> frontend. La rama `feat/DSN-06` parte de `feat/HU-SAAS-06`.

**Estado:** implementado

> **Idioma (regla 8 del `CLAUDE.md`).** Clases CSS, props, keyframes, comentarios y tests, en inglés
> (`featured-glow-sweep`, `size="sm"`). Los textos de UI no cambian y siguen en español.

## Objetivo

Que la `PlanCard` se vea sobria en todas sus pantallas. El `Select` de periodo pasa a ser compacto y
ya no se sale de la card en los diálogos angostos del superadmin. Al elegir una card, la cara sigue
opaca. El elegido se marca con un borde `primary`, y si además es el plan destacado, lleva un barrido
de luz sutil. Así deja de verse el «centro de colores girando» del degradado cónico.

## Problemas que corrige (palabras de Johan)

1. «El select del tiempo de cada plan debe ser más pequeño; en actualizar datos de la empresa en el
   superadmin rompe el borde. Debe ser más sutil.»
2. «Cuando se selecciona el plan Pro, el fondo negro desaparece y se ve un centro girando de colores;
   no se desea eso, solo mantén el efecto del borde. Dejemos de efecto un barrido sutil de luz si es
   seleccionado el plan Pro.»

## Diagnóstico

- **Borde roto (problema 1).** Pasa en el diálogo «Editar empresa» de `AdminTenantsPage`
  (`DialogContent sm:max-w-3xl`). Ahí `TenantUsagePanel` monta `AssignPlanForm` («Activar o
  renovar»), que usa `PlanPeriodPicker` con la rejilla `sm:grid-cols-2 lg:grid-cols-3`. Los
  breakpoints miden el viewport y no el diálogo. En pantalla grande se pintan tres columnas de unos
  218 px dentro de 768 px. Con el `p-6` de la card quedan unos 170 px de contenido, pero el
  `SelectTrigger` mide `sm:w-48`, es decir, 192 px. El trigger se sale de la cara y rompe el borde, y
  en el destacado también el anillo del brillo.
  - «Cambiar plan» (`ChangePlanDialog`, `sm:grid-cols-2` en `sm:max-w-3xl`) y el modal de compra
    (`PurchaseDialog`, `sm:max-w-4xl` con `PlanPeriodPicker`) caben hoy, pero al límite. Entran en
    la verificación.
- **Centro de colores (problema 2).** `PlanCard` aplica `selected && 'border-primary bg-primary/5'`.
  `bg-primary/5` es translúcido y reemplaza al `bg-card` opaco. El `conic-gradient` de
  `.featured-glow::before/::after` (`z-index: -1`, ocupa toda el área del contenedor) se ve a través
  de la cara. `NoPlanCard` (`PlanPeriodPicker`) usa el mismo patrón translúcido.

## Decisiones de esta spec (dentro del marco de D9)

1. **`size` como variante propia del `SelectTrigger` vendorizado.** Se añade la prop
   `size?: 'default' | 'sm'` a `src/components/ui/select.tsx`. Es la misma API de shadcn actual y el
   `CLAUDE.md` del frontend lo permite: los primitivos se tocan solo para añadir variantes. `sm` =
   `h-8 gap-1.5 px-2.5 text-xs` y el ícono en `size-3.5`. Expone `data-size`. `default` deja la
   clase de hoy, así que ningún otro `Select` de la app cambia.
2. **Trigger al ancho del contenido.** En `PlanCard`, `w-auto max-w-full` en lugar de
   `w-full sm:w-48`. Nunca supera el ancho de la cara.
3. **El elegido se marca hacia dentro.** El borde es `border-primary` y el anillo es
   `ring-1 ring-inset ring-primary`, con la cara en `bg-card`. Un anillo hacia dentro no pisa el
   anillo del brillo (`inset: -2px`) ni ocupa espacio en la rejilla. No se usa `ring-offset`, porque
   pintaría el fondo encima del brillo.
4. **El barrido vive en la cara, no en el contenedor.** `.featured-glow::before/::after` ya están
   ocupados por el borde. La clase `.featured-glow-sweep` va en la `Card` (`position: relative`,
   `overflow: hidden`, `isolation: isolate`) y usa su `::after`, con `inset: 0`,
   `pointer-events: none` y `border-radius: inherit`. Solo se aplica cuando `selected &&
   plan.featured`.
5. **Color del barrido.** Es una banda de `linear-gradient` (≈ 105°, transparente → banda → transparente)
   con tokens semánticos y baja opacidad: el centro va en `hsl(var(--primary) / 0.10)` y el resto,
   transparente. Se usa `--primary` y no `--foreground`, porque `--foreground` en light es oscuro y
   la banda se leería como sombra. En dark es la misma regla. No hay hex en este bloque.
6. **Ritmo del barrido.** Es una sola animación,
   `featured-glow-sweep 6s cubic-bezier(0.22, 1, 0.36, 1) infinite`, sobre `transform: translateX()`
   (de `-100%` a `100%`). El cruce ocurre en el primer ~25 % del ciclo y el resto del ciclo queda
   quieto fuera de la cara. Como la clase se añade al seleccionar, la animación arranca ahí: el
   barrido cruza una vez al elegir y luego se repite despacio. Solo se anima `transform`.
7. **`prefers-reduced-motion`.** Con `reduce`, el `::after` del barrido no se pinta
   (`display: none`). Una banda quieta se leería como mancha, y el elegido ya se distingue por el
   borde y el anillo. El brillo del borde sigue con su regla de DSN-05 (degradado quieto).
8. **El hover no pisa la selección.** `hover:border-muted-foreground/40` solo aplica si la card no
   está elegida. Hoy el `:hover` le gana a `border-primary`. Se deja de transicionar
   `background-color`, porque el fondo ya no cambia.
9. **`NoPlanCard` sigue el mismo patrón opaco** (D9: «las cards normales seleccionadas usan el mismo
   patrón opaco»), aunque tras HU-SAAS-06 ninguna pantalla pasa `noneOption`.
10. **Sin desbordes por contenido.** El contenedor de `FeaturedGlow` y la `Card` llevan `min-w-0`, y
    el nombre del plan lleva `break-words`, para que un ítem de la rejilla nunca empuje su columna.
    No se cambian las columnas de `PlanPeriodPicker`: con el trigger compacto, la card cabe en los
    218 px.

## Endpoints

Ninguno. Solo frontend.

## Criterios de aceptación

1. **Trigger compacto.** El `SelectTrigger` del periodo de la `PlanCard` lleva `data-size="sm"` (alto
   `h-8`, texto `text-xs`) y su ancho depende del contenido (`w-auto max-w-full`, sin `w-full` ni
   `sm:w-48`). Se sigue usando el `Select` de shadcn. El resto de `Select` de la app no cambia: sin
   `size`, el trigger conserva su clase actual.
2. **Ninguna card se desborda.** En el diálogo «Editar empresa» del superadmin («Activar o renovar»,
   con tres columnas en pantalla ancha), en «Cambiar plan» y en el modal de compra, el trigger, el
   precio y las capacidades quedan dentro de la cara. El borde de la card y el anillo del destacado
   se ven completos en light y dark. Lo verifica Johan a mano.
3. **Selección opaca.** Una card `selectable` con `selected` lleva `bg-card`,
   `border-primary` y `ring-1 ring-inset ring-primary`. Ninguna clase `bg-primary/…` en
   `PlanCard.tsx` ni en `PlanPeriodPicker.tsx`. El destacado elegido no deja ver el degradado
   cónico a través de la cara.
4. **Barrido solo en el destacado elegido.** La `Card` lleva la clase `featured-glow-sweep` si y solo
   si `selected && plan.featured`. No la lleva el destacado sin elegir, ni el normal elegido, ni el
   modo `display`.
5. **Barrido fiel a D9.** En `index.css`, `.featured-glow-sweep::after` es una banda
   `linear-gradient` con tokens semánticos (`hsl(var(--primary) / …)`, opacidad ≤ 0,12, sin hex) que
   se mueve solo con `transform` en la animación `featured-glow-sweep` (ciclo de 6 s, cruce en el
   primer ~25 %), con `pointer-events: none` y recortada a la cara (`overflow: hidden` y
   `border-radius: inherit`). El texto de la card se sigue leyendo durante el cruce.
6. **Movimiento reducido.** Con `prefers-reduced-motion: reduce`, el `::after` del barrido no se
   pinta y no hay animación. Lo demás de la card no cambia.
7. **El brillo del borde no cambia.** El bloque `.featured-glow` de DSN-05 (stops, `@property`, giro
   de 3 s, `inset` -2 px y -4 px, blur y opacidad) queda igual, y lo mismo la etiqueta «Recomendado».
   Los criterios 9 y 10 de DSN-05 se siguen cumpliendo.
8. **Hover y transición.** Con la card elegida, pasar el cursor no le cambia el borde. La transición
   cubre `border-color` y `box-shadow`, y respeta `motion-reduce`.
9. **`NoPlanCard`.** Elegida, usa el mismo patrón: `bg-card`, `border-primary` y
   `ring-1 ring-inset ring-primary`.
10. **Accesibilidad intacta.** El rol (`radio` dentro de `radiogroup` en `selectable`, `article` en
    `display`), el nombre accesible (el nombre del plan), `aria-checked`, `aria-describedby`, el
    teclado, el foco visible y el `aria-label` «Periodo de <plan>» del trigger siguen iguales. El
    barrido es decorativo y no añade nodos al árbol accesible.
11. **Regla 7 y tema.** Antes de escribir se invocan `emil-design-eng`, `impeccable:impeccable` y
    `frontend-design:frontend-design`. Se usan los primitivos shadcn vendorizados (`Select`, `Card`,
    `RadioGroup`). Cero utilidades de color arbitrarias (`bg-[#…]`). Todo se ve bien en light y dark.
12. **Aislamiento.** No hay cambios de backend, endpoints ni consultas nuevas: el retoque es visual y
    no toca datos de ningún tenant.
13. **Calidad.** `pnpm --filter @sofiapp/web build` (incluye `tsc --noEmit`), `pnpm --filter
    @sofiapp/web lint` y `pnpm --filter @sofiapp/web test` en verde.

## Fuera

- El brillo del borde (`.featured-glow`): sus valores, colores y tiempos no cambian.
- Las columnas de `PlanPeriodPicker` y el ancho de los diálogos.
- Otros selectores que usan `bg-primary/5` (`OpcionCard`, `CombinacionSelector`,
  `CategoriaReglaCard`…): no son `PlanCard` y no tienen brillo detrás.
- Bloqueo por falta de pago (HU-BILL-10 y HU-BILL-11) y cualquier cambio de backend.
- Migrar a inglés los campos legados (`PeriodoCobro`, `nombre`, `precios`…), según la regla 8.

## Tasks (ejecutar con /sdd-implement)

### Diseño (regla 7)
- [x] Antes de escribir, invocar `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design`, y aplicarlos al trigger compacto, al anillo del elegido y al
      ritmo del barrido (easing, duración, opacidad). Se puede afinar dentro de los rangos de los
      criterios 1 y 5.

### `src/components/ui/select.tsx` (variante propia)
- [x] `SelectTrigger` acepta `size?: 'default' | 'sm'` (por defecto `'default'`) y lo expone como
      `data-size`. Con `sm`: `h-8 gap-1.5 px-2.5 text-xs` y el chevron en `size-3.5`. Con `default`:
      la clase de hoy, sin cambios. Comentario en inglés que diga que es una variante propia.

### `src/components/billing/PlanCard.tsx`
- [x] Trigger: `size="sm"` y `className="w-auto max-w-full"`. Quitar `w-full sm:w-48`.
- [x] Card:
  - Quitar `bg-primary/5`. Si está elegida: `border-primary ring-1 ring-inset ring-primary`, con
    `bg-card` siempre.
  - `featured-glow-sweep` cuando `selected && plan.featured`.
  - Hover solo si no está elegida.
  - Transición `transition-[border-color,box-shadow]` con `motion-reduce:transition-none`.
  - `min-w-0`.
- [x] Nombre del plan (`h3`): `break-words` (`min-w-0` en su contenedor si hace falta).

### `src/components/billing/FeaturedGlow.tsx`
- [x] `min-w-0` en el contenedor, para que la rejilla pueda encoger el ítem. Sin otros cambios.

### `src/components/billing/PlanPeriodPicker.tsx`
- [x] `NoPlanCard`: el mismo patrón opaco (criterio 9). Quitar `background-color` de la transición.

### `src/index.css`
- [x] Debajo del bloque «Featured plan border (DSN-05)», añadir el bloque
      «Featured plan selection sweep (DSN-06)», con un comentario en inglés que explique por qué la
      cara es opaca y por qué el barrido vive en la card.
  - `@keyframes featured-glow-sweep`: `translateX(-100%)` en 0 %, `translateX(100%)` en ~25 %, y
    quieto fuera de la cara hasta el 100 %.
  - `.featured-glow-sweep`: `position: relative`, `overflow: hidden`, `isolation: isolate`.
  - `.featured-glow-sweep::after`: `content: ''`, `position: absolute`, `inset: 0`,
    `border-radius: inherit`, `pointer-events: none`, una banda `linear-gradient(105deg,
    transparent 35%, hsl(var(--primary) / 0.10) 50%, transparent 65%)` y
    `animation: featured-glow-sweep 6s cubic-bezier(0.22, 1, 0.36, 1) infinite`.
  - `@media (prefers-reduced-motion: reduce)`: `.featured-glow-sweep::after { display: none; }`.
  - No tocar `.featured-glow`.

### Tests (`PlanCard.test.tsx`, `PlanPeriodPicker.test.tsx`)
- [x] El trigger del periodo (`combobox` «Periodo de Pro») tiene `data-size="sm"`.
- [x] El destacado elegido: la card tiene `featured-glow-sweep` y `bg-card`, y ninguna clase que
      empiece por `bg-primary/`.
- [x] Sin barrido: el destacado sin elegir, el normal elegido y el modo `display` con `featured`.
- [x] El normal elegido tiene `border-primary` y `ring-inset`, y no tiene `bg-primary/`.
- [x] Accesibilidad: los tests actuales de rol, nombre, `aria-checked`, teclado y `disabled` pasan
      sin cambios.
- [x] `PlanPeriodPicker`: con `noneOption` elegido, `NoPlanCard` no tiene `bg-primary/`.

### Cierre
- [x] Revisar con grep que no queda `bg-primary/5` en `src/components/billing/**` ni ninguna clase
      `bg-[#` nueva.
- [x] Dejar a Johan la verificación visual del criterio 2, en light y dark y con movimiento reducido:
      «Editar empresa» → «Activar o renovar», «Cambiar plan» y el modal de compra de
      `/settings/billing`.
- [x] Comandos de calidad del criterio 13 en verde. Actualizar **Estado** a `implementado`.
