import type { MessageReportDTO, MessageReportReasonDTO } from '@sofiapp/shared/inbox';

/**
 * MOB-19 — Reports of Sofi's answers (MOB-07), as the company reviews them. The same words on the
 * web and the phone.
 */

export const MESSAGE_REPORT_REASON_LABEL: Readonly<Record<MessageReportReasonDTO, string>> = {
  offensive: 'Ofensivo',
  incorrect: 'Incorrecto',
};

const dateFormat = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

/** «3 dic 2026, 10:15 a. m.»: when it was reported or reviewed. */
export function formatReportDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

const SOMEONE = 'alguien del equipo';

/** «Reportado por Ana» while open; «Revisado por Juan el …» once reviewed. */
export function reportAuthorLine(
  report: Pick<MessageReportDTO, 'status' | 'reportedBy' | 'reviewedBy' | 'reviewedAt'>,
): string {
  if (report.status === 'reviewed' && report.reviewedAt) {
    return `Revisado por ${report.reviewedBy?.nombre ?? SOMEONE} el ${formatReportDate(report.reviewedAt)}`;
  }
  return `Reportado por ${report.reportedBy.nombre ?? SOMEONE}`;
}
