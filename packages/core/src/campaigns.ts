// MOB-16: campaign follow-up logic, the same for web and mobile. Moved from the web's
// `features/campaigns/lib/{metricas,pacing,programacion}.ts`.
import type {
  AudienceRange,
  CampaignAudienceDTO,
  CampaignDTO,
  CampaignState,
  CampaignTotals,
  RecipientState,
} from '@sofiapp/shared/campaigns';

export const CAMPAIGN_STATUS_LABEL: Readonly<Record<CampaignState, string>> = {
  borrador: 'Borrador',
  programada: 'Programada',
  en_curso: 'Enviando',
  pausada: 'En pausa',
  completada: 'Completada',
  cancelada: 'Cancelada',
  fallida: 'Fallida',
};

export const RECIPIENT_STATUS_LABEL: Readonly<Record<RecipientState, string>> = {
  pendiente: 'Pendiente',
  enviado: 'Enviado',
  entregado: 'Entregado',
  fallido: 'Fallido',
  omitido: 'Omitido',
};

const RATE_FORMAT = new Intl.NumberFormat('es-CO', { style: 'percent', maximumFractionDigits: 1 });

/** `0.4231` → «42,3 %». Without a base, a dash: «0 %» would claim something that did not happen. */
export function formatRate(rate: number | null): string {
  return rate === null ? '—' : RATE_FORMAT.format(rate);
}

/** «1.240» instead of «1240». */
export function formatCount(n: number): string {
  return n.toLocaleString('es-CO');
}

/** Whole percentage of `part` over `total`, capped at 100. `0` without a total. */
export function percentage(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

/**
 * Since when reads, replies and conversions are measured (HU-MARK-04 rollout). A campaign launched
 * before has them at zero because nobody recorded them, not because they did not happen.
 */
export const MEASUREMENT_START = new Date('2026-10-10T00:00:00-05:00');

export function isBeforeMeasurement(campaign: Pick<CampaignDTO, 'iniciadaAt'>): boolean {
  return campaign.iniciadaAt !== null && new Date(campaign.iniciadaAt) < MEASUREMENT_START;
}

/** States in which no message has gone out yet: no results to show. */
const NOT_SENT: readonly CampaignState[] = ['borrador', 'programada'];

export function hasResults(state: CampaignState): boolean {
  return !NOT_SENT.includes(state);
}

const DAY_MS = 86_400_000;

/** Conversion window assumed until the metrics say theirs: it only decides whether to keep polling. */
export const DEFAULT_CONVERSION_DAYS = 14;

/**
 * Whether results may still move: while sending and, after it, during the conversion window,
 * because replies and sales arrive days later.
 */
export function liveResults(
  campaign: Pick<CampaignDTO, 'estado' | 'iniciadaAt'>,
  conversionDays: number,
  now: number = Date.now(),
): boolean {
  if (campaign.estado === 'en_curso' || campaign.estado === 'pausada') return true;
  if (!campaign.iniciadaAt) return false;
  return now - new Date(campaign.iniciadaAt).getTime() < (conversionDays + 1) * DAY_MS;
}

/** Minimum lead time the backend asks to schedule; a margin is left for the round trip. */
export const SCHEDULE_MIN_LEAD_MS = 2 * 60_000;

export interface CampaignActions {
  pause: boolean;
  resume: boolean;
  cancel: boolean;
  reschedule: boolean;
}

/** What can be done to a campaign in `state`. The same rule as the web's detail page. */
export function campaignActions(state: CampaignState): CampaignActions {
  return {
    pause: state === 'en_curso',
    resume: state === 'pausada',
    cancel: state === 'en_curso' || state === 'pausada' || state === 'programada',
    reschedule: state === 'programada',
  };
}

export interface CampaignProgress {
  /** Sent, failed or skipped: what no longer waits to go out. */
  processed: number;
  percent: number;
  pending: number;
}

/**
 * How much is left to go out. Delivery is not progress: it depends on the recipient's phone and may
 * take hours, which would leave the bar stuck as if sending had stopped.
 */
export function campaignProgress(totals: CampaignTotals): CampaignProgress {
  const processed = totals.enviados + totals.fallidos + totals.omitidos;
  return {
    processed,
    percent: percentage(processed, totals.destinatarios),
    pending: Math.max(0, totals.destinatarios - processed),
  };
}

/** The rolling ranges of a recent-messages audience (HU-MARK-07), said as a person would. */
export const AUDIENCE_RANGE_LABEL: Readonly<Record<Exclude<AudienceRange, 'custom'>, string>> = {
  '1d': 'las últimas 24 horas',
  '3d': 'los últimos 3 días',
  '7d': 'los últimos 7 días',
};

/** Where a campaign's audience came from, for its detail. */
export function describeAudience(audience: CampaignAudienceDTO): string {
  if (audience.tipo === 'segmento') return 'Por filtros de contacto';
  if (audience.rango && audience.rango !== 'custom') return `Mensajes enviados en ${AUDIENCE_RANGE_LABEL[audience.rango]}`;
  return 'Mensajes enviados en un rango personalizado';
}

/** «28 oct, 08:14» in the given zone. */
function instantIn(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es', {
    timeZone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** «Del 28 oct, 08:14 al 31 oct, 08:14»: the resolved range, always in the tenant's zone. */
export function formatResolvedRange(from: string, to: string, timeZone: string): string {
  return `Del ${instantIn(from, timeZone)} al ${instantIn(to, timeZone)}`;
}
