import type { MessageReportDTO, MessageReportStatusDTO, Paginated } from '@sofiapp/shared/inbox';
import { toQueryString } from '@sofiapp/api-client';
import { webTransport } from '@/api/auth-client';

// MOB-07: reports of AI messages, reviewed by the company. Through `@sofiapp/api-client`'s web
// transport only (one HTTP door per feature).

export const MESSAGE_REPORTS_PAGE_SIZE = 20;

export function listMessageReports(status: MessageReportStatusDTO, page: number): Promise<Paginated<MessageReportDTO>> {
  return webTransport.request<Paginated<MessageReportDTO>>({
    method: 'GET',
    path: `/message-reports${toQueryString({ status, page, limit: MESSAGE_REPORTS_PAGE_SIZE })}`,
  });
}

export function reviewMessageReport(reportId: string): Promise<MessageReportDTO> {
  return webTransport.request<MessageReportDTO>({
    method: 'PATCH',
    path: `/message-reports/${encodeURIComponent(reportId)}`,
    body: { status: 'reviewed' },
  });
}
