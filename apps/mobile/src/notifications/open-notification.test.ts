import type { NotificationDTO } from '@sofiapp/shared/notifications';
import { notificationTarget } from './open-notification';

// MOB-10 criterion 6: a conversation opens; a deletion request opens Usuarios only for who manages them.
function notification(overrides: Partial<NotificationDTO>): NotificationDTO {
  return {
    id: 'n1',
    tipo: 'assignment',
    conversacionId: '64b7f0c2a1b2c3d4e5f60718',
    clienteResumen: 'Laura',
    actorId: null,
    actorNombre: 'Sofi',
    mensaje: 'Te asignaron una conversación',
    leidaAt: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

const admin = { rol: 'admin' as const, rolEmpresa: 'administrador' as const };
const asesor = { rol: 'admin' as const, rolEmpresa: 'asesor' as const };

describe('notificationTarget', () => {
  it('opens the conversation of an assignment or a handoff', () => {
    expect(notificationTarget(notification({}), asesor)).toBe('/conversations/64b7f0c2a1b2c3d4e5f60718');
    expect(notificationTarget(notification({ tipo: 'handoff' }), asesor)).toBe('/conversations/64b7f0c2a1b2c3d4e5f60718');
  });

  it('opens Usuarios for a deletion request only when the user manages users', () => {
    const request = notification({ tipo: 'account_deletion_request', conversacionId: null });
    expect(notificationTarget(request, admin)).toBe('/users');
    expect(notificationTarget(request, { rol: 'admin', rolEmpresa: 'coordinador' })).toBe('/users');
    expect(notificationTarget(request, asesor)).toBeNull();
  });

  it('goes nowhere without a conversation', () => {
    expect(notificationTarget(notification({ conversacionId: null }), asesor)).toBeNull();
  });
});
