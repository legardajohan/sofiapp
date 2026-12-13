# MOB-12 — Ficha de contacto con IA, notas y pendientes (spec)

> **Spec-Driven Development.** Este es el QUÉ y el porqué. El CÓMO va en `plan.md`; la ejecución
> en `tasks.md`. Orden 11 de la segunda ola de `docs/plans/07-app-movil.md` (§4 y §5.2); aplica ADR
> 0027 (D6, D7 y la «Enmienda 2»). Manda el `CLAUDE.md` raíz (multi-tenancy, `tenantId` del token,
> regla 8), `apps/mobile/CLAUDE.md` (§2 diseño y skills, §3 cero billing, §5 datos, §6 extracción, §8
> observabilidad) y `apps/backend/CLAUDE.md` (cadena de middlewares).

**Estado:** implementado

## Historia

Como asesor quiero ver y editar la ficha del contacto, extraer sus datos y resumir la conversación
con IA, y dejar notas que puedo marcar como pendientes, para tener todo el contexto del cliente en el
celular.

## Objetivo

Hoy el hilo del móvil (MOB-06 a MOB-11) tiene cabecera, mensajes, compositor, hoja de acciones (con
«Crear lead» y «Cambiar etapa»), interruptor de Sofi, franja de intención y avisos. Falta la ficha
del contacto que la web muestra en `ContactPanel`: datos y catálogos, datos sensibles, campos
personalizados, lead, edición, extracción y resumen con IA, y notas que también son pendientes.

En el backend **no hay rutas nuevas**. Todo existe y ya lo usa la web:

| Pieza web | Endpoint | Roles |
|---|---|---|
| `ContactCard`, historial | `GET /api/clientes/:id/history` | bandeja (`admin`) |
| `ContactEditDialog` | `PATCH /api/clientes/:id` (los sensibles se filtran por campo en el service) | bandeja |
| `ContactExtractCard` | `POST /api/clientes/:id/extract` y `POST /api/clientes/:id/extract/confirm { campos }` | bandeja |
| `ContactSummaryCard` | `POST /api/conversations/:id/summary` | bandeja + `ROLES_DATOS_SENSIBLES` |
| `ContactNotesCard`, `NotaItem` | `GET/POST /api/clientes/:id/notas`, `PATCH/DELETE /api/clientes/:id/notas/:notaId` | bandeja + `ROLES_DATOS_SENSIBLES` |
| Catálogos | `GET /api/opciones-contacto` y `GET /api/campos-contacto` | bandeja |
| `LeadCard` | `GET /api/leads/:id` (ya en `@sofiapp/api-client` desde MOB-07) | bandeja |

El trabajo consiste en sacar esas llamadas, sus tipos y su lógica pura de la web a los paquetes
compartidos (§6 de `apps/mobile/CLAUDE.md`), migrar la web y construir la ficha móvil.

## Decisiones

- **D1 — Contratos a `@sofiapp/shared/contacts` (subruta nueva).** Pasan de
  `apps/frontend/src/features/contacts/types.ts` y de `features/inbox/types.ts`: la ficha
  (`ContactCardDTO`, `ContactAttributeDTO`), el historial (`ContactHistoryDTO`), el parche
  (`ContactPatchBody`), los catálogos (`ContactOptionDTO`, `ContactOptionsByType`, `ContactFieldDTO`),
  la extracción (`ExtractedDataDTO`, `ExtractedField`, `EXTRACTED_FIELDS`,
  `ConfirmExtractionResultDTO`) y las notas (`NoteDTO`, `NewNoteBody`, `NoteChangesBody`,
  `ReminderLeadMinutes`). Nombres nuevos en inglés (regla 8); los **campos** legados del backend
  (`nombre`, `correo`, `atributos`, `programadoDia`, `avisoAntesMin`…) se quedan como están. La web
  los reexporta con sus alias actuales: no se renombra nada en la web.
- **D2 — Lógica pura a `@sofiapp/core`.** La validación del formulario (`validate.ts`: teléfono,
  correo, atributos), el armado del parche que solo manda lo que cambió, las reglas de la extracción
  (`isConfirmable`, etiquetas de los campos) y la frase del aviso de confirmación («El nombre y el
  correo entraron en la ficha»). Así la web y el móvil validan y hablan igual (criterio 4).
- **D3 — `@sofiapp/api-client`.** `createContactsApi(transport)` con `getHistory`, `update`,
  `extract`, `confirmExtraction`, `generateSummary`, `listNotes`, `createNote`, `updateNote`,
  `deleteNote`, `getOptions` y `getFields`; `createContactsHooks` con sus hooks y `contactKeys`.
  Las dos llamadas de IA usan `timeoutMs: 60_000` (por encima de los 45 s del backend, igual que la
  web). Las notas mandan la zona del dispositivo (`deviceTimeZone()`).
- **D4 — Pantalla de ficha a pantalla completa**, ruta `/contacts/[id]`, abierta al
  tocar el nombre del contacto en la cabecera del hilo. Orden de la web: identidad → «Editar datos»
  → lead → notas → extracción → resumen. Lo escrito por el equipo va antes que lo inferido por la IA.
- **D5 — Historial.** «Cliente desde», «Último mensaje» y el total de mensajes, leído de
  `mensajes.total`. El móvil pide `limit=1`, porque el hilo ya pinta los mensajes y la ficha no los
  repite (como la web desde HU-IA-04).
- **D6 — Dato sensible con tres estados** (`SensitiveValue` móvil): en claro; oculto por permiso, con
  candado, el valor enmascarado tal como llega y la razón para el lector de pantalla
  (`SENSITIVE_DATA_REASON`); y vacío («Sin registrar»). El móvil **nunca** enmascara ni desenmascara:
  pinta lo que manda el backend y decide con `puedeVerSensibles` y `oculto`.
- **D7 — Edición a pantalla completa** (`/contacts/[id]/edit`) con los mismos campos que
  la web: nombre, teléfono, correo y documento (deshabilitados sin permiso), interés, objeción y rol
  (elegir del catálogo), campos personalizados (elegir campo del catálogo y escribir su valor),
  «No recibir campañas» y «Bloqueado». Al guardar, la caché de la ficha se escribe con la respuesta
  del PATCH y se invalidan la bandeja y el overview: el cambio se ve al volver. **Fuera:** crear o
  editar opciones de catálogo y campos personalizados; eso sigue en la web.
- **D8 — Extracción con confirmación campo a campo.** «Extraer datos» llama a la IA y muestra la
  propuesta; cada campo confirmable tiene su botón «Confirmar», y «Confirmar todo» confirma los que
  quedan. Solo entra en la ficha lo confirmado (el backend aplica solo `campos`). El teléfono de
  origen WhatsApp no se ofrece. Lo omitido porque ya había dato se dice en un solo aviso.
- **D9 — Resumen.** Tarjeta con el texto, «Generado …», la marca «Desactualizado» y el botón
  «Generar resumen», «Regenerar» o «Actualizar resumen». Sin permiso no se ofrece: se explica el
  motivo con candado.
- **D10 — Notas y pendientes.** Lista, crear, editar y borrar (con confirmación). «Marcar como
  pendiente» abre fecha (día civil), hora opcional («Todo el día») y «Recordarme» (a la hora, 5 o 10
  minutos antes). Fecha y hora con `DateTimePicker` de `@expo/ui`, ya en el dev build desde MOB-10:
  no hace falta recompilar. Sin permiso (403), la tarjeta de notas no se muestra. Crear, editar o
  borrar invalida `['pendientes']` y `['organizador']` (MOB-13 los leerá).
- **D11 — Lead.** Con `leadId`, tarjeta con nombre y etapa (`useLead`). Sin lead, «Convertir en
  lead» reutiliza la hoja de MOB-07 (`stage-sheet`).
- **D12 — Cero datos del contacto en logs y Sentry.** El móvil no escribe en consola ni manda a
  Sentry nada de la ficha. Los errores se muestran con `apiErrorMessage`. El `scrub` de MOB-08 ya
  limpia excepciones y breadcrumbs; se agregan casos con correo, documento y texto de nota.

## Alcance

**Incluye**
- Paquetes: `@sofiapp/shared/contacts`, lógica de `@sofiapp/core` (D2) y contactos en
  `@sofiapp/api-client` (D3).
- Web: `contacts/api.ts`, `inbox/api.ts` (historial, extracción, confirmación y resumen),
  `contacts/lib/validate.ts`, los tipos y los hooks delegan en los paquetes, sin cambios visibles.
- Móvil: entrada desde la cabecera, pantalla de ficha, edición, `SensitiveValue`, extracción,
  resumen, notas con pendiente y lead.
- Backend: solo tests de aislamiento a nivel de ruta para lo que no los tiene.

**Fuera**
- Gestión de catálogos y campos personalizados (sigue en la web).
- Organizador y recordatorios con push (MOB-13).
- Detalle completo del lead y el embudo (MOB-14).
- Cambios de backend o de contrato.

## Criterios de aceptación

1. Desde la cabecera del hilo se abre la ficha del contacto, con datos, etiquetas, interés, objeción,
   rol, campos personalizados, lead e historial.
2. Un dato sensible se distingue en tres estados (visible, oculto por permiso con candado, vacío). El
   móvil nunca muestra un dato que el backend ocultó: pinta el valor tal como llega.
3. Sin permiso de datos sensibles, correo y documento no se pueden editar, el resumen explica el
   motivo y la tarjeta de notas no aparece.
4. El usuario edita el contacto con la misma validación que la web (teléfono de 7 a 15 dígitos,
   correo, atributos sin repetir ni a medias). El cambio se ve en la ficha al guardar y en la bandeja.
5. «Extraer datos» muestra la propuesta de la IA y solo se guardan los campos que el usuario confirma,
   uno por uno o todos.
6. «Generar resumen» crea el resumen de la conversación y la tarjeta marca «Desactualizado» cuando lo
   está.
7. Se pueden crear, editar y borrar notas. Una nota se puede marcar como pendiente con fecha, hora (o
   todo el día) y anticipación del aviso (0, 5 o 10 minutos).
8. La ficha muestra el lead asociado o permite convertir el contacto en lead.
9. Ningún dato del contacto se escribe en logs ni se envía a Sentry (tests del `scrub` con correo,
   documento y nota).
10. La web pasa build, lint y tests sin cambios visibles tras la extracción; `api-client` y `core`
    con tests en verde.
11. Todo queda prolijo en light y dark, con tokens y componentes existentes.
12. **Aislamiento multi-tenant:** todo dato pertenece al tenant del token; con el token de otra
    empresa, historial, edición, extracción, confirmación, resumen y notas responden 404 y no cambian
    nada. Tests de ruta nuevos y los existentes de `cliente`, `contact-note` y `ai-extract` en verde;
    `pnpm --filter @sofiapp/api typecheck` en verde.

## Dependencias

- **MOB-11** (fusionado en `mobile`, PR #77): cabecera del hilo desde el overview y `TagChip`.
- MOB-10: `@expo/ui` instalado en el dev build.
- MOB-07: `useLead`, `useCreateLead` y la hoja de etapa.
