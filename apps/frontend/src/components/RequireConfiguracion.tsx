import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore.js';
import { canConfigure } from '@sofiapp/core';

/**
 * Guard de UI de la configuración de la empresa y de las campañas (AUTH-04, ADR 0017): solo el
 * Administrador. Va DENTRO de `RequireRole`. La UI oculta; quien decide es el backend
 * (`authorizeRolEmpresa(SETTINGS_ROLES)`).
 */
export function RequireConfiguracion({ children }: { children: React.ReactNode }): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  return canConfigure(user) ? <>{children}</> : <Navigate to="/" replace />;
}
