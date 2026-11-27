import { Router, type Router as ExpressRouter } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { requirePrincipal } from '../../middlewares/require-principal.middleware.js';
import { crearLimitadorIntentosPago } from '../../middlewares/rate-limit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import {
  crearIntentoSchema,
  listarPagosSchema,
  perfilFiscalSchema,
  referenceParamSchema,
  vacioSchema,
} from './billing.validation.js';
import {
  consultarIntentoController,
  crearIntentoController,
  guardarPerfilFiscalController,
  listarPagosController,
  listarPlanesController,
  obtenerPerfilFiscalController,
  obtenerSuscripcionController,
  obtenerTerminosController,
} from './billing.controller.js';

const router: ExpressRouter = Router();

// Solo el usuario principal (rol admin + esPrincipal). NO lleva `requireActiveTenant` a propósito
// (D7): un tenant suspendido, en prueba o con la suscripción vencida es justo quien tiene que poder
// pagar para volver a operar.
// `authorize` va ANTES de `requireTenant` (única variación al orden canónico): un superadmin no
// tiene tenant, y con el orden habitual `requireTenant` lo cortaría con un 500 en vez de un 403.
const base = [authenticateJWT, authorize(['admin']), requireTenant, requirePrincipal] as const;

router.get('/planes', ...base, validate(vacioSchema), asyncHandler(listarPlanesController));
router.get('/suscripcion', ...base, validate(vacioSchema), asyncHandler(obtenerSuscripcionController));
router.get('/perfil-fiscal', ...base, validate(vacioSchema), asyncHandler(obtenerPerfilFiscalController));
router.put(
  '/perfil-fiscal',
  ...base,
  validate(perfilFiscalSchema),
  asyncHandler(guardarPerfilFiscalController),
);
router.get('/terminos', ...base, validate(vacioSchema), asyncHandler(obtenerTerminosController));
// Segunda excepción a la cadena (HT-PAY-05): el limitador va entre `authorize`/`requirePrincipal`
// y `validate`, para limitar antes de parsear.
router.post(
  '/intentos',
  ...base,
  crearLimitadorIntentosPago(),
  validate(crearIntentoSchema),
  asyncHandler(crearIntentoController),
);
router.get(
  '/intentos/:reference',
  ...base,
  validate(referenceParamSchema),
  asyncHandler(consultarIntentoController),
);
router.get('/pagos', ...base, validate(listarPagosSchema), asyncHandler(listarPagosController));

export default router;
