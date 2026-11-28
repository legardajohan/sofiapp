import { Router, type Router as ExpressRouter } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { sinEntradaSchema } from './billing-admin.validation.js';
import {
  obtenerEstadoIntegracionController,
  probarConexionController,
} from './billing-admin.controller.js';

const router: ExpressRouter = Router();

// Rutas de Superadmin (cross-tenant): sin `requireTenant`, no tocan ninguna colección scoped.
router.get(
  '/integracion',
  authenticateJWT,
  authorize(['superadmin']),
  validate(sinEntradaSchema),
  asyncHandler(obtenerEstadoIntegracionController),
);
router.post(
  '/integracion/prueba',
  authenticateJWT,
  authorize(['superadmin']),
  validate(sinEntradaSchema),
  asyncHandler(probarConexionController),
);

export default router;
