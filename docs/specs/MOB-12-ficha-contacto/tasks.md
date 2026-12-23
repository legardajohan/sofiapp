# MOB-12 — Tasks

> Checklist de ejecución de `plan.md`. Se marca a medida que avanza `/sdd-implement`. Rama:
> `feat/MOB-12`, creada desde `mobile` con MOB-11 ya fusionado (PR #77).

## Implementación

### 1. Paquetes compartidos
- [x] `@sofiapp/shared/contacts`: `contacts.types.ts`, `index.ts` y el export en `package.json`.
- [x] `@sofiapp/core/contact-form.ts`: `validateContactForm`, `isBlankAttribute` y
      `buildContactPatch`, con sus tests.
- [x] `@sofiapp/core/contact-extraction.ts`: etiquetas, `extractedValue`, `isConfirmable` y
      `confirmationNotice`, con sus tests.
- [x] `@sofiapp/api-client`: `contacts.api.ts`, `contacts.keys.ts` (mismas claves que la web) y `contacts.hooks.ts`; exports en `index.ts`.

### 2. Backend (solo tests, sin código de feature)
- [x] `cliente.routes.isolation.test.ts`: history, PATCH, extract, extract/confirm, summary y notas
      CRUD. Con el token de otra empresa → 404 sin cambios; con el del dueño → 2xx.

### 3. Web — migración
- [x] `inbox-client.ts`: `contactsApi`.
- [x] `contacts/types.ts` e `inbox/types.ts`: alias a `@sofiapp/shared/contacts`.
- [x] `contacts/api.ts` (contacto, notas y lectura de catálogos) e `inbox/api.ts` (historial,
      resumen, extracción y confirmación) delegan en `contactsApi`.
- [x] `contacts/lib/validate.ts`, `useConfirmarExtraccion` y `ContactExtractCard` usan `@sofiapp/core`.
- [x] Sin cambios visibles: invocar antes `emil-design-eng`, `impeccable:impeccable` y
      `frontend-design:frontend-design` (regla 7).

### 4. Móvil — diseño y base
- [x] Invocar `expo:expo-overview`, `expo:expo-ui` y `expo:expo-animation` (§2.6) y leer la doc de
      `@expo/ui` 58 para `DateTimePicker`.
- [x] `lib/api.ts`: `contactsApi`; `contacts/hooks.ts`: `contactsHooks`.
- [x] Rutas: crear `contacts/[id]/index.tsx` y `contacts/[id]/edit.tsx` (sin mover la ruta del hilo,
      ver `plan.md` › Notas); registrarlas en `(app)/_layout.tsx`.
- [x] Simulación de `@expo/ui` (`DateTimePicker`) para Jest.

### 5. Móvil — ficha
- [x] Cabecera del hilo: nombre + teléfono como `Pressable` «Ver ficha del contacto».
- [x] `contact-screen.tsx`: carga, error con «Reintentar», orden de D4.
- [x] `sensitive-value.tsx`: tres estados (D6).
- [x] `contact-details.tsx` + `option-chip.tsx`: identidad, etiquetas, catálogos, atributos e
      historial («Cliente desde», «Último mensaje», total de mensajes).
- [x] `lead-card.tsx`: lead asociado o «Convertir en lead» con la hoja de MOB-07.
- [x] `extract-card.tsx`: extraer, confirmar uno, «Confirmar todo», aviso de aplicados y omitidos.
- [x] `summary-card.tsx`: generar, regenerar, «Desactualizado», bloqueado sin permiso.

### 6. Móvil — edición
- [x] `contact-edit-screen.tsx`: campos de D7, validación de core, «Guardar» deshabilitado sin
      cambios o con errores, confirmación al salir con cambios.
- [x] `option-select.tsx`: interés, objeción y rol desde el catálogo (sin archivadas en la lista, con
      la actual aunque esté archivada).
- [x] `attributes-editor.tsx`: elegir campo del catálogo y escribir su valor; quitar fila.
- [x] Al guardar: caché de la ficha con la respuesta, invalidar bandeja y overview, volver a la ficha.

### 7. Móvil — notas
- [x] `notes-card.tsx`: lista paginada, oculta ante 403.
- [x] `note-editor.tsx`: crear y editar texto; «Marcar como pendiente».
- [x] `pending-schedule.tsx`: día, hora o «Todo el día», «Recordarme» (0, 5 o 10 min).
- [x] `note-item.tsx`: autor, fecha, estado del pendiente (vencido / programado / cerrado), editar y
      borrar con confirmación.

### 8. Docs
- [x] `docs/api-contract.md`, `docs/plans/07-app-movil.md` y `apps/mobile/CLAUDE.md`.
- [x] `.maestro/contact-card.yaml`.

## Tests

- [x] core: validación (teléfono, correo, atributos vacíos, a medias o repetidos), parche solo con
      lo cambiado, `isConfirmable` (sin valor, ya confirmado, teléfono de WhatsApp) y
      `confirmationNotice`.
- [x] api-client: rutas y métodos, `tz` en notas, `timeoutMs` de 60 s en IA, invalidaciones de
      notas (notas, pendientes, organizador) y de edición (historial, bandeja, overview).
- [x] Backend: aislamiento de rutas (criterio 12).
- [x] RNTL:
  - [x] Dato sensible: visible, oculto con candado y vacío.
  - [x] Edición: error de validación sin petición; guardado que actualiza la ficha.
  - [x] Sin permiso: correo y documento deshabilitados, resumen bloqueado, sin tarjeta de notas.
  - [x] Extracción: confirmar un solo campo envía solo ese campo.
  - [x] Resumen: generar y marca «Desactualizado».
  - [x] Nota marcada como pendiente con fecha, hora y aviso; editar y borrar.
  - [x] Lead: tarjeta con lead y «Convertir en lead» sin lead.
- [x] `scrub`: excepción y breadcrumb con correo, documento y texto de nota salen limpios.
- [x] Web: tests de `contacts` e `inbox` en verde sin tocarlos (salvo imports).

## Verificación final

- [x] `pnpm --filter @sofiapp/api typecheck` y `test` en verde.
- [x] `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` en verde.
- [x] `pnpm turbo run typecheck lint test --filter @sofiapp/mobile` en verde (anti-billing y tokens).
- [x] `pnpm turbo run build typecheck lint test` en verde.
- [x] Checklist de PR de `docs/multi-tenancy.md` §9 (sin rutas nuevas; tests de ruta con otro tenant).
- [x] `git status` sin capturas ni imágenes sueltas.
- [ ] Revisión en light y dark en el dev build.
- [ ] Prueba manual de `plan.md` › Verificación en el dev build.

## Definición de "hecho"

Los 12 criterios de `spec.md` cumplidos y verificados; la web sin cambios visibles; ningún dato del
contacto en logs ni en Sentry; tests y typecheck en verde; `spec.md` con `**Estado:** implementado`.
