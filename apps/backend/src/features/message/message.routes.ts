import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { sendSchema, sendTemplateSchema } from './message.validation.js';
import { sendController, sendTemplateController } from './message.controller.js';
import { reportMessageSchema } from '../message-report/message-report.validation.js';
import { reportMessageController } from '../message-report/message-report.controller.js';

const router = Router();

router.post(
  '/send',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(sendSchema),
  asyncHandler(sendController),
);

router.post(
  '/template',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(sendTemplateSchema),
  asyncHandler(sendTemplateController),
);

// MOB-07: report an AI message as offensive or incorrect (Google Play). Lives in `message-report/`.
router.post(
  '/:id/report',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(reportMessageSchema),
  asyncHandler(reportMessageController),
);

export default router;
