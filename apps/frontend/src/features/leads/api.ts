import { leadsApi } from '../../api/inbox-client.js';
import type { Paginated } from '../inbox/types.js';
import type {
  CreateLeadPayload,
  HistorialSemaforoDTO,
  LeadDTO,
  LeadListItemDTO,
  LeadsFiltros,
  MotivoEliminacion,
} from './types.js';

// MOB-14: the requests go through `leadsApi` (`@sofiapp/api-client`, shared with the mobile app).

export const createLead = (payload: CreateLeadPayload): Promise<LeadDTO> => leadsApi.create(payload);

export const fetchLead = (id: string): Promise<LeadDTO> => leadsApi.get(id);

/** El motivo va en la query, no en el cuerpo: un `DELETE` con body lo pierden proxies y clientes. */
export const deleteLead = (id: string, motivo: MotivoEliminacion): Promise<void> => leadsApi.remove(id, motivo);

/** Listado paginado y filtrable (HU-CRM-03). Los filtros ausentes no viajan. */
export const fetchLeads = (filtros: LeadsFiltros): Promise<Paginated<LeadListItemDTO>> => leadsApi.list(filtros);

/** Cambia la etapa de un lead. El backend valida la clave contra el catálogo del tenant. */
export const updateLeadEstado = (id: string, estado: string): Promise<LeadDTO> => leadsApi.moveStage(id, estado);

/** Cambia el semáforo comercial del lead. `null` retira la clasificación (HU-CRM-04). */
export const updateLeadSemaforo = (id: string, semaforo: string | null): Promise<LeadDTO> =>
  leadsApi.setTrafficLight(id, semaforo);

export const fetchHistorialSemaforo = (id: string, page = 1): Promise<Paginated<HistorialSemaforoDTO>> =>
  leadsApi.trafficLightHistory(id, page);
