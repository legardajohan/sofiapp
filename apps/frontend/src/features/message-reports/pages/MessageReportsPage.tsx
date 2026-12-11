import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Flag, Loader2, MessageSquare, Sparkles } from 'lucide-react';
import type { MessageReportDTO, MessageReportStatusDTO } from '@sofiapp/shared/inbox';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { MESSAGE_REPORTS_PAGE_SIZE } from '../api.js';
import { useMessageReports, useReviewMessageReport } from '../hooks/useMessageReports.js';

// MOB-07: what the team flagged in Sofi's answers (Google Play asks for a way to report AI content).
// The company reviews each report here and opens the conversation to see it in context.

const REASON_LABEL: Record<MessageReportDTO['reason'], string> = {
  offensive: 'Ofensivo',
  incorrect: 'Incorrecto',
};

const REASON_STYLE: Record<MessageReportDTO['reason'], string> = {
  offensive: 'bg-destructive-subtle text-destructive',
  incorrect: 'bg-warning-subtle text-warning-foreground',
};

const dateFormat = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

function LoadingList(): React.ReactElement {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando los reportes">
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}

function EmptyState({ status }: { status: MessageReportStatusDTO }): React.ReactElement {
  return (
    <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
      <Flag className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-foreground">
        {status === 'open' ? 'No hay reportes pendientes' : 'Todavía no has revisado reportes'}
      </p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-secondary-foreground">
        {status === 'open'
          ? 'Cuando alguien del equipo marque una respuesta de Sofi como ofensiva o incorrecta desde la app, aparecerá aquí.'
          : 'Los reportes que marques como revisados quedan aquí, con quién los revisó y cuándo.'}
      </p>
    </div>
  );
}

function ReportRow({ report }: { report: MessageReportDTO }): React.ReactElement {
  const review = useReviewMessageReport();
  const reviewing = review.isPending && review.variables === report.id;

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-6">
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', REASON_STYLE[report.reason])}>
            {REASON_LABEL[report.reason]}
          </span>
          <span className="font-medium text-foreground">{report.contactName ?? 'Contacto sin nombre'}</span>
          <span className="text-muted-foreground">{formatDate(report.createdAt)}</span>
        </div>

        <blockquote className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-foreground">
          <p className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <Sparkles className="size-3" aria-hidden="true" />
            Sofi respondió
          </p>
          {report.messageText ? (
            <p className="line-clamp-4 whitespace-pre-wrap break-words">{report.messageText}</p>
          ) : (
            <p className="italic text-muted-foreground">El mensaje ya no está disponible.</p>
          )}
        </blockquote>

        {report.comment && (
          <p className="text-sm text-secondary-foreground">
            <span className="text-foreground">{report.reportedBy.nombre ?? 'Alguien del equipo'}:</span>{' '}
            {report.comment}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {report.status === 'reviewed' && report.reviewedAt
            ? `Revisado por ${report.reviewedBy?.nombre ?? 'alguien del equipo'} el ${formatDate(report.reviewedAt)}`
            : `Reportado por ${report.reportedBy.nombre ?? 'alguien del equipo'}`}
        </p>
      </div>

      <div className="flex shrink-0 gap-2 sm:flex-col sm:items-stretch">
        <Button asChild variant="outline" size="sm">
          <Link to={`/inbox?conversacion=${encodeURIComponent(report.clienteId)}`}>
            <MessageSquare aria-hidden="true" />
            Abrir conversación
          </Link>
        </Button>
        {report.status === 'open' && (
          <Button
            size="sm"
            onClick={() => review.mutate(report.id)}
            disabled={reviewing}
            className="transition-transform duration-150 active:scale-[0.97]"
          >
            {reviewing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
            Marcar como revisado
          </Button>
        )}
      </div>
    </li>
  );
}

export function MessageReportsPage(): React.ReactElement {
  const [status, setStatus] = useState<MessageReportStatusDTO>('open');
  const [page, setPage] = useState(1);
  const { data, isPending, isError, refetch, isPlaceholderData } = useMessageReports(status, page);
  const pages = data ? Math.max(1, Math.ceil(data.total / MESSAGE_REPORTS_PAGE_SIZE)) : 1;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary">
          <Flag className="size-5 text-primary-foreground" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Reportes de respuestas</h1>
          <p className="mt-0.5 text-sm text-secondary-foreground">
            Respuestas de Sofi que tu equipo marcó como ofensivas o incorrectas. Revísalas para ajustar
            el comportamiento o la base de conocimiento del asistente.
          </p>
        </div>
      </header>

      <Tabs
        value={status}
        onValueChange={(value) => {
          setStatus(value as MessageReportStatusDTO);
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="open">Pendientes</TabsTrigger>
          <TabsTrigger value="reviewed">Revisados</TabsTrigger>
        </TabsList>
      </Tabs>

      {isPending && <LoadingList />}

      {isError && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-card">
          <p className="text-sm text-foreground">No se pudieron cargar los reportes.</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Reintentar
          </button>
        </div>
      )}

      {data && data.data.length === 0 && <EmptyState status={status} />}

      {data && data.data.length > 0 && (
        <>
          <ul
            className={cn(
              'divide-y divide-border rounded-xl border border-border bg-card shadow-card transition-opacity duration-150',
              isPlaceholderData && 'opacity-60',
            )}
            aria-label={status === 'open' ? 'Reportes pendientes' : 'Reportes revisados'}
          >
            {data.data.map((report) => (
              <ReportRow key={report.id} report={report} />
            ))}
          </ul>

          {pages > 1 && (
            <nav className="flex items-center justify-between text-sm" aria-label="Paginación de reportes">
              <span className="text-secondary-foreground">
                Página {page} de {pages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Anterior
                </Button>
                <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  Siguiente
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
