import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import {
  authorizeRolEmpresa,
  ROLES_CONFIGURACION,
} from '../../middlewares/authorize-rol-empresa.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import {
  activateSchema,
  connectSchema,
  embeddedSignupSchema,
  syncTierSchema,
  updateTierSchema,
} from './channel.validation.js';
import {
  activateController,
  connectController,
  embeddedSignupController,
  statusController,
  syncTierController,
  updateTierController,
} from './channel.controller.js';

const router = Router();

router.post(
  '/connect',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(connectSchema),
  asyncHandler(connectController),
);

// Embedded Signup (HT-WA-03): el popup de Meta entrega un `code`; aquí se canjea y se activa el
// número. `/activate` reintenta la activación (o recibe el PIN 2FA) sin volver a abrir el popup.
router.post(
  '/embedded-signup',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(embeddedSignupSchema),
  asyncHandler(embeddedSignupController),
);

router.post(
  '/activate',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(activateSchema),
  asyncHandler(activateController),
);

router.get(
  '/status',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  asyncHandler(statusController),
);

// Capacidad de envío del número (HU-MARK-01): el tier y la calidad que gobiernan el pacing de las
// campañas. El `POST` sondea Meta; el `PATCH` es el override para cuando la sonda no responde.
router.post(
  '/tier/sync',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(syncTierSchema),
  asyncHandler(syncTierController),
);

router.patch(
  '/tier',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(updateTierSchema),
  asyncHandler(updateTierController),
);

export default router;
