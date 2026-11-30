import type { Request, Response } from 'express';
import { getInvoiceFileAccess } from './invoice.service.js';
import type { InvoiceFileKind } from './invoice.types.js';

export async function downloadInvoiceFileController(req: Request, res: Response): Promise<void> {
  const tenantId = req.user!.tenantId!.toString();
  const { invoiceId, kind } = req.params as { invoiceId: string; kind: InvoiceFileKind };
  const access = await getInvoiceFileAccess(tenantId, invoiceId, kind);

  if (access.mode === 'redirect') {
    res.redirect(302, access.url);
    return;
  }
  res.setHeader('Content-Type', access.mimeType);
  res.setHeader('Content-Length', String(access.sizeBytes));
  res.setHeader('Content-Disposition', `attachment; filename="${access.fileName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // `private`: a shared proxy must never cache one tenant's invoice for another.
  res.setHeader('Cache-Control', 'private, no-store');
  access.stream.pipe(res);
}
