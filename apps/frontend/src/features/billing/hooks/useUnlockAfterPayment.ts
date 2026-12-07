import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchMe } from '@/features/auth/api';
import { AUTH_KEYS } from '@/features/auth/hooks/useSession';
import { CHANNEL_STATUS_KEY, fetchChannelStatusOrNull } from '@/features/channels/hooks/useChannelStatus';
import { BILLING_KEYS } from './useBilling.js';
import { HOME_PATH, WHATSAPP_SETUP_PATH } from '../lib/subscription-gate.js';
import type { IAttemptStatus } from '../types/index.js';

/**
 * After an approved payment (without pendingReactivation): revalidates subscription and session
 * and, once unlocked, moves on without a reload: WhatsApp setup if there is no active channel,
 * home otherwise. Runs once per mount.
 */
export function useUnlockAfterPayment(attempt: IAttemptStatus | undefined): void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const started = useRef(false);
  const approved = attempt?.status === 'APROBADO' && !attempt.pendingReactivation;

  useEffect(() => {
    if (!approved || started.current) return;
    started.current = true;
    void (async (): Promise<void> => {
      try {
        await queryClient.invalidateQueries({ queryKey: BILLING_KEYS.subscription });
        const session = await queryClient.fetchQuery({ queryKey: AUTH_KEYS.me, queryFn: fetchMe, staleTime: 0 });
        if (session.subscriptionRequired) return;
        let target: string = HOME_PATH;
        try {
          const channel = await queryClient.fetchQuery({
            queryKey: CHANNEL_STATUS_KEY,
            queryFn: fetchChannelStatusOrNull,
            staleTime: 0,
          });
          if (!channel?.activo) target = WHATSAPP_SETUP_PATH;
        } catch {
          /* channel lookup failed: home is a safe destination */
        }
        toast.success('Tu plan ya está activo');
        navigate(target, { replace: true });
      } catch {
        // /auth/me failed: stay on the page (the next 402 or tab focus revalidates) but tell the user.
        toast.error('No pudimos actualizar tu sesión. Recarga la página.');
      }
    })();
  }, [approved, queryClient, navigate]);
}
