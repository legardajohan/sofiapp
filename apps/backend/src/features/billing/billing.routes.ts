import { Router, type Router as ExpressRouter } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { requirePrincipal } from '../../middlewares/require-principal.middleware.js';
import {
  createPaymentMethodLimiter,
  crearLimitadorIntentosPago,
} from '../../middlewares/rate-limit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import {
  autoRenewSchema,
  savePaymentMethodSchema,
  createAttemptSchema,
  emptySchema,
  fiscalProfileSchema,
  listPaymentsSchema,
  referenceParamSchema,
} from './billing.validation.js';
import {
  createAttemptController,
  getPaymentMethodController,
  removePaymentMethodController,
  savePaymentMethodController,
  setAutoRenewController,
  getAttemptStatusController,
  getFiscalProfileController,
  getSubscriptionController,
  getTermsController,
  listPaymentsController,
  listPlansController,
  saveFiscalProfileController,
} from './billing.controller.js';

const router: ExpressRouter = Router();

// Principal user only (role admin + esPrincipal). Exempt from `requireCurrentSubscription` (ADR 0025 §3, D7): a
// suspended tenant, one on trial or with an expired subscription is exactly who has to be able to
// pay to operate again.
// `authorize` goes BEFORE `requireTenant` (the only variation from the canonical order): a superadmin
// has no tenant, and with the usual order `requireTenant` would cut it off with a 500 instead of a 403.
const base = [authenticateJWT, authorize(['admin']), requireTenant, requirePrincipal] as const;

router.get('/plans', ...base, validate(emptySchema), asyncHandler(listPlansController));
router.get('/subscription', ...base, validate(emptySchema), asyncHandler(getSubscriptionController));
router.get('/fiscal-profile', ...base, validate(emptySchema), asyncHandler(getFiscalProfileController));
router.put(
  '/fiscal-profile',
  ...base,
  validate(fiscalProfileSchema),
  asyncHandler(saveFiscalProfileController),
);
router.get('/terms', ...base, validate(emptySchema), asyncHandler(getTermsController));
// Second exception to the chain (HT-PAY-05): the limiter goes between `authorize`/`requirePrincipal`
// and `validate`, so it limits before parsing.
router.post(
  '/attempts',
  ...base,
  crearLimitadorIntentosPago(),
  validate(createAttemptSchema),
  asyncHandler(createAttemptController),
);
router.get(
  '/attempts/:reference',
  ...base,
  validate(referenceParamSchema),
  asyncHandler(getAttemptStatusController),
);
router.get('/payments', ...base, validate(listPaymentsSchema), asyncHandler(listPaymentsController));

// HU-BILL-04 (ADR 0026 §10): saved card and automatic-renewal switch. Principal only and exempt from
// `requireCurrentSubscription`, like the rest of billing: a blocked tenant may set up its renewal.
router.get(
  '/payment-method',
  ...base,
  validate(emptySchema),
  asyncHandler(getPaymentMethodController),
);
// Third use of the HT-PAY-05 exception: the limiter goes before `validate`.
router.post(
  '/payment-method',
  ...base,
  createPaymentMethodLimiter(),
  validate(savePaymentMethodSchema),
  asyncHandler(savePaymentMethodController),
);
router.delete(
  '/payment-method',
  ...base,
  validate(emptySchema),
  asyncHandler(removePaymentMethodController),
);
router.patch(
  '/subscription/auto-renew',
  ...base,
  validate(autoRenewSchema),
  asyncHandler(setAutoRenewController),
);

export default router;
