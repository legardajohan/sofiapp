import type { Document, Types } from 'mongoose';
import {
  MESSAGE_REPORT_REASONS,
  MESSAGE_REPORT_STATUSES,
  type MessageReportDTO,
  type MessageReportReason,
  type MessageReportStatus,
} from '@sofiapp/shared/inbox';

// Reports of AI messages (MOB-07). Google Play requires a way to flag offensive or wrong generated
// content; the company administrator reviews them on the web.

export { MESSAGE_REPORT_REASONS, MESSAGE_REPORT_STATUSES };
export type { MessageReportReason, MessageReportStatus };

/** Longest free-text comment, also enforced by `messageReportBodySchema`. */
export const MESSAGE_REPORT_COMMENT_MAX = 500;

export interface IMessageReport {
  tenantId: Types.ObjectId;
  messageId: Types.ObjectId;
  /** Conversation (`Cliente`) of the message, to open it from the list. */
  clienteId: Types.ObjectId;
  reportedBy: Types.ObjectId;
  reason: MessageReportReason;
  comment?: string;
  status: MessageReportStatus;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMessageReportDocument extends IMessageReport, Document {}

export interface CreateMessageReportDTO {
  reason: MessageReportReason;
  comment?: string;
}

export interface ListMessageReportsQuery {
  status?: MessageReportStatus;
  page: number;
  limit: number;
}

export type IMessageReportResponse = MessageReportDTO;

export interface IMessageReportPage {
  data: IMessageReportResponse[];
  page: number;
  limit: number;
  total: number;
}
