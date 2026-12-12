import { describe, expect, it } from 'vitest';
import { isPasswordChangeValid, validatePasswordChange } from './password.js';

describe('validatePasswordChange', () => {
  it('accepts a valid change', () => {
    const errors = validatePasswordChange({ actual: 'old-pass', nueva: 'new-pass-1', confirmacion: 'new-pass-1' });
    expect(errors).toEqual({ actual: null, nueva: null, confirmacion: null });
    expect(isPasswordChangeValid(errors)).toBe(true);
  });
  it('requires the current password', () => {
    expect(validatePasswordChange({ actual: '', nueva: 'new-pass-1', confirmacion: 'new-pass-1' }).actual).toBe(
      'Escribe tu contraseña actual.',
    );
  });
  it('requires the minimum length', () => {
    expect(validatePasswordChange({ actual: 'old-pass', nueva: 'short', confirmacion: 'short' }).nueva).toBe(
      'Usa al menos 8 caracteres.',
    );
  });
  it('rejects a new password equal to the current one', () => {
    expect(validatePasswordChange({ actual: 'same-pass', nueva: 'same-pass', confirmacion: 'same-pass' }).nueva).toBe(
      'La contraseña nueva tiene que ser distinta de la actual.',
    );
  });
  it('requires a matching confirmation', () => {
    const errors = validatePasswordChange({ actual: 'old-pass', nueva: 'new-pass-1', confirmacion: 'new-pass-2' });
    expect(errors.confirmacion).toBe('Las contraseñas no coinciden.');
    expect(isPasswordChangeValid(errors)).toBe(false);
  });
});
