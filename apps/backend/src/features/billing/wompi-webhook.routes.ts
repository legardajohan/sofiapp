import express, { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { recibirEventoWompiController } from './wompi-webhook.controller.js';

/*
 * Excepción al patrón de 6 archivos (como el webhook de Meta): no hay modelo ni `validation.ts`,
 * porque la validación del cuerpo ES la verificación del checksum (primero la autenticidad).
 */
const router = Router();

router.post('/', express.json({ limit: '64kb' }), asyncHandler(recibirEventoWompiController));

// Un JSON malformado (o demasiado grande) del parser responde 401 sin detalle: el webhook nunca le
// revela a un atacante en qué paso falló.
const rechazarCuerpoInvalido: ErrorRequestHandler = (err, _req, res, next) => {
  const e = err as { type?: string } | null;
  if (e && typeof e.type === 'string' && e.type.startsWith('entity.')) {
    res.status(401).json({ message: 'Evento no válido' });
    return;
  }
  next(err);
};
router.use(rechazarCuerpoInvalido);

export default router;
