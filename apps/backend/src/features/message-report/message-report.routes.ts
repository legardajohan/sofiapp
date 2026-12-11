import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { listMessageReportsSchema, reviewMessageReportSchema } from './message-report.validation.js';
import { listMessageReportsController, reviewMessageReportController } from './message-report.controller.js';

// `/api/message-reports` (MOB-07). Reporting itself is `POST /api/messages/:id/report`, mounted in
// `message.routes.ts` next to the other message actions. The three company roles see the list: the
// assistant's configuration belongs to all three (ADR 0018).
const router = Router();

router.get(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(listMessageReportsSchema),
  asyncHandler(listMessageReportsController),
);

router.patch(
  '/:id',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(reviewMessageReportSchema),
  asyncHandler(reviewMessageReportController),
);

export default router;
