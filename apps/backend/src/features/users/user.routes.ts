import { Router } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { requireCurrentSubscription } from '../../middlewares/require-current-subscription.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import {
  authorizeRolEmpresa,
  ROLES_GESTION_USUARIOS,
} from '../../middlewares/authorize-rol-empresa.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import {
  createUserSchema,
  cupoUsuariosSchema,
  deleteUserSchema,
  dismissDeletionRequestSchema,
  getUserSchema,
  listDeletionRequestsSchema,
  listUsersSchema,
  manageUsersSchema,
  resetUserPasswordSchema,
  setUserEstadoSchema,
  updateUserSchema,
} from './user.validation.js';
import {
  createUserController,
  cupoUsuariosController,
  deleteUserController,
  dismissDeletionRequestController,
  getUserController,
  listDeletionRequestsController,
  listUsersController,
  manageUsersController,
  resetUserPasswordController,
  setUserEstadoController,
  updateUserController,
} from './user.controller.js';

const router = Router();

// Lectura de los administradores del propio tenant (alimenta el selector de asignación de HU-OMNI-02).
// Abierta a todo admin: no es gestión, es elegir a quién asignar.
router.get(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  authorize(['admin']),
  validate(listUsersSchema),
  asyncHandler(listUsersController),
);

// ── Gestión de usuarios (AUTH-03): solo director y propietario (ADR 0016) ──────────────────────
const gestion = [authorize(['admin']), authorizeRolEmpresa(ROLES_GESTION_USUARIOS)];

// `/manage` va antes de `/:id` para que no lo capture como un id.
router.get(
  '/manage',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(manageUsersSchema),
  asyncHandler(manageUsersController),
);

// AUTH-05: uso de los puestos del plan. Va antes de `/:id`, como `/manage`.
router.get(
  '/cupo',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(cupoUsuariosSchema),
  asyncHandler(cupoUsuariosController),
);

// MOB-05 D2: account deletion requests made from the app. Only administrators: they get the
// notification and they may delete anyone (a coordinator only manages their team). Before `/:id`,
// like `/manage`.
const soloAdministrador = [authorize(['admin']), authorizeRolEmpresa(['administrador'])];
router.get(
  '/deletion-requests',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...soloAdministrador,
  validate(listDeletionRequestsSchema),
  asyncHandler(listDeletionRequestsController),
);

router.patch(
  '/deletion-requests/:id/dismiss',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...soloAdministrador,
  validate(dismissDeletionRequestSchema),
  asyncHandler(dismissDeletionRequestController),
);

router.get(
  '/:id',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(getUserSchema),
  asyncHandler(getUserController),
);

router.post(
  '/',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(createUserSchema),
  asyncHandler(createUserController),
);

router.patch(
  '/:id',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(updateUserSchema),
  asyncHandler(updateUserController),
);

router.patch(
  '/:id/estado',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(setUserEstadoSchema),
  asyncHandler(setUserEstadoController),
);

router.post(
  '/:id/password',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(resetUserPasswordSchema),
  asyncHandler(resetUserPasswordController),
);

// AUTH-05: borrado lógico.
router.delete(
  '/:id',
  authenticateJWT,
  requireTenant,
  requireCurrentSubscription,
  ...gestion,
  validate(deleteUserSchema),
  asyncHandler(deleteUserController),
);

export default router;
