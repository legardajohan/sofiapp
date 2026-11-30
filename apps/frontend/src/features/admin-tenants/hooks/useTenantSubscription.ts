import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { getTenantSubscription } from '../../../api/admin-tenants.js';
import type { IAdminSubscription } from '../types/index.js';

export const TENANT_SUBSCRIPTION_KEY = 'admin-tenant-subscription';

/** Current subscription of a company, for the superadmin panel (HU-SAAS-05). */
export function useTenantSubscription(tenantId: string): UseQueryResult<IAdminSubscription> {
  return useQuery({
    queryKey: [TENANT_SUBSCRIPTION_KEY, tenantId],
    queryFn: () => getTenantSubscription(tenantId),
  });
}
