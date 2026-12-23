import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { crearLimitadorLoginMovil } from '../../middlewares/rate-limit.middleware.js';
import {
  changeOwnPasswordSchema,
  loginSchema,
  mobileChangePasswordSchema,
  mobileLoginSchema,
  refreshTokenSchema,
} from './auth.validation.js';
import {
  changeOwnPasswordController,
  loginController,
  meController,
  logoutController,
  mobileChangePasswordController,
  mobileLoginController,
  mobileLogoutController,
  mobileRefreshController,
} from './auth.controller.js';

const router = Router();

router.post('/login', validate(loginSchema), asyncHandler(loginController));

// MOB-01 (ADR 0027): public routes. The tenant comes from the email (login, ADR 0003) or from the
// server-signed refresh token (refresh, logout); never from the body.
router.post(
  '/mobile/login',
  crearLimitadorLoginMovil(),
  validate(mobileLoginSchema),
  asyncHandler(mobileLoginController),
);
router.post('/mobile/refresh', validate(refreshTokenSchema), asyncHandler(mobileRefreshController));
router.post('/mobile/logout', validate(refreshTokenSchema), asyncHandler(mobileLogoutController));

router.get('/me', authenticateJWT, asyncHandler(meController));

router.post('/logout', authenticateJWT, asyncHandler(logoutController));

// AUTH-05: cualquier usuario de empresa cambia su contraseña con la actual (el superadmin, no).
router.patch(
  '/me/password',
  authenticateJWT,
  requireTenant,
  validate(changeOwnPasswordSchema),
  asyncHandler(changeOwnPasswordController),
);

// MOB-10 D8: the same change from the app; returns new tokens for this device (same chain as above).
router.post(
  '/mobile/password',
  authenticateJWT,
  requireTenant,
  validate(mobileChangePasswordSchema),
  asyncHandler(mobileChangePasswordController),
);

export default router;
