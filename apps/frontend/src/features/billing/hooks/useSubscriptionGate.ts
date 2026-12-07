import { useAuthStore } from '@/stores/authStore';
import { useSession } from '@/features/auth/hooks/useSession';
import { resolveSubscriptionGate, type SubscriptionGate } from '../lib/subscription-gate.js';

export function useSubscriptionGate(): SubscriptionGate {
  const user = useAuthStore((s) => s.user);
  const { data, isError } = useSession();
  return resolveSubscriptionGate({
    rol: user?.rol ?? 'superadmin',
    esPrincipal: user?.esPrincipal === true,
    session: data,
    sessionFailed: isError,
  });
}
