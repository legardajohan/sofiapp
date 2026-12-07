import { Navigate, useLocation } from 'react-router-dom';
import { PLANS_URL } from '@/features/billing/lib/subscription-gate';
import { isBillingRoute } from '@/features/billing/lib/billing-notice';

/**
 * ADR 0025 §6: inside the locked shell only billing routes render; anything else goes to the
 * purchase modal. The UI only presents: the backend answers 402 anyway.
 */
export function RequireCurrentSubscription({ children }: { children: React.ReactNode }): React.ReactElement {
  const { pathname } = useLocation();
  return isBillingRoute(pathname) ? <>{children}</> : <Navigate to={PLANS_URL} replace />;
}
