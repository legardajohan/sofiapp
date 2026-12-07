import type { RequestHandler } from 'express';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function isPublicPath(path: string): boolean {
  return (
    path === '/api/auth/login' ||
    path.startsWith('/api/auth/mobile/') ||
    path.startsWith('/api/webhooks/')
  );
}

/**
 * MOB-01 (ADR 0002 update): a Bearer request carries no ambient credential, so CSRF does not apply.
 * `authenticateJWT` then authenticates only with that Bearer, never with the cookie.
 */
function usesBearer(authorization: string | undefined): boolean {
  return authorization !== undefined && /^Bearer\s+\S+$/i.test(authorization);
}

export const csrfGuard: RequestHandler = (req, res, next) => {
  if (SAFE_METHODS.includes(req.method) || isPublicPath(req.path) || usesBearer(req.get('Authorization'))) {
    next();
    return;
  }

  const header = req.get('X-CSRF-Token');
  const cookie = req.cookies?.csrfToken as string | undefined;

  if (!header || !cookie || header !== cookie) {
    res.status(403).json({ message: 'CSRF token inválido.' });
    return;
  }

  next();
};
