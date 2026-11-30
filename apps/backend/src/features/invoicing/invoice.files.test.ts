import { describe, it, expect } from 'vitest';
import { AppError } from '../../utils/AppError.js';
import { assertInvoiceFile } from './invoice.files.js';

function file(content: Buffer | string, mimetype: string): Express.Multer.File {
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content);
  return { buffer, mimetype, size: buffer.length } as Express.Multer.File;
}

function statusOf(fn: () => void): number | null {
  try {
    fn();
    return null;
  } catch (err) {
    return err instanceof AppError ? err.statusCode : -1;
  }
}

describe('HU-BILL-07 — assertInvoiceFile', () => {
  it('accepts a valid PDF', () => {
    expect(statusOf(() => assertInvoiceFile('pdf', file('%PDF-1.7 x', 'application/pdf')))).toBeNull();
  });

  it('rejects a PDF with the right mime but other content (415)', () => {
    expect(statusOf(() => assertInvoiceFile('pdf', file('<html>', 'application/pdf')))).toBe(415);
  });

  it('accepts an XML with BOM and leading whitespace', () => {
    const buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('  \n<Invoice/>')]);
    expect(statusOf(() => assertInvoiceFile('xml', file(buf, 'text/xml')))).toBeNull();
  });

  it('rejects an XML with a text/plain mime (415)', () => {
    expect(statusOf(() => assertInvoiceFile('xml', file('<a/>', 'text/plain')))).toBe(415);
  });

  it('rejects an XML whose content is not markup (415)', () => {
    expect(statusOf(() => assertInvoiceFile('xml', file('hello', 'application/xml')))).toBe(415);
  });

  it('rejects a missing file (400)', () => {
    expect(statusOf(() => assertInvoiceFile('pdf', undefined))).toBe(400);
  });

  it('rejects a file over 5 MB (413)', () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1, 0x20);
    big.write('%PDF-');
    expect(statusOf(() => assertInvoiceFile('pdf', file(big, 'application/pdf')))).toBe(413);
  });
});
