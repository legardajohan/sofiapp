import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { registerDeviceSchema, removeDeviceSchema } from './device.validation.js';
import { registerDeviceController, removeDeviceController } from './device.controller.js';

// MOB-02: the mobile app registers its push token. `userId` and `tenantId` come from the token.
const router = Router();

router.post(
  '/',
  authenticateJWT,
  requireTenant,
  authorize(['admin']),
  validate(registerDeviceSchema),
  asyncHandler(registerDeviceController),
);

router.delete(
  '/:deviceId',
  authenticateJWT,
  requireTenant,
  authorize(['admin']),
  validate(removeDeviceSchema),
  asyncHandler(removeDeviceController),
);

export default router;
