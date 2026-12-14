import { createCampaignsHooks, type CampaignsHooks } from '@sofiapp/api-client';
import { hasCompanyRole, SETTINGS_ROLES } from '@sofiapp/core';
import { campaignsApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';

// MOB-16: the same campaign hooks as the web, over the Bearer transport.
export const campaignsHooks: CampaignsHooks = createCampaignsHooks(campaignsApi);

/**
 * May this user see Campaigns? The gate of the «Más» entry (`SETTINGS_ROLES`, twin of the web's
 * nav). Hide-only: the API decides, and a 403 says the same.
 */
export function useCanSeeCampaigns(): boolean {
  const user = useSessionStore((s) => s.user);
  return hasCompanyRole(user, SETTINGS_ROLES);
}
