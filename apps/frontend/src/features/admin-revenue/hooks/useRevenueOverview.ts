import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { getRevenueOverview } from '../../../api/admin-revenue.js';
import type { RevenueOverview } from '../types/index.js';

export const REVENUE_OVERVIEW_KEY = ['admin', 'revenue'] as const;

/** Superadmin revenue panel (HU-SAAS-07). */
export function useRevenueOverview(): UseQueryResult<RevenueOverview> {
  return useQuery({
    queryKey: REVENUE_OVERVIEW_KEY,
    queryFn: getRevenueOverview,
    staleTime: 60_000,
  });
}
