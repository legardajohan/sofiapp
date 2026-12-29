/** Why the company's WhatsApp needs attention. Every value means: it has to be connected again. */
export const CONNECTION_ISSUES = [
  'token_invalid',
  'access_lost',
  'account_deleted',
  'account_offboarded',
] as const;
export type ConnectionIssueReason = (typeof CONNECTION_ISSUES)[number];

export interface IConnectionIssue {
  reason: ConnectionIssueReason;
  detectedAt: Date;
}

/** Days left at which administrators are warned, once per threshold. Ascending. */
export const EXPIRY_NOTICE_DAYS = [1, 3, 7, 15] as const;

export interface IAccountUpdateJobData {
  tenantId: string;
  event: string;
}

export interface IConnectionCheckJobData {
  tenantId: string;
}
