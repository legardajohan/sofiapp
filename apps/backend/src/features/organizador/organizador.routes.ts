import { Router } from 'express';
import type { RequestHandler } from 'express';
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
  activosSchema,
  actividadSchema,
  cerrarSchema,
  conteosSchema,
  crearMotivoSchema,
  getPendienteSchema,
  getPreferenciaSchema,
  historialPendienteSchema,
  listMotivosSchema,
  listOrganizadorSchema,
  posponerSchema,
  setPreferenciaSchema,
} from './organizador.validation.js';
import {
  activosController,
  actividadController,
  cerrarController,
  conteosController,
  crearMotivoController,
  getPendienteController,
  getPreferenciaController,
  historialPendienteController,
  listMotivosController,
  listOrganizadorController,
  posponerController,
  setPreferenciaController,
} from './organizador.controller.js';

const router = Router();

// El Organizador muestra el texto de las notas: mismo gate que las notas y la columna Pendientes
// (RN8 de HU-PDF-01, ADR 0017 y 0018). Quien no puede leer notas tampoco recibe sus recordatorios.
const organizadorRoles = [authorize(['admin']), authorizeRolEmpresa(ROLES_DATOS_SENSIBLES)];

function cadena(schema: Parameters<typeof validate>[0], controller: RequestHandler): RequestHandler[] {
  return [
    authenticateJWT,
    requireTenant,
    requireCurrentSubscription,
    ...organizadorRoles,
    validate(schema),
    asyncHandler(controller),
  ];
}

router.get('/preferencias', ...cadena(getPreferenciaSchema, getPreferenciaController));
router.put('/preferencias', ...cadena(setPreferenciaSchema, setPreferenciaController));
router.get('/pendientes', ...cadena(listOrganizadorSchema, listOrganizadorController));
router.get('/conteos', ...cadena(conteosSchema, conteosController));
router.get('/activos', ...cadena(activosSchema, activosController));
router.get('/historial', ...cadena(actividadSchema, actividadController));
// MOB-13: the detail the mobile app opens from a push (it only carries the id).
router.get('/pendientes/:id', ...cadena(getPendienteSchema, getPendienteController));
router.get(
  '/pendientes/:id/historial',
  ...cadena(historialPendienteSchema, historialPendienteController),
);
// Transiciones: POST, como `cerrar`/`reabrir` de HU-PDF-01.
router.post('/pendientes/:id/cerrar', ...cadena(cerrarSchema, cerrarController));
router.post('/pendientes/:id/posponer', ...cadena(posponerSchema, posponerController));
router.get('/motivos-cierre', ...cadena(listMotivosSchema, listMotivosController));
router.post('/motivos-cierre', ...cadena(crearMotivoSchema, crearMotivoController));

export default router;
