import type { MessageReportDTO, MessageReportStatusDTO, Paginated } from '@sofiapp/shared/inbox';
import { messageReportsApi } from '@/api/inbox-client';

// MOB-07: reports of AI messages, reviewed by the company. MOB-19: through `@sofiapp/api-client`
// (`messageReportsApi`), the same calls the mobile app makes.

export { MESSAGE_REPORTS_PAGE_SIZE } from '@sofiapp/api-client';

export function listMessageReports(status: MessageReportStatusDTO, page: number): Promise<Paginated<MessageReportDTO>> {
  return messageReportsApi.list(status, page);
}

export function reviewMessageReport(reportId: string): Promise<MessageReportDTO> {
  return messageReportsApi.review(reportId);
}
