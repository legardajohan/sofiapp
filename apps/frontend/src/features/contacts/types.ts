import type { Paginated } from '@/features/inbox/types';
import type { ContactAttributeInput } from '@sofiapp/core';
import type { ContactFieldType, ContactOptionDTO, NoteDTO } from '@sofiapp/shared/contacts';

// MOB-12: the contracts live in `@sofiapp/shared/contacts`; legacy names kept for the web.
export type {
  ContactAttributePatch as AtributoPatch,
  ContactPatchBody as ContactPatchPayload,
  ContactOptionType as TipoOpcion,
  ContactOptionDTO as OpcionDTO,
  ContactOptionsByType as OpcionesPorTipo,
  ContactFieldType as TipoDatoCampo,
  ContactFieldDTO as CampoContactoDTO,
  NoteDTO as NotaDTO,
  ReminderLeadMinutes as AnticipacionAviso,
  PendingStatus as EstadoPendiente,
  NewNoteBody as NuevaNota,
  NoteChangesBody as CambiosNota,
} from '@sofiapp/shared/contacts';
export {
  CONTACT_OPTION_TYPES as TIPOS_OPCION,
  CONTACT_FIELD_TYPES as TIPOS_DATO_CAMPO,
} from '@sofiapp/shared/contacts';

/** Atributo tal como lo edita el formulario: sin `oculto`, que es una marca de solo lectura. */
export type AtributoInput = ContactAttributeInput;

/** El backend archiva en vez de borrar cuando algún contacto todavía usa la opción. */
export interface BorradoOpcionDTO {
  eliminada: boolean;
  enUso: number;
  opcion: ContactOptionDTO | null;
}

export const TIPO_DATO_LABEL: Record<ContactFieldType, string> = {
  texto: 'Texto',
  numero: 'Número',
  fecha: 'Fecha',
  booleano: 'Sí / No',
};

export interface CrearCampoPayload {
  label: string;
  tipoDato: ContactFieldType;
  sensible?: boolean;
}

export type NotasPage = Paginated<NoteDTO>;
