import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { LoginPage } from './features/auth/LoginPage.js';
import { LoginView } from './features/auth/index.js';
import { RequireRole } from './components/RequireRole.js';
import { RequireReportes } from './components/RequireReportes.js';
import { RequireGestionUsuarios } from './components/RequireGestionUsuarios.js';
import { RequireConfiguracion } from './components/RequireConfiguracion.js';
import { RequirePrincipal } from './components/RequirePrincipal.js';
import { RequireAuth } from './components/RequireAuth.js';
import { AuthBootstrap } from './components/AuthBootstrap.js';
import { PublicOnly } from './components/PublicOnly.js';
import { Loading } from './components/Loading.js';
import { AppLayout } from './components/layout/AppLayout.js';

// HU-REP-01: arrastra recharts, así que no entra al bundle inicial.
const AdvisorReportPage = lazy(() =>
  import('./features/reports/pages/AdvisorReportPage.js').then((m) => ({ default: m.AdvisorReportPage })),
);
// HU-REP-02: mismo motivo, comparte el chunk de recharts con el reporte por asesor.
const HandoffRatePage = lazy(() =>
  import('./features/reports/pages/HandoffRatePage.js').then((m) => ({ default: m.HandoffRatePage })),
);
// HU-REP-03: idem.
const TopProductsPage = lazy(() =>
  import('./features/reports/pages/TopProductsPage.js').then((m) => ({ default: m.TopProductsPage })),
);
// HU-REP-04: idem.
const PeakHoursPage = lazy(() =>
  import('./features/reports/pages/PeakHoursPage.js').then((m) => ({ default: m.PeakHoursPage })),
);
const ChannelConfigPage = lazy(() =>
  import('./features/channels/index.js').then((m) => ({ default: m.ChannelConfigPage })),
);

const KnowledgeBasePage = lazy(() =>
  import('./features/knowledge-base/index.js').then((m) => ({ default: m.KnowledgeBasePage })),
);

const KnowledgeFaqsPage = lazy(() =>
  import('./features/knowledge-base/index.js').then((m) => ({ default: m.KnowledgeFaqsPage })),
);

const TemplatesPage = lazy(() =>
  import('./features/whatsapp-templates/index.js').then((m) => ({ default: m.TemplatesPage })),
);

const AiContextPage = lazy(() =>
  import('./features/ai-context/index.js').then((m) => ({ default: m.AiContextPage })),
);

const AssistantConfigPage = lazy(() =>
  import('./features/ai-assistant/index.js').then((m) => ({ default: m.AssistantConfigPage })),
);

// HU-IA-08: chat de prueba del asistente.
const AssistantTestPage = lazy(() =>
  import('./features/assistant-sandbox/index.js').then((m) => ({ default: m.AssistantTestPage })),

);
const SendWindowPage = lazy(() =>
  import('./features/send-window/index.js').then((m) => ({ default: m.SendWindowPage })),

);
const HandoffSettingsPage = lazy(() =>
  import('./features/handoff/index.js').then((m) => ({ default: m.HandoffSettingsPage })),
);
const MessageReportsPage = lazy(() =>
  import('./features/message-reports/index.js').then((m) => ({ default: m.MessageReportsPage })),
);

const InboxPage = lazy(() =>
  import('./features/inbox/index.js').then((m) => ({ default: m.InboxPage })),
);

const LeadsPage = lazy(() =>
  import('./features/leads/index.js').then((m) => ({ default: m.LeadsPage })),
);

const TagsPage = lazy(() =>
  import('./features/tags/index.js').then((m) => ({ default: m.TagsPage })),
);

const UsersPage = lazy(() =>
  import('./features/users/index.js').then((m) => ({ default: m.UsersPage })),
);

const EstadosPage = lazy(() =>
  import('./features/estados/index.js').then((m) => ({ default: m.EstadosPage })),
);

const OrganizadorPage = lazy(() =>
  import('./features/organizador/index.js').then((m) => ({ default: m.OrganizadorPage })),
);

const CampaignsPage = lazy(() =>
  import('./features/campaigns/index.js').then((m) => ({ default: m.CampaignsPage })),
);

const CampaignDetailPage = lazy(() =>
  import('./features/campaigns/index.js').then((m) => ({ default: m.CampaignDetailPage })),
);

const FlowsPage = lazy(() =>
  import('./features/flows/index.js').then((m) => ({ default: m.FlowsPage })),
);

const FlowEditorPage = lazy(() =>
  import('./features/flows/index.js').then((m) => ({ default: m.FlowEditorPage })),
);

// HU-BILL-02: the payment screens (widget, fiscal form) stay out of the initial bundle.
const BillingPage = lazy(() =>
  import('./features/billing/index.js').then((m) => ({ default: m.BillingPage })),
);
const BillingReturnPage = lazy(() =>
  import('./features/billing/index.js').then((m) => ({ default: m.BillingReturnPage })),
);

const AdminRoutes = lazy(() =>
  import('./routes/AdminRoutes.js').then((m) => ({ default: m.default })),
);

export const router = createBrowserRouter([
  {
    element: (
      <>
        <LoginView />
        <AuthBootstrap />
      </>
    ),
    children: [
      {
        path: '/login',
        element: (
          <PublicOnly>
            <LoginPage />
          </PublicOnly>
        ),
      },
      {
        element: (
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        ),
        children: [
          {
            path: '/settings/channels/whatsapp',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <ChannelConfigPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/knowledge',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <KnowledgeBasePage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/knowledge/faqs',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <KnowledgeFaqsPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/templates',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <TemplatesPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/knowledge/context',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <AiContextPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/assistant',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <AssistantConfigPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/assistant/test',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <AssistantTestPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/send-hours',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <SendWindowPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/assistant/reports',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <MessageReportsPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/assistant/handoff',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <HandoffSettingsPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/billing',
            element: (
              <RequireRole roles={['admin']}>
                <RequirePrincipal>
                  <Suspense fallback={<Loading />}>
                    <BillingPage />
                  </Suspense>
                </RequirePrincipal>
              </RequireRole>
            ),
          },
          {
            path: '/settings/billing/return',
            element: (
              <RequireRole roles={['admin']}>
                <RequirePrincipal>
                  <Suspense fallback={<Loading />}>
                    <BillingReturnPage />
                  </Suspense>
                </RequirePrincipal>
              </RequireRole>
            ),
          },
          {
            path: '/inbox',
            element: (
              <RequireRole roles={['admin']}>
                <Suspense fallback={<Loading />}>
                  <InboxPage />
                </Suspense>
              </RequireRole>
            ),
          },
          {
            path: '/reports/advisors',
            element: (
              <RequireRole roles={['admin']}>
                <RequireReportes>
                  <Suspense fallback={<Loading />}>
                    <AdvisorReportPage />
                  </Suspense>
                </RequireReportes>
              </RequireRole>
            ),
          },
          {
            path: '/reports/handoff-rate',
            element: (
              <RequireRole roles={['admin']}>
                <RequireReportes>
                  <Suspense fallback={<Loading />}>
                    <HandoffRatePage />
                  </Suspense>
                </RequireReportes>
              </RequireRole>
            ),
          },
          {
            path: '/reports/top-products',
            element: (
              <RequireRole roles={['admin']}>
                <RequireReportes>
                  <Suspense fallback={<Loading />}>
                    <TopProductsPage />
                  </Suspense>
                </RequireReportes>
              </RequireRole>
            ),
          },
          {
            path: '/reports/peak-hours',
            element: (
              <RequireRole roles={['admin']}>
                <RequireReportes>
                  <Suspense fallback={<Loading />}>
                    <PeakHoursPage />
                  </Suspense>
                </RequireReportes>
              </RequireRole>
            ),
          },
          {
            path: '/leads',
            element: (
              <RequireRole roles={['admin']}>
                <Suspense fallback={<Loading />}>
                  <LeadsPage />
                </Suspense>
              </RequireRole>
            ),
          },
          {
            path: '/etapas',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <EstadosPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/settings/users',
            element: (
              <RequireRole roles={['admin']}>
                <RequireGestionUsuarios>
                  <Suspense fallback={<Loading />}>
                    <UsersPage />
                  </Suspense>
                </RequireGestionUsuarios>
              </RequireRole>
            ),
          },
          {
            path: '/organizador',
            element: (
              <RequireRole roles={['admin']}>
                <Suspense fallback={<Loading />}>
                  <OrganizadorPage />
                </Suspense>
              </RequireRole>
            ),
          },
          {
            path: '/etiquetas',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <TagsPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/campanas',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <CampaignsPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/campanas/:id',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <CampaignDetailPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/flows',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <FlowsPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/flows/:id',
            element: (
              <RequireRole roles={['admin']}>
                <RequireConfiguracion>
                  <Suspense fallback={<Loading />}>
                    <FlowEditorPage />
                  </Suspense>
                </RequireConfiguracion>
              </RequireRole>
            ),
          },
          {
            path: '/admin/*',
            element: (
              <Suspense fallback={<Loading />}>
                <AdminRoutes />
              </Suspense>
            ),
          },
          {
            path: '*',
            element: <div className="p-8 text-sm text-gray-500">Página no encontrada</div>,
          },
        ],
      },
    ],
  },
]);
