import { Router, type Router as ExpressRouter } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { revenueRequestSchema } from './admin-revenue.validation.js';
import { getRevenueOverviewController } from './admin-revenue.controller.js';

const router: ExpressRouter = Router();

// Superadmin routes: authenticateJWT → authorize(['superadmin']) → validate → asyncHandler
// WITHOUT requireTenant (the superadmin has no tenant) — docs/multi-tenancy.md §5.3 / §6

router.get(
  '/',
  authenticateJWT,
  authorize(['superadmin']),
  validate(revenueRequestSchema),
  asyncHandler(getRevenueOverviewController),
);

export default router;
