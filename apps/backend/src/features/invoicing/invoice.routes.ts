import { Router, type Router as ExpressRouter } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { requireTenant } from '../../middlewares/require-tenant.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { requirePrincipal } from '../../middlewares/require-principal.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { invoiceFileSchema } from './invoice.validation.js';
import { downloadInvoiceFileController } from './invoice.controller.js';

const router: ExpressRouter = Router();

// Same chain as `billing.routes.ts`: principal user only, exempt from `requireCurrentSubscription` (ADR 0025 §3: a suspended
// tenant must still be able to download what it already paid for). `authorize` goes before
// `requireTenant` so a superadmin (no tenant) gets 403 instead of 500.
const base = [authenticateJWT, authorize(['admin']), requireTenant, requirePrincipal] as const;

router.get(
  '/invoices/:invoiceId/files/:kind',
  ...base,
  validate(invoiceFileSchema),
  asyncHandler(downloadInvoiceFileController),
);

export default router;
