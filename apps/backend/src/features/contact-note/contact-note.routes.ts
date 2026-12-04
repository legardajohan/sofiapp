import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import {
  ROLES_DATOS_SENSIBLES,
  authorizeRolEmpresa,
} from '../../middlewares/authorize-rol-empresa.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import {
  createNotaSchema,
  deleteNotaSchema,
  listNotasSchema,
  updateNotaSchema,
} from './contact-note.validation.js';
import {
  createNotaController,
  deleteNotaController,
  listNotasController,
  updateNotaController,
} from './contact-note.controller.js';

// `mergeParams` para que `:clienteId` del montaje (`/api/clientes/:clienteId/notas`) llegue a los
// controllers y a los schemas de params.
const router = Router({ mergeParams: true });

// A diferencia del PATCH de la ficha, aquí el gate va a nivel de ruta: la nota es sensible entera,
// no por campos, y no hay forma de enmascarar prosa libre selectivamente.
const notasRoles = [authorize(['admin']), authorizeRolEmpresa(ROLES_DATOS_SENSIBLES)];

router.post(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...notasRoles,
  validate(createNotaSchema),
  asyncHandler(createNotaController),
);

router.get(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...notasRoles,
  validate(listNotasSchema),
  asyncHandler(listNotasController),
);

// HU-PDF-01: editar texto / pendiente y borrar. Mismo gate que leer: quien ve la nota la gestiona.
router.patch(
  '/:notaId',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...notasRoles,
  validate(updateNotaSchema),
  asyncHandler(updateNotaController),
);

router.delete(
  '/:notaId',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...notasRoles,
  validate(deleteNotaSchema),
  asyncHandler(deleteNotaController),
);

export default router;
