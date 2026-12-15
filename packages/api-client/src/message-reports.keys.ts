import type { MessageReportStatusDTO } from '@sofiapp/shared/inbox';

/** Query keys of AI message reports (MOB-19). Root `['message-reports']`, the one the web used. */
export const messageReportsKeys = {
  root: ['message-reports'] as const,
  /** The web's paged list. */
  list: (status: MessageReportStatusDTO, page: number) => ['message-reports', status, page] as const,
  /** The mobile app's endless list. */
  pages: (status: MessageReportStatusDTO) => ['message-reports', 'pages', status] as const,
};
