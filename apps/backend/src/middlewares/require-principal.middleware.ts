import type { RequestHandler } from 'express';
import { findByIdScoped } from '../repositories/base.repository.js';
import { User } from '../features/users/user.model.js';

const MESSAGE = 'Solo el usuario principal puede gestionar la facturación.';

/**
 * Only the company's principal user (AUTH-05) gets through. Goes AFTER `authenticateJWT`,
 * `requireTenant` and `authorize(['admin'])`.
 *
 * `esPrincipal` is NOT in the JWT (only in `/me` and `login`, to draw the UI): it is read from the DB
 * on every request, scoped to the token's tenant, like `cargarActor` in `user.service`. Removing
 * someone's ownership therefore takes effect immediately. An inactive or deleted user does not pass either.
 */
export const requirePrincipal: RequestHandler = async (req, res, next) => {
  const tenantId = req.user?.tenantId;
  const userId = req.user?.sub;
  if (!tenantId || !userId) {
    res.status(403).json({ message: MESSAGE });
    return;
  }
  const doc = await findByIdScoped(User, tenantId, userId)
    .select('esPrincipal activo eliminado')
    .lean<{ esPrincipal?: boolean; activo?: boolean; eliminado?: boolean }>()
    .exec();
  if (!doc || doc.esPrincipal !== true || doc.activo === false || doc.eliminado === true) {
    res.status(403).json({ message: MESSAGE });
    return;
  }
  next();
};
