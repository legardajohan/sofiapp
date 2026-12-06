import type { Request, Response } from 'express';
import { getRevenueOverview } from './admin-revenue.service.js';

export async function getRevenueOverviewController(_req: Request, res: Response): Promise<void> {
  res.json(await getRevenueOverview());
}
