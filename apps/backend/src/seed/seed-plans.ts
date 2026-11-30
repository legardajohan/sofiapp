import { logger } from '../utils/logger.js';
import { Plan } from '../features/plan/plan.model.js';
import { NEW_PLAN_CATALOG } from './plan-catalog.data.js';

/**
 * Seeds the new catalog (Starter, Pro featured, Enterprise) only when there are no plans at all.
 * On a database that already has plans it writes nothing: existing catalogs are moved with
 * `migrate:plan-catalog`, never re-seeded (a legacy "Pro" would clash with the new one).
 */
export async function seedPlans(): Promise<void> {
  if ((await Plan.estimatedDocumentCount()) > 0) return;
  await Plan.insertMany(NEW_PLAN_CATALOG.map((plan) => ({ ...plan, numeroVersion: 1 })));
  logger.info('Plan seed created (Starter/Pro/Enterprise).');
}
