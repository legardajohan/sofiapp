import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { setSubscriptionRequiredHandler } from '@/api/subscription-required';
import { useAuthStore } from '@/stores/authStore';
import { AUTH_KEYS } from '@/features/auth/hooks/useSession';
import { BILLING_KEYS } from './useBilling.js';

/**
 * Mounted once in AppLayout: a 402 SUBSCRIPTION_REQUIRED revalidates the session (and, for the
 * principal, the subscription). It never logs out. Unregisters on unmount.
 */
export function useSubscriptionRequiredSignal(): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    setSubscriptionRequiredHandler(() => {
      void queryClient.invalidateQueries({ queryKey: AUTH_KEYS.me });
      if (useAuthStore.getState().user?.esPrincipal === true) {
        void queryClient.invalidateQueries({ queryKey: BILLING_KEYS.subscription });
      }
    });
    return () => setSubscriptionRequiredHandler(null);
  }, [queryClient]);
}
