import { Router, type Router as ExpressRouter } from 'express';
import { authenticateJWT } from '../../middlewares/authenticate-jwt.middleware.js';
import { authorize } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { asyncHandler } from '../../middlewares/async-handler.middleware.js';
import { uploadInvoiceFiles } from '../../middlewares/upload.middleware.js';
import {
  invoiceDetailSchema,
  issueInvoiceSchema,
  listPendingInvoicesSchema,
} from './invoice.validation.js';
import {
  getInvoiceDetailController,
  issueInvoiceController,
  listPendingInvoicesController,
} from './invoice-admin.controller.js';

const router: ExpressRouter = Router();

// Superadmin routes (cross-tenant): no `requireTenant`. The tenant comes from the route and the
// services go back to `*Scoped` with it (docs/multi-tenancy.md §5.3).
router.get(
  '/',
  authenticateJWT,
  authorize(['superadmin']),
  validate(listPendingInvoicesSchema),
  asyncHandler(listPendingInvoicesController),
);
router.get(
  '/:tenantId/:invoiceId',
  authenticateJWT,
  authorize(['superadmin']),
  validate(invoiceDetailSchema),
  asyncHandler(getInvoiceDetailController),
);
// Exception to the chain (same as `crearSubidaUnica`): multer goes between `authorize` and `validate`.
router.post(
  '/:tenantId/:invoiceId/issue',
  authenticateJWT,
  authorize(['superadmin']),
  uploadInvoiceFiles,
  validate(issueInvoiceSchema),
  asyncHandler(issueInvoiceController),
);

export default router;
