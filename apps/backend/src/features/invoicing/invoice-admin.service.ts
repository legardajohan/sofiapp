import type { Types } from 'mongoose';
import { getInvoiceProvider } from '../../integrations/invoicing/invoice-provider.factory.js';
import { buildInvoiceFileKey, getMediaStorage } from '../../integrations/storage/index.js';
import type { MediaKey } from '../../integrations/storage/index.js';
import { findByIdScoped, findOneAndUpdateScoped } from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { Tenant } from '../tenant/tenant.model.js';
import { assertInvoiceFile, INVOICE_FILE_RULES } from './invoice.files.js';
import { toAdminInvoiceListItem, toInvoiceDetail, type InvoiceLean } from './invoice.mappers.js';
import { Invoice } from './invoice.model.js';
import type {
  IAdminInvoiceDetail,
  IInvoiceUploadedFiles,
  InvoiceFileKind,
  IPaginatedAdminInvoices,
  IssueInvoiceDTO,
} from './invoice.types.js';

const ALREADY_ISSUED = 'La factura ya fue emitida.';
const NOT_FOUND = 'Factura no encontrada.';

async function getTenantName(tenantId: string): Promise<string> {
  const tenant = await Tenant.findById(tenantId).select('nombre').lean<{ nombre: string }>().exec();
  return tenant?.nombre ?? '—';
}

/**
 * Superadmin queue of `pending_issue` invoices across ALL tenants, oldest first.
 *
 * ONLY non-scoped read of the feature: a documented superadmin exception (docs/multi-tenancy.md
 * §5.3). The route is `authorize(['superadmin'])` without `requireTenant`. Minimal projection: never
 * tax id, email, phone or address. Detail and issue go back to `*Scoped` with the route `tenantId`.
 */
export async function listPendingInvoices(
  page: number,
  limit: number,
  now: Date = new Date(),
): Promise<IPaginatedAdminInvoices> {
  const filter = { status: 'pending_issue' } as const;
  const [docs, total] = await Promise.all([
    Invoice.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('tenantId createdAt totalAmount buyer.legalName')
      .lean<Pick<InvoiceLean, '_id' | 'tenantId' | 'createdAt' | 'totalAmount' | 'buyer'>[]>()
      .exec(),
    Invoice.countDocuments(filter).exec(),
  ]);

  const tenantIds = [...new Set(docs.map((d) => d.tenantId.toString()))];
  const tenants = tenantIds.length
    ? await Tenant.find({ _id: { $in: tenantIds } })
        .select('nombre')
        .lean<{ _id: Types.ObjectId; nombre: string }[]>()
        .exec()
    : [];
  const names = new Map(tenants.map((t) => [t._id.toString(), t.nombre]));

  return {
    data: docs.map((d) => toAdminInvoiceListItem(d, names.get(d.tenantId.toString()) ?? '—', now)),
    page,
    limit,
    total,
  };
}

export async function getInvoiceDetail(
  tenantId: string,
  invoiceId: string,
  now: Date = new Date(),
): Promise<IAdminInvoiceDetail> {
  const invoice = await findByIdScoped(Invoice, tenantId, invoiceId).lean<InvoiceLean>().exec();
  if (!invoice) throw new AppError(NOT_FOUND, 404);
  return toInvoiceDetail(invoice, await getTenantName(tenantId), now);
}

function isDuplicateKey(err: unknown): boolean {
  return (err as { code?: number } | null)?.code === 11000;
}

/** Best-effort removal of objects uploaded by an emission that did not win. */
async function removeUploaded(keys: readonly MediaKey[]): Promise<void> {
  const storage = getMediaStorage();
  await Promise.all(
    keys.map((key) =>
      storage.eliminar(key).catch(() => {
        logger.warn('billing: could not remove an orphan invoice file', { key: 'redacted' });
      }),
    ),
  );
}

async function uploadFile(
  tenantId: string,
  invoiceId: string,
  kind: InvoiceFileKind,
  file: Express.Multer.File,
  number: string,
): Promise<MediaKey> {
  const key = buildInvoiceFileKey(tenantId, invoiceId, kind);
  await getMediaStorage().guardar({
    key,
    contenido: file.buffer,
    mimeType: INVOICE_FILE_RULES[kind].mimeTypes[0] as string,
    nombreArchivo: `factura-${number}.${INVOICE_FILE_RULES[kind].ext}`,
  });
  return key;
}

/**
 * Registers a manually issued DIAN invoice: uploads PDF + XML (private) and flips the invoice to
 * `issued` with a conditional write. An issued invoice is immutable.
 */
export async function issueInvoiceManually(
  tenantId: string,
  invoiceId: string,
  dto: IssueInvoiceDTO,
  files: Partial<IInvoiceUploadedFiles>,
  actorId: string,
): Promise<IAdminInvoiceDetail> {
  if (!getInvoiceProvider().acceptsManualIssue) {
    throw new AppError('La emisión manual no está habilitada.', 409);
  }
  assertInvoiceFile('pdf', files.pdf);
  assertInvoiceFile('xml', files.xml);

  const existing = await findByIdScoped(Invoice, tenantId, invoiceId)
    .select('status')
    .lean<Pick<InvoiceLean, '_id' | 'status'>>()
    .exec();
  if (!existing) throw new AppError(NOT_FOUND, 404);
  if (existing.status === 'issued') throw new AppError(ALREADY_ISSUED, 409);

  const uploaded: MediaKey[] = [];
  let updated: InvoiceLean | null;
  try {
    uploaded.push(await uploadFile(tenantId, invoiceId, 'pdf', files.pdf as Express.Multer.File, dto.number));
    uploaded.push(await uploadFile(tenantId, invoiceId, 'xml', files.xml as Express.Multer.File, dto.number));

    updated = await findOneAndUpdateScoped(
      Invoice,
      tenantId,
      { _id: invoiceId, status: 'pending_issue' },
      {
        $set: {
          status: 'issued',
          number: dto.number,
          cufe: dto.cufe,
          pdfKey: uploaded[0],
          xmlKey: uploaded[1],
          issuedAt: new Date(),
          issuedBy: actorId,
        },
      },
      { new: true, lean: true },
    ).exec() as InvoiceLean | null;
  } catch (err) {
    await removeUploaded(uploaded);
    if (isDuplicateKey(err)) {
      throw new AppError('Ese número o CUFE ya está registrado en otra factura.', 409);
    }
    throw err;
  }

  if (!updated) {
    await removeUploaded(uploaded);
    throw new AppError(ALREADY_ISSUED, 409);
  }

  logger.info('billing: invoice issued', { tenantId, invoiceId, actorId });
  return toInvoiceDetail(updated, await getTenantName(tenantId), new Date());
}
