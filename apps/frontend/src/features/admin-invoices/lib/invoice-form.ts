/** Client-side mirror of the backend rules (HU-BILL-07). The backend re-validates everything. */

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const CUFE_LENGTH = 96;

export type InvoiceFileField = 'pdf' | 'xml';

const FILE_RULES: Record<InvoiceFileField, { mimes: readonly string[]; ext: string; label: string }> = {
  pdf: { mimes: ['application/pdf'], ext: '.pdf', label: 'PDF' },
  xml: { mimes: ['application/xml', 'text/xml'], ext: '.xml', label: 'XML' },
};

/** Spaces out, upper case: what the backend stores. */
export function normalizeNumber(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

export function normalizeCufe(value: string): string {
  return value.trim().toLowerCase();
}

export function validateNumber(value: string): string | null {
  const n = normalizeNumber(value);
  if (n === '') return 'Escribe el número de la factura.';
  return /^[A-Z0-9-]{1,20}$/.test(n) ? null : 'Usa letras, números y guiones (máximo 20).';
}

export function validateCufe(value: string): string | null {
  const c = normalizeCufe(value);
  if (c === '') return 'Pega el CUFE de la factura.';
  return /^[a-f0-9]{96}$/.test(c) ? null : `El CUFE debe tener ${CUFE_LENGTH} caracteres hexadecimales.`;
}

export function validateFile(field: InvoiceFileField, file: File | null): string | null {
  if (!file) return `Adjunta el archivo ${FILE_RULES[field].label}.`;
  const rule = FILE_RULES[field];
  const byName = file.name.toLowerCase().endsWith(rule.ext);
  // Browsers may report an empty type for .xml; the extension is the client-side fallback.
  const byType = file.type === '' || rule.mimes.includes(file.type);
  if (!byName || !byType) return `El archivo debe ser un ${rule.label}.`;
  if (file.size > MAX_FILE_BYTES) return `Pesa más de 5 MB. Comprime el ${rule.label} e inténtalo de nuevo.`;
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
