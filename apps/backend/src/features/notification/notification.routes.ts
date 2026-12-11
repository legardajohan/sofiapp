import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { listNotificationsSchema, readAllSchema, readOneSchema, unreadCountSchema } from './notification.validation.js';
import {
  listNotificationsController,
  markAllReadController,
  markReadController,
  unreadCountController,
} from './notification.controller.js';

const router = Router();

router.get(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(listNotificationsSchema),
  asyncHandler(listNotificationsController),
);

router.get(
  '/unread-count',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(unreadCountSchema),
  asyncHandler(unreadCountController),
);

router.patch(
  '/read-all',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(readAllSchema),
  asyncHandler(markAllReadController),
);

router.patch(
  '/:id/read',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(readOneSchema),
  asyncHandler(markReadController),
);

export default router;
