import type { MessageReportDTO, MessageReportStatusDTO, Paginated } from '@sofiapp/shared/inbox';
import { toQueryString } from './inbox.api.js';
import type { HttpTransport } from './transport.js';

// MOB-19: reports of Sofi's answers (made from the app, MOB-07), reviewed by the company. The tenant
// and the reviewer come from the token (rule 2).

export const MESSAGE_REPORTS_PAGE_SIZE = 20;

export interface MessageReportsApi {
  /** Newest first. */
  list(status: MessageReportStatusDTO, page: number, limit?: number): Promise<Paginated<MessageReportDTO>>;
  /** The API records who reviewed it (token) and when. */
  review(id: string): Promise<MessageReportDTO>;
}

export function createMessageReportsApi(transport: HttpTransport): MessageReportsApi {
  return {
    list: (status, page, limit = MESSAGE_REPORTS_PAGE_SIZE) =>
      transport.request<Paginated<MessageReportDTO>>({
        method: 'GET',
        path: `/message-reports${toQueryString({ status, page, limit })}`,
      }),
    review: (id) =>
      transport.request<MessageReportDTO>({
        method: 'PATCH',
        path: `/message-reports/${encodeURIComponent(id)}`,
        body: { status: 'reviewed' },
      }),
  };
}
