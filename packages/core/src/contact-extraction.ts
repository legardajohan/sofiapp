// AI extraction of contact data (HU-IA-06), shared by the web and the mobile app since MOB-12: which
// fields can be confirmed and how the result is announced.
import type { ExtractedDataDTO, ExtractedField, PhoneSource } from '@sofiapp/shared/contacts';

export const EXTRACTED_FIELD_LABEL: Record<ExtractedField, string> = {
  nombreCompleto: 'Nombre completo',
  correo: 'Correo',
  telefono: 'Teléfono',
  interes: 'Interés',
};

export const PHONE_SOURCE_LABEL: Record<PhoneSource, string> = {
  conversacion: 'indicado en el chat',
  whatsapp: 'número de WhatsApp',
};

/** How a field is named inside a sentence: «Confirmar el nombre completo». */
export const EXTRACTED_FIELD_PHRASE: Record<ExtractedField, string> = {
  nombreCompleto: 'el nombre completo',
  correo: 'el correo',
  telefono: 'el teléfono',
  interes: 'el interés',
};

/** How each field is named at the start of the confirmation notice. */
const NOTICE_NAME: Record<ExtractedField, string> = {
  nombreCompleto: 'El nombre',
  correo: 'El correo',
  telefono: 'El teléfono',
  interes: 'El interés',
};

export function extractedValue(data: ExtractedDataDTO, field: ExtractedField): string | null {
  if (field === 'nombreCompleto') return data.nombreCompleto;
  if (field === 'correo') return data.correo;
  if (field === 'interes') return data.interes;
  return data.telefono;
}

/**
 * A field can be confirmed if it has a value, is not applied yet and adds something. The WhatsApp
 * phone is left out: it is the number the contact writes from, already in the card (the backend
 * answers 400).
 */
export function isConfirmable(data: ExtractedDataDTO, field: ExtractedField): boolean {
  if (extractedValue(data, field) === null) return false;
  if (data.confirmados.includes(field)) return false;
  return !(field === 'telefono' && data.telefonoOrigen === 'whatsapp');
}

/** «El nombre» + «El correo» → «El nombre y el correo». */
function enumerate(fields: ExtractedField[]): string {
  const names = fields.map((f, i) => (i === 0 ? NOTICE_NAME[f] : NOTICE_NAME[f].toLowerCase()));
  if (names.length === 1) return names[0] as string;
  return `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

/**
 * The notices after confirming. Skipped fields are named on purpose: a field is skipped because the
 * card already had a value, and saying so beats a generic success that hides that nothing happened.
 */
export function confirmationNotice(result: { aplicados: ExtractedField[]; omitidos: ExtractedField[] }): {
  applied: string | null;
  skipped: string | null;
} {
  const { aplicados, omitidos } = result;
  const many = (list: ExtractedField[]): boolean => list.length > 1;
  return {
    applied:
      aplicados.length > 0 ? `${enumerate(aplicados)} ${many(aplicados) ? 'entraron' : 'entró'} en la ficha` : null,
    skipped:
      omitidos.length > 0
        ? `${enumerate(omitidos)} ya ${many(omitidos) ? 'estaban registrados' : 'estaba registrado'}; no se ${many(omitidos) ? 'sobrescribieron' : 'sobrescribió'}.`
        : null,
  };
}
