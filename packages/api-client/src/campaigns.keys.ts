import type { CampaignState } from '@sofiapp/shared/campaigns';

/**
 * Query keys of campaigns (MOB-16), the ones the web already used: `['campaigns']` for lists and
 * metrics, `['campaign', id]` for one campaign's detail.
 */
export const campaignsKeys = {
  root: ['campaigns'] as const,
  /** The web's paged table. */
  list: (filters: { page: number; estado?: CampaignState }) => ['campaigns', filters] as const,
  /** The mobile app's endless list. */
  pages: (estado: CampaignState | undefined) => ['campaigns', 'pages', estado ?? 'all'] as const,
  detailRoot: ['campaign'] as const,
  detail: (id: string) => ['campaign', id] as const,
  metrics: (id: string) => ['campaigns', id, 'metrics'] as const,
  recipients: (id: string) => ['campaign-recipients', id] as const,
};
