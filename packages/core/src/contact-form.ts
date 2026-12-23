// Contact card form (HU-CRM-02, HU-FLOW-05), shared by the web and the mobile app since MOB-12 so
// both validate and build the patch the same way. It mirrors `cliente.validation.ts`; the backend is
// still the authority, this only saves a round trip to say what was already known.
import type { ContactCardDTO, ContactPatchBody, ExtractedDataDTO } from '@sofiapp/shared/contacts';

/** An attribute as the form edits it: no `oculto`, which is a read-only mark. */
export interface ContactAttributeInput {
  key: string;
  label: string;
  valor: string;
  sensible: boolean;
}

/** Form values. Catalog fields are `null` when nothing is chosen. */
export interface ContactFormValues {
  nombre: string;
  telefono: string;
  correo: string;
  documento: string;
  nivelInteres: string | null;
  objecionPrincipal: string | null;
  rolContacto: string | null;
  atributos: ContactAttributeInput[];
  marketingOptOut: boolean;
  bloqueado: boolean;
}

/** Fields seeded from the AI extraction, so the UI can point them out. */
export type SuggestedContactField = 'nombre' | 'correo';

/** Errors of an attribute row, keyed by its position in the list. */
export type ContactAttributeErrors = Record<number, string>;

export interface ContactFormErrors {
  nombre?: string;
  telefono?: string;
  correo?: string;
  atributos: ContactAttributeErrors;
}

/** Same format the backend accepts: digits with the country code, no `+` or separators. */
const PHONE = /^\d{7,15}$/;

/** Enough to catch a typo ("ana@", "ana empresa.com"); the real check is the backend's. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A blank row was added and never used: it is dropped, not an error. */
export function isBlankAttribute(attribute: ContactAttributeInput): boolean {
  return attribute.key === '' && attribute.valor.trim() === '';
}

function validateAttributes(attributes: ContactAttributeInput[]): ContactAttributeErrors {
  const errors: ContactAttributeErrors = {};
  const seen = new Map<string, number>();

  attributes.forEach((attribute, i) => {
    if (isBlankAttribute(attribute)) return;
    // A half-written row is not dropped silently: whoever typed something must know why it failed.
    if (attribute.key === '') {
      errors[i] = 'Elige a qué campo pertenece este valor.';
      return;
    }
    if (attribute.valor.trim() === '') {
      errors[i] = 'Ponle un valor o quita el campo.';
      return;
    }
    // One field, one value per contact (HU-FLOW-05): identified by the catalog key, not the text.
    const previous = seen.get(attribute.key);
    if (previous !== undefined) {
      errors[i] = `Ya hay un valor para "${attributes[previous]?.label.trim() || attribute.key}".`;
      return;
    }
    seen.set(attribute.key, i);
  });

  return errors;
}

export function validateContactForm(
  values: Pick<ContactFormValues, 'nombre' | 'telefono' | 'correo' | 'atributos'>,
  /** The saved name: it decides whether clearing the field deletes something. */
  savedName: string | null,
): ContactFormErrors {
  const errors: ContactFormErrors = { atributos: validateAttributes(values.atributos) };

  const phone = values.telefono.trim();
  if (phone === '') {
    errors.telefono = 'El teléfono no puede quedar vacío.';
  } else if (!PHONE.test(phone)) {
    errors.telefono = 'Solo dígitos, con indicativo y sin «+»: 573001112233.';
  }

  // The name is required only when there was one: clearing it would make the contact unrecognizable.
  if (values.nombre.trim() === '' && (savedName ?? '') !== '') {
    errors.nombre = 'El nombre no puede quedar vacío.';
  }

  const email = values.correo.trim();
  if (email !== '' && !EMAIL.test(email)) {
    errors.correo = 'Escribe un correo válido, como ana@empresa.com.';
  }

  return errors;
}

export function hasContactFormErrors(errors: ContactFormErrors): boolean {
  return (
    errors.nombre !== undefined ||
    errors.telefono !== undefined ||
    errors.correo !== undefined ||
    Object.keys(errors.atributos).length > 0
  );
}

/**
 * Takes from the AI extraction only what the contact does NOT have yet. It fills gaps; what the team
 * saved by hand wins over the model's inference.
 */
function suggest(
  saved: string | null,
  extracted: string | null | undefined,
  field: SuggestedContactField,
  suggested: SuggestedContactField[],
): string {
  if (saved !== null && saved !== '') return saved;
  if (!extracted) return '';
  suggested.push(field);
  return extracted;
}

/** Initial form values from the card, plus the fields seeded from the extraction. */
export function contactFormFromCard(
  card: ContactCardDTO,
  extracted: ExtractedDataDTO | null | undefined,
): { values: ContactFormValues; suggested: SuggestedContactField[] } {
  const suggested: SuggestedContactField[] = [];
  // Without permission the extracted email arrives masked like the card's: never seed it.
  const ai = card.puedeVerSensibles ? extracted : null;

  const values: ContactFormValues = {
    nombre: suggest(card.nombre, extracted?.nombreCompleto, 'nombre', suggested),
    // The phone is not suggested: the extraction falls back to the WhatsApp number already saved.
    telefono: card.telefono,
    // A masked value is NEVER seeded: saving it would store the dots as the real email.
    correo: card.puedeVerSensibles ? suggest(card.correo, ai?.correo, 'correo', suggested) : '',
    documento: card.puedeVerSensibles ? (card.documento ?? '') : '',
    nivelInteres: card.nivelInteres,
    objecionPrincipal: card.objecionPrincipal,
    rolContacto: card.rolContacto,
    atributos: card.atributos.map((a) => ({
      key: a.key,
      label: a.label,
      valor: a.oculto ? '' : a.valor,
      sensible: a.sensible,
    })),
    marketingOptOut: card.marketingOptOut === true,
    bloqueado: card.bloqueado === true,
  };
  return { values, suggested };
}

/** `null` clears, `undefined` leaves untouched: the backend's semantics. */
function textPatch(current: string, original: string | null): string | null | undefined {
  const trimmed = current.trim();
  const normalized = trimmed === '' ? null : trimmed;
  return normalized === original ? undefined : normalized;
}

function choicePatch(current: string | null, original: string | null): string | null | undefined {
  return current === original ? undefined : current;
}

/** The patch with ONLY what changed. Sensitive fields are left out when the user cannot see them. */
export function buildContactPatch(values: ContactFormValues, card: ContactCardDTO): ContactPatchBody {
  const patch: ContactPatchBody = {};

  const nombre = textPatch(values.nombre, card.nombre);
  if (nombre !== undefined) patch.nombre = nombre;
  const telefono = textPatch(values.telefono, card.telefono);
  if (telefono !== undefined) patch.telefono = telefono;

  if (card.puedeVerSensibles) {
    const correo = textPatch(values.correo, card.correo);
    if (correo !== undefined) patch.correo = correo;
    const documento = textPatch(values.documento, card.documento);
    if (documento !== undefined) patch.documento = documento;
  }

  const nivel = choicePatch(values.nivelInteres, card.nivelInteres);
  if (nivel !== undefined) patch.nivelInteres = nivel;
  const objecion = choicePatch(values.objecionPrincipal, card.objecionPrincipal);
  if (objecion !== undefined) patch.objecionPrincipal = objecion;
  const rol = choicePatch(values.rolContacto, card.rolContacto);
  if (rol !== undefined) patch.rolContacto = rol;

  // Attributes travel whole (the backend replaces the list), but only if they changed. Only blank
  // rows are dropped; a half-written one is a validation error, never discarded silently.
  const clean = values.atributos
    .filter((a) => !isBlankAttribute(a))
    .map((a) => ({ key: a.key, valor: a.valor.trim() }));
  const original = JSON.stringify(card.atributos.map((a) => ({ key: a.key, valor: a.valor })));
  if (JSON.stringify(clean) !== original) patch.atributos = clean;

  if (values.marketingOptOut !== (card.marketingOptOut === true)) patch.marketingOptOut = values.marketingOptOut;
  if (values.bloqueado !== (card.bloqueado === true)) patch.bloqueado = values.bloqueado;

  return patch;
}
