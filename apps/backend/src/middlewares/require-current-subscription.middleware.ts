import type { RequestHandler } from 'express';
import { SUBSCRIPTION_REQUIRED_CODE } from '@sofiapp/shared';
import { AppError } from '../utils/AppError.js';
import { isTenantEnabled } from '../features/billing/tenant-enablement.service.js';

const MESSAGE = 'Tu empresa no tiene un plan activo.';

/**
 * ADR 0025 §3: goes right AFTER `requireTenant` (so before `authorize`: a blocked tenant gets 402,
 * never 403) on every tenant route except the closed exempt list. Tenant from the token only.
 */
export const requireCurrentSubscription: RequestHandler = async (req, _res, next) => {
  const tenantId = req.user!.tenantId!.toString();
  if (await isTenantEnabled(tenantId)) {
    next();
    return;
  }
  next(new AppError(MESSAGE, 402, { code: SUBSCRIPTION_REQUIRED_CODE }));
};
