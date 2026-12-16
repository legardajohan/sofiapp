import type { LeadListParams, LeadsFilters, PipelineFilters } from '@sofiapp/shared/leads';

/**
 * Query keys of leads and the pipeline (MOB-14). They keep the prefixes the web already used
 * (`['leads', …]`, `['lead', id]`, `['pipeline', …]`, `['historial-semaforo', id]`,
 * `['semaforos']`): the web and the realtime event invalidate those prefixes.
 */
export const leadsKeys = {
  root: ['leads'] as const,
  /** The web's paged table. */
  list: (params: LeadListParams) => ['leads', params] as const,
  /** The mobile app's endless list. */
  pages: (filters: LeadsFilters) => ['leads', 'pages', filters] as const,
  detailRoot: ['lead'] as const,
  detail: (id: string) => ['lead', id] as const,
  historyRoot: (id: string) => ['historial-semaforo', id] as const,
  historyPages: (id: string) => ['historial-semaforo', id, 'pages'] as const,
  pipelineRoot: ['pipeline'] as const,
  pipeline: (filters: PipelineFilters) => ['pipeline', filters] as const,
  /** "Load more" in one stage of the mobile board. */
  stageRoot: ['pipeline', 'stage'] as const,
  stage: (estado: string, filters: PipelineFilters) => ['pipeline', 'stage', estado, filters] as const,
  trafficLights: ['semaforos'] as const,
};
