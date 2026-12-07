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
  createTagSchema,
  deleteTagSchema,
  listTagsSchema,
  updateTagSchema,
} from './tag.validation.js';
import {
  createTagController,
  deleteTagController,
  listTagsController,
  updateTagController,
} from './tag.controller.js';

const router = Router();

// Mismos roles que la bandeja: las etiquetas se gestionan y se aplican desde ahí.
const etiquetaRoles = authorize(['admin']);

router.get(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  etiquetaRoles,
  validate(listTagsSchema),
  asyncHandler(listTagsController),
);

router.post(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  etiquetaRoles,
  validate(createTagSchema),
  asyncHandler(createTagController),
);

router.patch(
  '/:id',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  etiquetaRoles,
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(updateTagSchema),
  asyncHandler(updateTagController),
);

router.delete(
  '/:id',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  etiquetaRoles,
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(deleteTagSchema),
  asyncHandler(deleteTagController),
);

export default router;
