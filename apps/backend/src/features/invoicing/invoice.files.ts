import { AppError } from '../../utils/AppError.js';
import { INVOICE_MAX_FILE_BYTES, type InvoiceFileKind } from './invoice.types.js';

export const INVOICE_FILE_RULES: Record<
  InvoiceFileKind,
  { mimeTypes: readonly string[]; ext: string; label: string }
> = {
  pdf: { mimeTypes: ['application/pdf'], ext: 'pdf', label: 'PDF' },
  xml: { mimeTypes: ['application/xml', 'text/xml'], ext: 'xml', label: 'XML' },
};

const PDF_MAGIC = '%PDF-';
const UTF8_BOM = [0xef, 0xbb, 0xbf] as const;
const WHITESPACE = new Set([0x20, 0x09, 0x0a, 0x0d]);

function startsWithPdfMagic(buffer: Buffer): boolean {
  return buffer.subarray(0, PDF_MAGIC.length).toString('latin1') === PDF_MAGIC;
}

/** After an optional UTF-8 BOM and leading whitespace, an XML document starts with `<`. */
function startsWithXmlMarkup(buffer: Buffer): boolean {
  let i = UTF8_BOM.every((b, idx) => buffer[idx] === b) ? UTF8_BOM.length : 0;
  while (i < buffer.length && WHITESPACE.has(buffer[i] as number)) i += 1;
  return buffer[i] === 0x3c;
}

/**
 * Validates an uploaded invoice file by CONTENT (magic bytes), not by name or extension. The XML is
 * never parsed (no XXE surface): the DIAN already validated it.
 */
export function assertInvoiceFile(
  kind: InvoiceFileKind,
  file: Express.Multer.File | undefined,
): void {
  const rule = INVOICE_FILE_RULES[kind];
  if (!file) throw new AppError(`Falta el archivo ${rule.label}.`, 400);
  if (file.size > INVOICE_MAX_FILE_BYTES || file.buffer.length > INVOICE_MAX_FILE_BYTES) {
    throw new AppError('El archivo supera el tamaño permitido.', 413);
  }
  const mimeOk = rule.mimeTypes.includes(file.mimetype.toLowerCase());
  const contentOk =
    kind === 'pdf' ? startsWithPdfMagic(file.buffer) : startsWithXmlMarkup(file.buffer);
  if (!mimeOk || !contentOk) throw new AppError(`El archivo ${rule.label} no es válido.`, 415);
}
