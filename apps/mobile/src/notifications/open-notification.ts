import type { Href } from 'expo-router';
import { canManageUsers } from '@sofiapp/core';
import type { CompanyRole, UserRole } from '@sofiapp/shared/auth';
import type { NotificationDTO } from '@sofiapp/shared/notifications';

type RoleUser = { rol: UserRole; rolEmpresa?: CompanyRole } | null;

/**
 * Where a tapped notification goes (MOB-10 D5): its conversation, or Usuarios for an account deletion
 * request when the user may manage users. Anything else stays on the list (it is only marked read).
 */
export function notificationTarget(notification: NotificationDTO, user: RoleUser): Href | null {
  if (notification.tipo === 'account_deletion_request') return canManageUsers(user) ? '/users' : null;
  return notification.conversacionId ? `/conversations/${notification.conversacionId}` : null;
}
