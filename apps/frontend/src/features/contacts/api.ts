import { apiClient } from '../../api/apiClient.js';
import { contactsApi } from '../../api/inbox-client.js';
import type { ContactCardDTO } from '@/features/inbox/types';
import type {
  BorradoOpcionDTO,
  CampoContactoDTO,
  CambiosNota,
  ContactPatchPayload,
  CrearCampoPayload,
  NotaDTO,
  NotasPage,
  NuevaNota,
  OpcionDTO,
  OpcionesPorTipo,
  TipoOpcion,
} from './types.js';

// Rutas SIN el prefijo `/api`: lo aporta el `baseURL` del apiClient (regla del CLAUDE.md frontend).

// MOB-12: the card, the notes and the catalogs' reads delegate to `@sofiapp/api-client`, the same
// functions the mobile app uses. The catalogs' CRUD stays on axios (out of MOB-12's scope).

export function updateContact(id: string, payload: ContactPatchPayload): Promise<ContactCardDTO> {
  return contactsApi.update(id, payload);
}

/** Irreversible: the backend requires the confirmation word (META-05). */
export async function eraseContact(id: string): Promise<void> {
  await apiClient.post(`/clientes/${id}/erasure`, { confirmation: 'ELIMINAR' });
}

export function fetchNotas(clienteId: string, page = 1): Promise<NotasPage> {
  return contactsApi.listNotes(clienteId, page);
}

/**
 * Crea una nota. La zona del navegador viaja siempre: con ella el backend decide qué día es «hoy»
 * para un pendiente sin fecha elegida (HU-PDF-01 A1).
 */
export function createNota(clienteId: string, nota: NuevaNota): Promise<NotaDTO> {
  return contactsApi.createNote(clienteId, nota);
}

/** Edita el texto y/o el pendiente de una nota (HU-PDF-01). */
export function updateNota(clienteId: string, notaId: string, cambios: CambiosNota): Promise<NotaDTO> {
  return contactsApi.updateNote(clienteId, notaId, cambios);
}

/** Borra la nota y, con ella, su pendiente. */
export function deleteNota(clienteId: string, notaId: string): Promise<void> {
  return contactsApi.deleteNote(clienteId, notaId);
}

// ─── Catálogos de interés / objeción / rol (HU-CRM-02) ──────────────────────────

/**
 * Los tres catálogos de una sola petición, **incluidas las opciones archivadas**: son las que
 * permiten seguir mostrando la etiqueta de un contacto cuya opción ya se retiró del desplegable.
 */
export function fetchContactOptions(): Promise<OpcionesPorTipo> {
  return contactsApi.getOptions();
}

export async function createContactOption(
  tipo: TipoOpcion,
  label: string,
  color?: string,
): Promise<OpcionDTO> {
  const { data } = await apiClient.post<OpcionDTO>('/opciones-contacto', { tipo, label, color });
  return data;
}

export async function updateContactOption(
  id: string,
  cambios: { label?: string; color?: string; activo?: boolean },
): Promise<OpcionDTO> {
  const { data } = await apiClient.patch<OpcionDTO>(`/opciones-contacto/${id}`, cambios);
  return data;
}

export async function deleteContactOption(id: string): Promise<BorradoOpcionDTO> {
  const { data } = await apiClient.delete<BorradoOpcionDTO>(`/opciones-contacto/${id}`);
  return data;
}

// ─── Campos personalizados por empresa (HU-FLOW-05) ─────────────────────────────

/** Catálogo de campos del tenant. Con `incluirArchivados` trae también los retirados (el gestor). */
export function fetchContactFields(incluirArchivados = false): Promise<CampoContactoDTO[]> {
  return contactsApi.getFields(incluirArchivados);
}

export async function createContactField(payload: CrearCampoPayload): Promise<CampoContactoDTO> {
  const { data } = await apiClient.post<CampoContactoDTO>('/campos-contacto', payload);
  return data;
}

export async function updateContactField(
  id: string,
  cambios: Partial<CrearCampoPayload>,
): Promise<CampoContactoDTO> {
  const { data } = await apiClient.patch<CampoContactoDTO>(`/campos-contacto/${id}`, cambios);
  return data;
}

/** El borrado archiva: los contactos que ya tienen el campo lo conservan. */
export async function archiveContactField(id: string): Promise<void> {
  await apiClient.delete(`/campos-contacto/${id}`);
}
