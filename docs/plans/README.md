# Planes generales (iniciativas de varias specs)

> Un plan general ordena por dependencia las specs de una iniciativa **antes** de abrir cualquiera.
> Ejemplo de referencia: `01-pasarela.md`. Manda el `CLAUDE.md` raíz.

## Cuándo hace falta

- **Dos o más specs encadenadas** para un mismo objetivo → plan general en esta carpeta.
- **Una spec suelta o un fix** → directo con `/sdd-spec` o `/sdd-spec-quick`.

## Archivo y estructura

- Nombre: `NN-<slug>.md`, con número correlativo.
- Línea `**Estado:** borrador|aprobado` después de la cabecera (los planes anteriores a esta norma no
  la tienen y cuentan como aprobados).
- Secciones: 1 Objetivo y límites (con **Fuera** explícito) · 2 Decisiones de base (`D1`…) · 3 Ruta
  de SPECs · 4 Alcance por SPEC · 5 Controles y trazabilidad (opcional) · 6 Preguntas abiertas.
- La tabla de la ruta usa siempre estas columnas, en este orden:
  `| Orden | ID | Tipo | Título | Depende de |`, con Tipo `/sdd-spec`, `/sdd-spec-quick` o `docs`.
- Cada pregunta abierta empieza con el ID de la spec que bloquea: `**HU-BILL-07:** …`.
- El avance **no** se anota aquí: sale del `**Estado:**` de cada `docs/specs/<ID>-*/spec.md`.

## Ramas apiladas

- La primera spec de la cadena parte de `develop`; cada siguiente, de la rama de la anterior.
- Se fusionan a `develop` en orden y con merge commit (sin squash), para no romper la cadena.

## Informes del orquestador

`reports/<NN-slug>/<YYYY-MM-DD>-specs-<rango>.md`: qué se hizo, problemas y cómo se resolvieron,
decisiones consultadas, desviaciones y pendientes. Los genera el orquestador personal de Johan
(Claude Code); el flujo SDD del equipo sigue siendo manual.

## Índice

| Plan | Tema |
|---|---|
| `01-pasarela.md` | Pasarela de pagos Wompi: ruta de SPECs |
| `02-movil.md` | App móvil: reglas de App Store y Google Play |
| `03-facturacion-activacion-conciliacion-dian.md` | Facturación: activación de suscripción, conciliación y factura DIAN |
| `04-catalogo-planes-y-checkout-simple.md` | Catálogo de planes por niveles (Starter/Pro/Enterprise) y checkout simple |
| `05-alta-sin-plan-y-bloqueo-por-pago.md` | Alta de empresa sin plan, pago primero y bloqueo por falta de pago |
| `06-cobro-automatico-ingresos-y-produccion.md` | Cobro automático con fuente de pago, panel de ingresos y paso a producción |
| `07-app-movil.md` | App móvil (React Native + Expo): ruta de SPECs |
