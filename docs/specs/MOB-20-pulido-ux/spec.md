# MOB-20 — Pulido de UX en la app móvil (spec)

> **Spec-Driven Development (camino rápido).** QUÉ, porqué y tasks en un solo archivo. Manda el
> `CLAUDE.md` raíz (regla 8) y `apps/mobile/CLAUDE.md` (§2 diseño y skills, §3 cero billing, §6
> extracción). Rama `feat/MOB-20` desde `mobile`, PR hacia `mobile`.

**Estado:** implementado

## Historia

Como persona del equipo que atiende desde el celular, quiero leer completo lo que Sofi detectó,
elegir una plantilla sin adivinar cuál es cuál, ver de un vistazo qué filtros tiene la Bandeja y
entender los números de los reportes, para trabajar más rápido y sin errores.

## Objetivo

Cuatro roces detectados al usar la app, más uno extra:

1. **Franja de intención del chat** (`src/inbox/thread/intent-strip.tsx`): el motivo va en una sola
   línea y no se puede leer completo.
2. **«Enviar plantilla»** (`src/inbox/composer/template-picker.tsx`): lista plana con el nombre
   técnico (`promocion_octubre`), el cuerpo completo con marcas crudas (`*`, `**`) y variables
   `{{n}}`, sin categoría ni separación; las plantillas de ejemplo de Meta se mezclan con las reales.
3. **Filtros de la Bandeja** (`src/inbox/inbox-screen.tsx`, `inbox-filters.tsx`): un solo botón
   muestra la vista; el resto de filtros se esconde en un panel largo.
4. **Reportes**: el «·» separa números sin decir qué es cada uno («2 · 100,0%», «1 · 5»).
5. **Extra:** las etiquetas del eje X de los gráficos de barras se cortan («0…»).
6. **Extra (hallado al probar):** en modo oscuro el logo de SofiApp no se ve en la carga ni en el
   login. En oscuro solo existía como el arcoíris recortado por la silueta y animado; donde el
   dispositivo no lo dibuja, no quedaba nada.

No cambia la lógica de envío, filtrado ni cálculo, ni el backend: el API de plantillas ya devuelve
`category` y `ejemplos` (`mapToResponse` en `whatsapp-template.service.ts`); solo faltaban en el DTO
compartido.

## Decisiones

- **D1. Franja expandible.** Toda la franja es tocable solo si el motivo se corta (medido con un
  `Text` oculto y `onTextLayout`). Chevron que rota; texto completo debajo de la fila, tope de 6
  líneas. `LinearTransition` de Reanimated de 200 ms; nada se anima con «reducir movimiento».
  «Aplicar» sigue siendo botón aparte.
- **D2. Plantillas en tarjetas.** Nombre legible (`templateDisplayName`), chip de categoría
  (Promoción, Servicio, Verificación) con tokens, vista previa de 3 líneas con negrita pintada y
  variables como «Variable n» sobre fondo `muted`, ícono si lleva imagen y «Inglés» si no es
  español. Buscador y chips de categoría solo con más de 6 plantillas. Las de ejemplo de Meta
  (`hello_world`, `jaspers_market_*`, `sample_*`) van al final en una sección plegada «Ejemplos de
  Meta (N)». El formulario de envío es la confirmación: vista previa completa y `placeholder` de cada
  variable tomado de `ejemplos`. Lo que se envía no cambia.
- **D3. Filtros en chips.** Una fila con scroll horizontal: vista, Estado, Etiqueta, Responsable.
  Cada chip (`FilterChip`) muestra su valor y abre un `Sheet` solo con sus opciones; elegir aplica y
  cierra. Buscador si hay más de 8 opciones. Con filtros activos, una línea «N conversaciones» +
  «Limpiar filtros» (total de `Paginated.total`). El chip de vista conserva `testID="inbox-filters"`
  para Maestro.
- **D4. Números de reportes.** Con dos o más números en una lista (`ChartValues`) → tabla con
  encabezados y números a la derecha. Dentro de una barra (`HBars`) → «cantidad (porcentaje)» o con
  palabra («12 atendidas, 3 ventas»). `topProductRows().label` cambia a «140 (36,8 %)» también en la
  web. Los «·» que separan metadatos (notas, organizador, aviso de traspaso, documentos, roles,
  agenda, filtro de rol) se quedan.
- **D5. Ejes.** Solo algunas barras llevan etiqueta (horas 0, 6, 12, 18 como «0 h»; días con el
  raleo de «Por día»), con ancho de etiqueta propio para que no se corten.

- **D6. Logo en oscuro.** Debajo del arcoíris siempre se pintan los trazos del logo: el ícono con su
  degradado y el texto en blanco. Si el arcoíris se dibuja, la cubre exactamente; si no, el logo se
  sigue viendo. El tema elegido sigue siendo de la instalación (MOB-10): el login lo respeta.

## Criterios de aceptación

1. Una franja con motivo largo se expande y se pliega al tocarla; con motivo corto no es tocable.
2. Cada plantilla se ve como tarjeta con nombre legible, categoría y vista previa sin marcas crudas;
   las de ejemplo de Meta quedan plegadas al final; enviar una plantilla con variables funciona igual.
3. La Bandeja muestra un chip por filtro con su valor; cambiarlos filtra la lista; con filtros
   activos se ve el total y «Limpiar filtros».
4. Ningún reporte separa dos números con «·»; las listas de Escalamiento y Horas pico son tablas.
5. Las etiquetas del eje X se leen completas.
6. En modo oscuro el logo se ve en la pantalla de carga y en el login.
7. Typecheck, lint y tests del móvil, `core` y la web en verde. Light y dark.

## Tasks

- [x] T1. `packages/core/src/reports.ts`: `topProductRows().label` → «140 (36,8 %)»; tests de core y web.
- [x] T2. `ChartValues` con `columns`/`cells`; tablas en Escalamiento (Sofi o un asesor) y Horas pico.
- [x] T3. `HBars`: motivos «3 (60,0 %)», comparar asesores «12 atendidas, 3 ventas».
- [x] T4. Ejes: etiquetas raleadas con ancho propio en Horas pico y Tiempo activo.
- [x] T5. Franja de intención expandible (D1) con tests.
- [x] T6. `Chips` a `src/components/chips.tsx`; `FilterChip` nuevo.
- [x] T7. Filtros de la Bandeja en chips (D3); se borra `InboxFiltersSheet`; tests.
- [x] T8. `ApprovedTemplateDTO` suma `category` y `ejemplos`.
- [x] T9. `@sofiapp/core` `whatsapp-templates.ts` (nombre legible, ejemplos de Meta, categorías, segmentos) con tests.
- [x] T10. `TemplatePicker` con tarjetas, buscador, categorías y sección de ejemplos; formulario con vista previa formateada (D2); tests.
- [x] T11. `apps/mobile/CLAUDE.md` actualizado.
- [x] T13. Capa base del logo en oscuro (D6) con tests.
- [x] T12. Verde: core, api-client, mobile (typecheck, lint, test) y web (build, lint, test).
