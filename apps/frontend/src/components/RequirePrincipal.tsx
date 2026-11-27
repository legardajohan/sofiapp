import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore.js';

/**
 * Guard de UI de la facturación (HU-BILL-02): solo el usuario principal de la empresa (AUTH-05).
 * Va DENTRO de `RequireRole`. La UI oculta; quien decide es el backend (`requirePrincipal`).
 */
export function RequirePrincipal({ children }: { children: React.ReactNode }): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  return user?.esPrincipal === true ? <>{children}</> : <Navigate to="/" replace />;
}
