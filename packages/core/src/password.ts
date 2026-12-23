import { PASSWORD_MIN_LENGTH } from '@sofiapp/shared/auth';

export interface PasswordChangeInput {
  actual: string;
  nueva: string;
  confirmacion: string;
}

/** One error text per field, or `null` when the field is valid. */
export interface PasswordChangeErrors {
  actual: string | null;
  nueva: string | null;
  confirmacion: string | null;
}

/**
 * Form rules for changing one's own password (AUTH-05), the same on web and mobile (MOB-10 D9). The
 * API checks length and the current password again; these rules only spare a round trip.
 */
export function validatePasswordChange({ actual, nueva, confirmacion }: PasswordChangeInput): PasswordChangeErrors {
  return {
    actual: actual.length === 0 ? 'Escribe tu contraseña actual.' : null,
    nueva:
      nueva.length < PASSWORD_MIN_LENGTH
        ? `Usa al menos ${PASSWORD_MIN_LENGTH} caracteres.`
        : nueva === actual
          ? 'La contraseña nueva tiene que ser distinta de la actual.'
          : null,
    confirmacion: confirmacion !== nueva ? 'Las contraseñas no coinciden.' : null,
  };
}

/** `true` when no field has an error. */
export function isPasswordChangeValid(errors: PasswordChangeErrors): boolean {
  return errors.actual === null && errors.nueva === null && errors.confirmacion === null;
}
