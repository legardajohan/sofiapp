import { catalogApi } from '../../api/inbox-client.js';
import type { CreateEstadoPayload, EstadoDTO, UpdateEstadoPayload } from './types.js';

// MOB-15: these calls go through `@sofiapp/api-client` (`catalogApi`), the same the mobile app
// makes. The names stay so the pages and their tests do not change.

/**
 * The tenant's catalog. With `uso` each stage also brings how many leads it has: the management
 * screen asks for it, not the board or the table, which load it on every listing.
 */
export function fetchEstados(opciones: { uso?: boolean } = {}): Promise<EstadoDTO[]> {
  return catalogApi.stages.list({ withUsage: opciones.uso });
}

export function createEstado(payload: CreateEstadoPayload): Promise<EstadoDTO> {
  return catalogApi.stages.create(payload);
}

export function updateEstado(id: string, payload: UpdateEstadoPayload): Promise<EstadoDTO> {
  return catalogApi.stages.update(id, payload);
}

/** Saves the whole funnel order: `ids` are **every** stage of the tenant, in the wanted order. */
export function reorderEstados(ids: string[]): Promise<EstadoDTO[]> {
  return catalogApi.stages.reorder(ids);
}

/**
 * `204`, or `409` explaining why not. With `moveTo` the stage's leads first go to that active stage
 * (MOB-15 D1).
 */
export function deleteEstado(id: string, moveTo?: string): Promise<void> {
  return catalogApi.stages.remove(id, { moveTo });
}
