import { describe, expect, it } from 'vitest';
import { fileFormatLabel, formatDuration, formatFileSize, hasFile, linkDomain } from './media.js';

describe('formatFileSize', () => {
  it('keeps bytes below 1 KB and one decimal only below 10', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(1.4 * 1024 * 1024)).toBe('1.4 MB');
    expect(formatFileSize(13.7 * 1024 * 1024)).toBe('14 MB');
  });
});

describe('formatDuration', () => {
  it('formats m:ss like WhatsApp', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(7.9)).toBe('0:07');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(600)).toBe('10:00');
  });

  it('shows 0:00 for non-finite or negative values', () => {
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('0:00');
    expect(formatDuration(Number.NaN)).toBe('0:00');
    expect(formatDuration(-3)).toBe('0:00');
  });
});

describe('fileFormatLabel', () => {
  it('prefers a short extension, then the MIME type', () => {
    expect(fileFormatLabel('application/pdf', 'cotizacion.pdf')).toBe('PDF');
    expect(fileFormatLabel('application/pdf', 'sin-extension')).toBe('PDF');
    expect(fileFormatLabel('application/octet-stream', null)).toBe('Archivo');
    expect(fileFormatLabel('text/csv', 'datos.backup2024')).toBe('CSV');
  });
});

describe('hasFile', () => {
  it('is true for the types rendered with a file', () => {
    expect(hasFile('imagen')).toBe(true);
    expect(hasFile('sticker')).toBe(true);
    expect(hasFile('texto')).toBe(false);
    expect(hasFile('enlace')).toBe(false);
  });
});

describe('linkDomain', () => {
  it('returns the host without www', () => {
    expect(linkDomain('https://www.ejemplo.com/ruta?x=1')).toBe('ejemplo.com');
    expect(linkDomain('http://user@sub.dominio.co:8080/a')).toBe('sub.dominio.co');
  });

  it('returns null when it is not a URL', () => {
    expect(linkDomain('no es una url')).toBeNull();
    expect(linkDomain('')).toBeNull();
  });
});
