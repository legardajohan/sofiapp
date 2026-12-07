import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { registerDeviceSchema, removeDeviceSchema } from './device.validation.js';
import { registerDeviceController, removeDeviceController } from './device.controller.js';

// MOB-02: the mobile app registers its push token. `userId` and `tenantId` come from the token.
// Tenant routes, so both are gated by the subscription (ADR 0025 §3). Logging out of a blocked
// tenant still drops the device: `POST /api/auth/mobile/logout` is public and removes it.
const router = Router();

router.post(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(registerDeviceSchema),
  asyncHandler(registerDeviceController),
);

router.delete(
  '/:deviceId',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(removeDeviceSchema),
  asyncHandler(removeDeviceController),
);

export default router;
