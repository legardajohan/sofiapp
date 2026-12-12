# MOB-12 — Plan técnico

> El CÓMO de `spec.md`. Sin rutas ni modelos nuevos en el backend: solo tests de aislamiento.

## Archivos a crear / tocar

### Paquetes compartidos

| Archivo | Cambio |
|---|---|
| `packages/shared/src/contacts/contacts.types.ts` | **Nuevo.** DTOs de D1 |
| `packages/shared/src/contacts/index.ts` | **Nuevo.** Reexporta |
| `packages/shared/package.json` | Export `./contacts` |
| `packages/core/src/contact-form.ts` (+ `.test.ts`) | **Nuevo.** `validateContactForm`, `isBlankAttribute`, `buildContactPatch` (desde `contacts/lib/validate.ts` y el armado del parche de `ContactEditDialog`) |
| `packages/core/src/contact-extraction.ts` (+ `.test.ts`) | **Nuevo.** `EXTRACTED_FIELD_LABEL`, `extractedValue`, `isConfirmable`, `confirmationNotice({ aplicados, omitidos })` |
| `packages/core/src/index.ts` | Exports |
| `packages/api-client/src/contacts.api.ts` | **Nuevo.** `createContactsApi(transport)` |
| `packages/api-client/src/contacts.keys.ts` | **Nuevo.** `contactKeys` |
| `packages/api-client/src/contacts.hooks.ts` | **Nuevo.** `createContactsHooks(api)` |
| `packages/api-client/src/contacts.test.ts` | **Nuevo.** Rutas, cuerpos, `tz`, `timeoutMs` e invalidaciones |
| `packages/api-client/src/index.ts` | Exports |

### Backend (solo tests)

| Archivo | Cambio |
|---|---|
| `apps/backend/src/features/cliente/cliente.routes.isolation.test.ts` | **Nuevo.** supertest: GET history, PATCH, POST extract (LLM simulado), POST extract/confirm, POST `/conversations/:id/summary`, y GET/POST/PATCH/DELETE de notas. Con el token de otra empresa → 404 y la base sin cambios; con el del dueño → 2xx |

### Web (migración, sin cambiar comportamiento)

| Archivo | Cambio |
|---|---|
| `apps/frontend/src/api/inbox-client.ts` | Agrega `contactsApi = createContactsApi(webTransport)` |
| `features/contacts/types.ts` | Alias a `@sofiapp/shared/contacts` (`NotaDTO`, `OpcionDTO`, `CampoContactoDTO`, `ContactPatchPayload`…) |
| `features/inbox/types.ts` | `ContactCardDTO`, `AtributoDTO`, `DatosExtraidosDTO`, `CampoExtraido`, `ConfirmarExtraccionDTO` y `ContactHistoryDTO` pasan a ser alias |
| `features/contacts/api.ts` | Contacto, notas, `fetchContactOptions` y `fetchContactFields` delegan en `contactsApi`. El CRUD de opciones y campos sigue en axios (fuera de alcance) |
| `features/inbox/api.ts` | `fetchContactHistory`, `generateSummary`, `extractContactData` y `confirmarDatosExtraidos` delegan |
| `features/contacts/lib/validate.ts` | Delega en `validateContactForm` |
| `features/inbox/hooks/useConfirmarExtraccion.ts` | Usa `confirmationNotice` |
| `features/inbox/components/ContactExtractCard.tsx` | Usa `isConfirmable` y las etiquetas de core |

Las claves de query de la web (`['contact-history', id]`, `['contact-notas', id]`) **no cambian**:
`contactKeys` usa exactamente esas, para que web y móvil compartan la semántica de invalidación.

### Móvil

| Archivo | Cambio |
|---|---|
| `apps/mobile/src/lib/api.ts` | `contactsApi` |
| `apps/mobile/src/contacts/hooks.ts` | **Nuevo.** `contactsHooks = createContactsHooks(contactsApi)` |
| `apps/mobile/app/(app)/contacts/[id]/index.tsx` | **Nueva ruta.** Monta `ContactScreen` |
| `apps/mobile/app/(app)/contacts/[id]/edit.tsx` | **Nueva ruta.** Monta `ContactEditScreen` |
| `apps/mobile/app/(app)/_layout.tsx` | Registra las dos rutas con cabecera nativa («Ficha del contacto», «Editar datos») |
| `apps/mobile/app/(app)/_layout.tsx` | `Stack.Screen` de las dos rutas nuevas (cabecera «Ficha del contacto» / «Editar datos») |
| `apps/mobile/src/inbox/thread-screen.tsx` | El bloque nombre + teléfono pasa a ser un `Pressable` («Ver ficha del contacto») que navega a la ficha |
| `apps/mobile/src/contacts/contact-screen.tsx` | **Nuevo.** Carga, error y orden de D4 |
| `apps/mobile/src/contacts/contact-details.tsx` | **Nuevo.** Identidad, etiquetas (`TagChip`), catálogos (`OptionChip`), atributos, historial |
| `apps/mobile/src/contacts/sensitive-value.tsx` | **Nuevo.** D6 |
| `apps/mobile/src/contacts/option-chip.tsx` | **Nuevo.** Chip con el color del catálogo vía los tokens de etiqueta, marcado «archivada» si `!activo` |
| `apps/mobile/src/contacts/lead-card.tsx` | **Nuevo.** D11 |
| `apps/mobile/src/contacts/extract-card.tsx` | **Nuevo.** D8 |
| `apps/mobile/src/contacts/summary-card.tsx` | **Nuevo.** D9 |
| `apps/mobile/src/contacts/notes/notes-card.tsx`, `note-item.tsx`, `note-editor.tsx`, `pending-schedule.tsx` | **Nuevos.** D10 |
| `apps/mobile/src/contacts/edit/contact-edit-screen.tsx`, `option-select.tsx`, `attributes-editor.tsx` | **Nuevos.** D7 |
| `apps/mobile/src/contacts/contact.test.tsx`, `notes/notes.test.tsx`, `edit/contact-edit.test.tsx` | **Nuevos.** RNTL |
| `apps/mobile/src/observability/scrub.test.ts` | Casos de correo, documento y texto de nota |
| `apps/mobile/.maestro/contact-card.yaml` | **Nuevo.** Abrir ficha → editar → extraer → nota pendiente |
| `apps/mobile/jest.setup` (o `__mocks__/@expo/ui`) | Simulación de `DateTimePicker` para RNTL |

### Docs

| Archivo | Cambio |
|---|---|
| `docs/api-contract.md` | Nota: el móvil usa estas rutas con Bearer; los timeouts de IA |
| `docs/plans/07-app-movil.md` | «Lo que decidió la spec» de MOB-12 |
| `apps/mobile/CLAUDE.md` | Estado, sección «Ficha de contacto (MOB-12)», flujo Maestro |

## Contratos

### `@sofiapp/shared/contacts`

```ts
export interface ContactAttributeDTO { key: string; label: string; valor: string; sensible: boolean; oculto: boolean }
export interface ContactCardDTO {
  id: string; nombre: string | null; telefono: string; canalOrigen: string; estadoComercial: string;
  nivelInteres: string | null; objecionPrincipal: string | null; rolContacto: string | null;
  tags: TagDTO[]; asesorId: string | null; ultimoMensajeAt: string | null; createdAt: string;
  leadId: string | null; correo: string | null; documento: string | null;
  atributos: ContactAttributeDTO[]; puedeVerSensibles: boolean;
  marketingOptOut?: boolean; bloqueado?: boolean;
}
export const EXTRACTED_FIELDS = ['nombreCompleto', 'correo', 'telefono', 'interes'] as const;
export type ExtractedField = (typeof EXTRACTED_FIELDS)[number];
export type PhoneSource = 'conversacion' | 'whatsapp';
export interface ExtractedDataDTO { nombreCompleto: string | null; correo: string | null; telefono: string;
  telefonoOrigen: PhoneSource; interes: string | null; confirmados: ExtractedField[]; extraidoAt: string }
export interface ConfirmExtractionResultDTO { contacto: ContactCardDTO; datosExtraidos: ExtractedDataDTO;
  aplicados: ExtractedField[]; omitidos: ExtractedField[] }
export interface ContactHistoryDTO { contacto: ContactCardDTO; resumen: SummaryDTO | null;
  datosExtraidos: ExtractedDataDTO | null; mensajes: Paginated<MessageDTO> }
export interface ContactPatchBody { nombre?: string | null; telefono?: string | null; correo?: string | null;
  documento?: string | null; nivelInteres?: string | null; objecionPrincipal?: string | null;
  rolContacto?: string | null; atributos?: { key: string; valor: string }[];
  marketingOptOut?: boolean; bloqueado?: boolean }
export const CONTACT_OPTION_TYPES = ['interes', 'objecion', 'rol'] as const;
export interface ContactOptionDTO { id: string; tipo: ContactOptionType; key: string; label: string;
  color: string; orden: number; activo: boolean; esDefecto: boolean }
export type ContactOptionsByType = Record<ContactOptionType, ContactOptionDTO[]>;
export interface ContactFieldDTO { id: string; key: string; label: string;
  tipoDato: 'texto' | 'numero' | 'fecha' | 'booleano'; sensible: boolean; orden: number; activo: boolean }
export type ReminderLeadMinutes = 0 | 5 | 10;
export interface NoteDTO { id: string; texto: string; autor: { id: string; nombre: string | null };
  pendiente: boolean; programadoDia: string | null; programadoHora: string | null;
  estadoPendiente: 'abierto' | 'cerrado' | null; cerradoAt: string | null;
  avisoAntesMin?: ReminderLeadMinutes; createdAt: string; updatedAt: string }
export interface NewNoteBody { texto: string; pendiente: boolean; programadoDia?: string;
  programadoHora?: string; avisoAntesMin?: ReminderLeadMinutes }
export interface NoteChangesBody { texto?: string; pendiente?: boolean; programadoDia?: string;
  programadoHora?: string | null; avisoAntesMin?: ReminderLeadMinutes }
```

`TagDTO`, `SummaryDTO`, `MessageDTO` y `Paginated` se importan de `@sofiapp/shared/inbox`.

### `@sofiapp/api-client`

```ts
export interface ContactsApi {
  getHistory(id: string, query?: { page?: number; limit?: number }): Promise<ContactHistoryDTO>;
  update(id: string, body: ContactPatchBody): Promise<ContactCardDTO>;          // PATCH /clientes/:id
  extract(id: string): Promise<ExtractedDataDTO>;                                // POST /clientes/:id/extract, 60 s
  confirmExtraction(id: string, campos: ExtractedField[]): Promise<ConfirmExtractionResultDTO>;
  generateSummary(id: string): Promise<SummaryDTO>;                              // POST /conversations/:id/summary, 60 s
  listNotes(id: string, page?: number): Promise<Paginated<NoteDTO>>;             // limit 20
  createNote(id: string, body: NewNoteBody): Promise<NoteDTO>;                   // + tz
  updateNote(id: string, noteId: string, body: NoteChangesBody): Promise<NoteDTO>; // + tz
  deleteNote(id: string, noteId: string): Promise<void>;
  getOptions(): Promise<ContactOptionsByType>;                                   // GET /opciones-contacto
  getFields(): Promise<ContactFieldDTO[]>;                                       // GET /campos-contacto
}
export const contactKeys = {
  history: (id: string) => ['contact-history', id] as const,
  notes: (id: string) => ['contact-notas', id] as const,
  options: ['contact-options'] as const,   // misma clave que hoy usa la web
  fields: (includeArchived = false) => ['contact-fields', { incluirArchivados: includeArchived }] as const,
  pending: ['pendientes'] as const,
  organizer: ['organizador'] as const,
};
```

Hooks: `useContactHistory(id, { limit })`, `useUpdateContact` (escribe `contacto` en el historial
cacheado e invalida `['conversations']` y `inboxKeys.overview`), `useExtractContactData`,
`useConfirmExtraction`, `useGenerateSummary`, `useNotes` (sin reintento ante 403),
`useCreateNote`/`useUpdateNote`/`useDeleteNote` (invalidan notas, pendientes y organizador),
`useContactOptions` y `useContactFields`. Los hooks no muestran toasts: cada app decide cómo avisar
(la web con `sonner`, el móvil con `use-action-feedback`).

> `options` y `fields` son las mismas claves de `useContactOptions.ts` (`OPCIONES_KEY`) y
> `useContactFields.ts` (`CAMPOS_KEY` + `{ incluirArchivados }`): la web las importa de `contactKeys`.

### Backend

Sin cambios. Cadena existente: `authenticateJWT → requireTenant → requireCurrentSubscription →
authorize(['admin'])` (+ `authorizeRolEmpresa(ROLES_DATOS_SENSIBLES)` en notas y resumen). El
`tenantId` sale del token y cada service busca con el repositorio scoped, así que con un contacto
de otra empresa responde 404.

## Notas

- **Sin datos en logs (D12).** Ni `console.*` ni `Sentry.capture*` en `src/contacts/**`. Los textos
  de error van a la UI con `apiErrorMessage`. `beforeSend` y `beforeBreadcrumb` (MOB-08) siguen
  siendo la red de seguridad.
- **Fecha y hora (D10).** `DateTimePicker` de `@expo/ui` (versión 58): modo `date` para el día y
  modo `time` para la hora. Se convierte con `toCivilDay`/`fromCivilDay` de `@sofiapp/core`, igual
  que la web. Antes de escribir se lee la doc fijada a la versión
  (`https://docs.expo.dev/versions/v58.0.0/sdk/ui/`); si la API universal no trae el selector, se usa
  la variante de plataforma de `@expo/ui`, nunca `@react-native-community/datetimepicker`.
- **Animación (expo-animation).** La ficha se abre con la transición del stack nativo. Las tarjetas
  no animan su entrada. El esqueleto de «Generando…» es estático, con texto para el lector de
  pantalla. Sin háptico.
- **Formularios.** `KeyboardAvoidingView` y scroll en la edición; «Guardar» se deshabilita sin
  cambios o con errores; salir con cambios sin guardar pide confirmación.
- **Rutas propias (decidido al implementar).** La ficha vive en `/contacts/[id]` y la edición en
  `/contacts/[id]/edit`, en vez de anidarlas bajo `conversations/[id]`: así no se mueve la ruta del hilo
  que usan el push de MOB-08 y los enlaces, y el `id` es el del contacto (que coincide con el de la
  conversación).
- **Rendimiento.** El historial móvil pide `limit=1`. La ficha se consulta solo con la pantalla
  abierta.

## Verificación

- `pnpm --filter @sofiapp/api typecheck && pnpm --filter @sofiapp/api test` (test de ruta nuevo +
  aislamiento de `cliente`, `contact-note` y `ai-extract`).
- `pnpm --filter @sofiapp/web build && pnpm --filter @sofiapp/web lint` y los tests de
  `features/contacts` e `inbox` (`ContactPanel`, `ContactEditDialog`, `ContactNotesCard`,
  `ContactExtractCard`).
- `pnpm turbo run typecheck lint test --filter @sofiapp/mobile`: RNTL de los tres estados del dato
  sensible, edición (validación y éxito), extracción con confirmación parcial, resumen, nota marcada
  como pendiente, ocultar notas con 403, y el `scrub`.
- Tests de `@sofiapp/core` y `@sofiapp/api-client`.
- Todo el monorepo: `pnpm turbo run build typecheck lint test`.
- Manual en el dev build, light y dark: abrir la ficha desde el hilo y desde un push; editar y ver el
  cambio en la bandeja; con un usuario sin permiso de sensibles, ver candados, resumen bloqueado y sin
  notas; extraer y confirmar un solo campo; generar resumen; crear una nota pendiente con hora y
  aviso, y verla en el Organizador de la web.
