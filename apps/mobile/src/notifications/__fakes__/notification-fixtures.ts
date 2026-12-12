import type { Paginated } from '@sofiapp/shared/inbox';
import type { NotificationDTO } from '@sofiapp/shared/notifications';

export function notification(overrides: Partial<NotificationDTO> = {}): NotificationDTO {
  return {
    id: 'n1',
    tipo: 'assignment',
    conversacionId: '64b7f0c2a1b2c3d4e5f60718',
    clienteResumen: 'Laura Gómez',
    actorId: 'u2',
    actorNombre: 'Carlos',
    mensaje: 'Carlos te asignó una conversación',
    leidaAt: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export function notificationsPage(data: NotificationDTO[], page = 1, total = data.length, limit = 20): Paginated<NotificationDTO> {
  return { data, page, limit, total };
}
