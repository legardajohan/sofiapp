import { describe, expect, it } from 'vitest';
import { classifyFile, validateFile } from './file-validation.js';

const MB = 1024 * 1024;

describe('classifyFile', () => {
  it('maps accepted MIME types to their kind, ignoring case and parameters', () => {
    expect(classifyFile({ type: 'image/JPEG' })).toBe('image');
    expect(classifyFile({ type: 'video/mp4' })).toBe('video');
    expect(classifyFile({ type: 'text/csv; charset=utf-8' })).toBe('document');
  });

  it('returns null for what WhatsApp does not take from the composer', () => {
    expect(classifyFile({ type: 'image/svg+xml' })).toBeNull();
    expect(classifyFile({ type: '' })).toBeNull();
  });
});

describe('validateFile', () => {
  it('accepts a file within its limit', () => {
    expect(validateFile({ type: 'image/png', size: 5 * MB })).toEqual({ ok: true, kind: 'image' });
  });

  it('rejects an oversized file with both sizes in the reason', () => {
    const result = validateFile({ type: 'video/mp4', size: 18 * MB });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/^El archivo pesa .+ y el máximo es .+\.$/);
  });

  it('rejects an unknown type with what to send instead', () => {
    const result = validateFile({ type: 'application/zip', size: 10 });
    expect(result).toEqual({
      ok: false,
      reason: 'WhatsApp no admite ese tipo de archivo. Envía una imagen, un video o un documento.',
    });
  });
});
