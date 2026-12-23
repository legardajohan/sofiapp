import { Schema, model } from 'mongoose';
import {
  MESSAGE_REPORT_COMMENT_MAX,
  MESSAGE_REPORT_REASONS,
  MESSAGE_REPORT_STATUSES,
  type IMessageReportDocument,
} from './message-report.types.js';

const MessageReportSchema = new Schema<IMessageReportDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    messageId: { type: Schema.Types.ObjectId, ref: 'Message', required: true },
    clienteId: { type: Schema.Types.ObjectId, ref: 'Cliente', required: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, enum: MESSAGE_REPORT_REASONS, required: true },
    comment: { type: String, trim: true, maxlength: MESSAGE_REPORT_COMMENT_MAX },
    status: { type: String, enum: MESSAGE_REPORT_STATUSES, default: 'open' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
  },
  { timestamps: true, collection: 'message_reports' },
);

// The administrator's list: open ones first, newest first.
MessageReportSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
// One report per user and message; a second tap answers with the first report.
MessageReportSchema.index({ tenantId: 1, messageId: 1, reportedBy: 1 }, { unique: true });

export const MessageReport = model<IMessageReportDocument>('MessageReport', MessageReportSchema);
