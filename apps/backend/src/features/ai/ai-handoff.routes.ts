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
  asesorMetricasSchema,
  getHandoffSettingsSchema,
  updateHandoffSettingsSchema,
} from './ai-handoff.validation.js';
import {
  getAsesorMetricasController,
  getHandoffSettingsController,
  updateHandoffSettingsController,
} from './ai-handoff.controller.js';

const router = Router();

// Cuándo el bot deja de contestar es una decisión de negocio, no de operación: solo admin.
const handoffRoles = authorize(['admin']);

// Sin POST ni DELETE a propósito: es UN documento de configuración por empresa, no una colección
// de reglas. `PUT` guarda la configuración completa, que es como la edita el panel.
router.get(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  handoffRoles,
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(getHandoffSettingsSchema),
  asyncHandler(getHandoffSettingsController),
);

// Va ANTES del `PUT /` por claridad, no por necesidad de matching: es una lectura auxiliar de la
// misma configuración. Mismos roles: quien decide el destino es quien necesita ver el reparto.
router.get(
  '/asesores/metricas',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  handoffRoles,
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(asesorMetricasSchema),
  asyncHandler(getAsesorMetricasController),
);

router.put(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  handoffRoles,
  authorizeRolEmpresa(ROLES_CONFIGURACION),
  validate(updateHandoffSettingsSchema),
  asyncHandler(updateHandoffSettingsController),
);

export default router;
