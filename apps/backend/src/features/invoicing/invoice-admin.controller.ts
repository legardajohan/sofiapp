import type { Request, Response } from 'express';
import {
  getInvoiceDetail,
  issueInvoiceManually,
  listPendingInvoices,
} from './invoice-admin.service.js';
import type { IInvoiceUploadedFiles, IssueInvoiceDTO } from './invoice.types.js';

// Superadmin controllers: `tenantId` comes from the route here (documented cross-tenant exception,
// docs/multi-tenancy.md §5.3); the services go back to `*Scoped` with it.

type MulterFiles = Record<string, Express.Multer.File[] | undefined>;

function pickFiles(raw: unknown): Partial<IInvoiceUploadedFiles> {
  const files = (raw ?? {}) as MulterFiles;
  const pdf = files['pdf']?.[0];
  const xml = files['xml']?.[0];
  return { ...(pdf ? { pdf } : {}), ...(xml ? { xml } : {}) };
}

export async function listPendingInvoicesController(req: Request, res: Response): Promise<void> {
  const { page, limit } = req.validatedQuery as unknown as { page: number; limit: number };
  res.json(await listPendingInvoices(page, limit));
}

export async function getInvoiceDetailController(req: Request, res: Response): Promise<void> {
  const { tenantId, invoiceId } = req.params as { tenantId: string; invoiceId: string };
  res.json(await getInvoiceDetail(tenantId, invoiceId));
}

export async function issueInvoiceController(req: Request, res: Response): Promise<void> {
  const { tenantId, invoiceId } = req.params as { tenantId: string; invoiceId: string };
  res.json(
    await issueInvoiceManually(
      tenantId,
      invoiceId,
      req.body as IssueInvoiceDTO,
      pickFiles(req.files),
      req.user!.sub,
    ),
  );
}
