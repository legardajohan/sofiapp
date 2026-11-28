import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore.js';

/**
 * UI guard for billing (HU-BILL-02): the company's principal user only (AUTH-05). Goes INSIDE
 * `RequireRole`. The UI only hides; the backend decides (`requirePrincipal`).
 */
export function RequirePrincipal({ children }: { children: React.ReactNode }): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  return user?.esPrincipal === true ? <>{children}</> : <Navigate to="/" replace />;
}
