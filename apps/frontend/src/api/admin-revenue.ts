import { apiClient } from './apiClient.js';
import type { RevenueOverview } from '../features/admin-revenue/types/index.js';

export const getRevenueOverview = async (): Promise<RevenueOverview> => {
  const res = await apiClient.get<RevenueOverview>('/admin/revenue');
  return res.data;
};
