import { Outlet } from 'react-router-dom';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { Loading } from '@/components/Loading';
import { RequireCurrentSubscription } from '@/components/RequireCurrentSubscription';
import { useNotificationsRealtime } from '@/features/notifications/hooks/useNotificationsRealtime';
import { useActivityHeartbeat } from '@/features/activity/hooks/useActivityHeartbeat';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/sonner';
import { useOrganizadorRealtime } from '@/features/organizador/hooks/useOrganizadorRealtime';
import { RecordatoriosStack } from '@/features/organizador/components/RecordatoriosStack';
import { GestionPendienteDialogs } from '@/features/organizador/components/GestionPendienteDialogs';
import { BillingNoticeBanner } from '@/features/billing/components/BillingNoticeBanner';
import { SubscriptionRequiredScreen } from '@/features/billing/components/SubscriptionRequiredScreen';
import { useSubscriptionGate } from '@/features/billing/hooks/useSubscriptionGate';
import { useSubscriptionRequiredSignal } from '@/features/billing/hooks/useSubscriptionRequiredSignal';

/**
 * Session-level hooks. Not mounted while the tenant is locked: every endpoint behind them answers
 * 402 (ADR 0025), so mounting them would fire requests in a loop.
 */
function SessionEffects(): null {
  // Owner of the Socket.IO connection at session level (HU-NOTIF-01): mounted here, not in `/inbox`,
  // so notifications arrive from any screen.
  useNotificationsRealtime();
  // Advisor active time (HU-REP-06): once per session, for the same reason.
  useActivityHeartbeat();
  // Organizador reminders (HU-PDF-02): same session socket.
  useOrganizadorRealtime();
  return null;
}

/** Same tree for locked and open so the Toaster survives the unlock (the "plan active" toast). */
function AppShell({ locked }: { locked: boolean }): React.ReactElement {
  return (
    <SidebarProvider>
      {!locked && <SessionEffects />}
      <AppSidebar locked={locked} />
      {/* `min-w-0` permite que el contenedor encoja: sin él, una tabla ancha no hace scroll
          interno y se sobrepone al sidebar (regla de min-width de flexbox). */}
      <SidebarInset className="min-w-0">
        {/* Solo mobile (< md, el mismo corte que `useIsMobile`): ahí el sidebar es un Sheet y su botón
            de colapso interno no se alcanza, así que este trigger es la única forma de abrirlo. En
            escritorio el sidebar ya trae su propio botón de colapso/expansión. */}
        <header className="flex h-14 shrink-0 items-center border-b px-4 md:hidden">
          <SidebarTrigger />
        </header>
        {/* Billing strip for the principal user (HU-BILL-09): outside <main> so it never scrolls. */}
        {!locked && <BillingNoticeBanner />}
        <main className="min-w-0 flex-1 overflow-auto p-6">
          {locked ? (
            <RequireCurrentSubscription>
              <Outlet />
            </RequireCurrentSubscription>
          ) : (
            <Outlet />
          )}
        </main>
      </SidebarInset>
      {!locked && <RecordatoriosStack />}
      {!locked && <GestionPendienteDialogs />}
      <Toaster />
    </SidebarProvider>
  );
}

export function AppLayout(): React.ReactElement {
  // A 402 SUBSCRIPTION_REQUIRED anywhere revalidates the session, also while locked.
  useSubscriptionRequiredSignal();
  const gate = useSubscriptionGate();

  if (gate === 'loading') return <Loading />;
  if (gate === 'locked-member') return <SubscriptionRequiredScreen />;
  return <AppShell locked={gate === 'locked-principal'} />;
}
