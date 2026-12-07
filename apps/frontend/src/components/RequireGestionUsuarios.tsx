import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore.js';
import { canManageUsers } from '@sofiapp/core';

/**
 * Guard de UI de la gestión de usuarios (AUTH-03/AUTH-04). Va DENTRO de `RequireRole`: este solo
 * afina por rol de empresa. La UI oculta; quien decide es el backend (`authorizeRolEmpresa`).
 */
export function RequireGestionUsuarios({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  return canManageUsers(user) ? <>{children}</> : <Navigate to="/" replace />;
}
