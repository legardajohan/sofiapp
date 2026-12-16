// MOB-14: the contracts live in `@sofiapp/shared/leads` (shared with the mobile app). The web keeps
// its names through these re-exports.
import { DELETE_REASONS } from '@sofiapp/shared/leads';
import { DELETE_REASON_LABEL } from '@sofiapp/core';
import type { DeleteReason, LeadListParams } from '@sofiapp/shared/leads';

export type {
  CreateLeadPayload,
  LeadCampaignDTO as LeadCampanaDTO,
  LeadDTO,
  LeadListItemDTO,
  RefDTO,
  TrafficLightHistoryDTO as HistorialSemaforoDTO,
} from '@sofiapp/shared/leads';

/** Enum cerrado, igual que en el backend (`lead.types.ts`). El motivo es obligatorio al borrar. */
export type MotivoEliminacion = DeleteReason;

/** En el orden de la lista: primero lo que es basura evidente y luego los clientes reales. */
export const MOTIVOS_ELIMINACION: { valor: MotivoEliminacion; label: string }[] = DELETE_REASONS.map((valor) => ({
  valor,
  label: DELETE_REASON_LABEL[valor],
}));

/** Estado de los filtros. Vive en la URL, no en el store: la vista se comparte por enlace. */
export type LeadsFiltros = LeadListParams;
