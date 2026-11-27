import type { RequestHandler } from 'express';
import { findByIdScoped } from '../repositories/base.repository.js';
import { User } from '../features/users/user.model.js';

const MENSAJE = 'Solo el usuario principal puede gestionar la facturación.';

/**
 * Solo el usuario principal de la empresa (AUTH-05) pasa. Va **después** de `authenticateJWT`,
 * `requireTenant` y `authorize(['admin'])`.
 *
 * `esPrincipal` NO viaja en el JWT (solo en `/me` y `login`, para pintar la UI): se lee de BD en
 * cada petición, scoped al tenant del token, igual que `cargarActor` en `user.service`. Así quitarle
 * la titularidad a alguien surte efecto de inmediato. Un usuario inactivo o eliminado tampoco pasa.
 */
export const requirePrincipal: RequestHandler = async (req, res, next) => {
  const tenantId = req.user?.tenantId;
  const userId = req.user?.sub;
  if (!tenantId || !userId) {
    res.status(403).json({ message: MENSAJE });
    return;
  }
  const doc = await findByIdScoped(User, tenantId, userId)
    .select('esPrincipal activo eliminado')
    .lean<{ esPrincipal?: boolean; activo?: boolean; eliminado?: boolean }>()
    .exec();
  if (!doc || doc.esPrincipal !== true || doc.activo === false || doc.eliminado === true) {
    res.status(403).json({ message: MENSAJE });
    return;
  }
  next();
};
