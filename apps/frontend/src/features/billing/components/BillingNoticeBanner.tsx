import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CreditCard, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useSession } from '@/features/auth/hooks/useSession';
import { useSubscription } from '../hooks/useBilling.js';
import { daysRemainingText, formatDate } from '../lib/format.js';
import {
  dismissKey,
  getBillingNotice,
  isBillingRoute,
  readDismissed,
  writeDismissed,
  type BillingNotice,
} from '../lib/billing-notice.js';
import { PLANS_URL } from '../lib/subscription-gate.js';

function noticeText(notice: BillingNotice): string {
  const plan = notice.planName ? `Tu plan ${notice.planName}` : 'Tu plan';
  const until = notice.validUntil ? formatDate(notice.validUntil) : null;
  if (notice.kind === 'no-plan') return 'Aún no tienes un plan. Elige uno para seguir usando SofiApp.';
  if (notice.kind === 'expired') return until ? `${plan} venció el ${until}.` : `${plan} venció.`;
  const left = notice.daysRemaining !== null ? ` ${daysRemainingText(notice.daysRemaining)}.` : '';
  return `${plan} vence el ${until ?? 'pronto'}.${left}`;
}

/**
 * Thin, dismissible billing strip for the principal user (HU-BILL-09). Not a paywall: no overlay,
 * no focus capture. Dismissal is per tab (sessionStorage), per user and per notice kind.
 */
export function BillingNoticeBanner(): React.ReactElement | null {
  const user = useAuthStore((s) => s.user);
  const { pathname } = useLocation();
  const enabled = user?.rol === 'admin' && user.esPrincipal === true;
  const { data } = useSubscription({ enabled });
  const { data: session } = useSession();
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);

  // ADR 0025: while the tenant is locked the purchase flow is the whole screen; no strip on top.
  if (session?.subscriptionRequired) return null;
  if (!enabled || !user || isBillingRoute(pathname)) return null;
  const notice = getBillingNotice(data);
  if (!notice) return null;
  const key = dismissKey(user.sub, notice.kind);
  if (dismissed === key) return null;

  const Icon = notice.kind === 'expiring' ? TriangleAlert : CreditCard;
  const dismiss = (): void => {
    writeDismissed(key);
    setDismissed(key);
  };

  return (
    <section
      aria-label="Aviso de facturación"
      className={cn(
        'flex shrink-0 flex-col gap-2 border-b bg-muted px-4 py-2 text-sm text-foreground sm:flex-row sm:items-center sm:gap-3',
        'animate-in fade-in slide-in-from-top-1 duration-200 ease-out motion-reduce:animate-none',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <Icon
          aria-hidden="true"
          className={cn('mt-0.5 size-4 shrink-0', notice.kind === 'expiring' ? 'text-warning' : 'text-muted-foreground')}
        />
        <p className="min-w-0">{noticeText(notice)}</p>
      </div>
      <div className="flex items-center gap-1 self-end sm:self-auto">
        <Button asChild size="sm">
          <Link to={PLANS_URL}>Ver planes</Link>
        </Button>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Ocultar aviso" onClick={dismiss}>
          <X aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </section>
  );
}
