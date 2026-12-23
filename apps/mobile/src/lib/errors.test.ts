import { createApiError } from '@sofiapp/api-client';
import { mobileErrorMessage, USAGE_LIMIT_MESSAGE } from './errors';

// MOB-08 criterion 9: the plan wording of the 429 never reaches the screen.
describe('mobileErrorMessage', () => {
  it('turns USAGE_LIMIT into the neutral text', () => {
    const error = createApiError(429, { message: 'Límite del plan alcanzado para "mensajesMes".', code: 'USAGE_LIMIT', metric: 'mensajesMes' });
    expect(mobileErrorMessage(error, 'x')).toBe(USAGE_LIMIT_MESSAGE);
    expect(USAGE_LIMIT_MESSAGE).toBe('Tu empresa alcanzó el límite de uso. Contacta al administrador.');
  });

  it('MOB-18: a seat limit says how to free a seat, never the plan', () => {
    const users = createApiError(429, { message: 'Límite del plan alcanzado para "usuarios".', code: 'USAGE_LIMIT', metric: 'usuarios' });
    const admins = createApiError(429, { message: 'Límite del plan alcanzado.', code: 'USAGE_LIMIT', metric: 'administradores' });
    expect(mobileErrorMessage(users, 'x')).toBe(
      'Llegaste al límite de usuarios activos. Desactiva o elimina a alguien para dar de alta a otra persona.',
    );
    expect(mobileErrorMessage(admins, 'x')).toContain('límite de administradores');
    expect(mobileErrorMessage(users, 'x').toLowerCase()).not.toContain('plan');
  });

  it('keeps the API message of any other error, and the fallback for unknown ones', () => {
    expect(mobileErrorMessage(createApiError(400, { message: 'Texto vacío.' }), 'x')).toBe('Texto vacío.');
    expect(mobileErrorMessage(new Error('boom'), 'Inténtalo de nuevo.')).toBe('Inténtalo de nuevo.');
  });
});
