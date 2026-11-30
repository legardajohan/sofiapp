import { Router, type Router as ExpressRouter } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import {
  listTenantsSchema,
  createTenantSchema,
  updateTenantSchema,
  updateTenantStatusSchema,
  assignPlanSchema,
  changePlanSchema,
  tenantIdParamSchema,
  resetPrincipalPasswordSchema,
} from './tenant.validation.js';
import {
  listTenantsController,
  createTenantController,
  updateTenantController,
  updateTenantStatusController,
  assignPlanToTenantController,
  changeTenantPlanController,
  getTenantSubscriptionController,
  deleteTenantController,
  getPrincipalController,
  resetPrincipalPasswordController,
} from './tenant.controller.js';
import { getTenantUsageController } from '../usage/usage.controller.js';

const router: ExpressRouter = Router();

// Rutas de Superadmin: authenticateJWT → authorize(['superadmin']) → validate → asyncHandler
// SIN requireTenant (superadmin no pertenece a ningún tenant)

router.get(
  '/',
  authenticateJWT,
  authorize(['superadmin']),
  validate(listTenantsSchema),
  asyncHandler(listTenantsController)
);

router.post(
  '/',
  authenticateJWT,
  authorize(['superadmin']),
  validate(createTenantSchema),
  asyncHandler(createTenantController)
);

router.patch(
  '/:id',
  authenticateJWT,
  authorize(['superadmin']),
  validate(updateTenantSchema),
  asyncHandler(updateTenantController)
);

router.delete(
  '/:id',
  authenticateJWT,
  authorize(['superadmin']),
  validate(tenantIdParamSchema),
  asyncHandler(deleteTenantController)
);

router.patch(
  '/:id/status',
  authenticateJWT,
  authorize(['superadmin']),
  validate(updateTenantStatusSchema),
  asyncHandler(updateTenantStatusController)
);

// HU-SAAS-02 — asignación de plan y consulta de consumo (superadmin, sin requireTenant)
router.patch(
  '/:id/plan',
  authenticateJWT,
  authorize(['superadmin']),
  validate(assignPlanSchema),
  asyncHandler(assignPlanToTenantController)
);

// HU-SAAS-05 — «Cambiar plan» sin tocar la vigencia, y lectura de la suscripción para el panel.
router.patch(
  '/:id/plan/change',
  authenticateJWT,
  authorize(['superadmin']),
  validate(changePlanSchema),
  asyncHandler(changeTenantPlanController)
);

router.get(
  '/:id/subscription',
  authenticateJWT,
  authorize(['superadmin']),
  validate(tenantIdParamSchema),
  asyncHandler(getTenantSubscriptionController)
);

router.get(
  '/:id/usage',
  authenticateJWT,
  authorize(['superadmin']),
  validate(tenantIdParamSchema),
  asyncHandler(getTenantUsageController)
);

// AUTH-05 — usuario principal: solo el superadmin lo ve y le restablece la contraseña.
router.get(
  '/:id/principal',
  authenticateJWT,
  authorize(['superadmin']),
  validate(tenantIdParamSchema),
  asyncHandler(getPrincipalController)
);

router.post(
  '/:id/principal/password',
  authenticateJWT,
  authorize(['superadmin']),
  validate(resetPrincipalPasswordSchema),
  asyncHandler(resetPrincipalPasswordController)
);

export default router;
