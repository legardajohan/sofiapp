import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { acceptAiConsentSchema, noInputSchema } from './account.validation.js';
import {
  acceptAiConsentController,
  getAiConsentController,
  getDeletionRequestController,
  requestDeletionController,
} from './account.controller.js';

// MOB-05: the caller's own account, for every company role (ADR 0027 D9). The superadmin has no
// tenant, so `requireTenant` keeps it out.
const router = Router();

// AI consent: a company route like any other, gated by the subscription (ADR 0025 §3).
router.get(
  '/ai-consent',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(noInputSchema),
  asyncHandler(getAiConsentController),
);
router.post(
  '/ai-consent',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(acceptAiConsentSchema),
  asyncHandler(acceptAiConsentController),
);

// Deletion request: gated like every company route (ADR 0025 §3 is a closed list). A blocked company
// sees only the access-unavailable screen on mobile; its users ask through the support email of the
// public deletion page (MOB-05 D9).
router.get(
  '/deletion-request',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(noInputSchema),
  asyncHandler(getDeletionRequestController),
);
router.post(
  '/deletion-request',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(noInputSchema),
  asyncHandler(requestDeletionController),
);

export default router;
