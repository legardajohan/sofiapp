import type { Document, Types } from 'mongoose';
import type {
  AiConsentRequest,
  DeletionRequestStatus,
  IAiConsentStatus,
  IDeletionRequest,
  IDeletionRequestListItem,
} from '@sofiapp/shared/account';
import type { MobilePlatform } from '../auth/auth.types.js';

export { DELETION_REQUEST_STATUSES } from '@sofiapp/shared/account';
export type { DeletionRequestStatus, IAiConsentStatus, IDeletionRequest, IDeletionRequestListItem };

/** Body of `POST /api/account/ai-consent` (derived from the shared Zod schema). */
export type AcceptAiConsentDTO = AiConsentRequest;

/**
 * Acceptance of the AI disclosure (MOB-05 D4, Apple 5.1.2). One document per user and text version:
 * the evidence of what was accepted and when. Tenant-scoped: only through the `*Scoped` helpers.
 */
export interface IAiConsent {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  textVersion: string;
  acceptedAt: Date;
  platform: MobilePlatform;
  appVersion: string;
}

export interface IAiConsentDocument extends IAiConsent, Document {}

/**
 * A user's request to delete their own account (MOB-05 D1). An administrator of the company resolves
 * it on the web with the AUTH-05 deletion (`completed`) or dismisses it. Tenant-scoped.
 */
export interface IAccountDeletionRequest {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  status: DeletionRequestStatus;
  requestedAt: Date;
  source: 'mobile';
  resolvedAt: Date | null;
  resolvedBy: Types.ObjectId | null;
}

export interface IAccountDeletionRequestDocument extends IAccountDeletionRequest, Document {}

/** Result of `requestAccountDeletion`: `created` tells the controller 201 from 200. */
export interface IDeletionRequestResult {
  request: IDeletionRequest;
  created: boolean;
}
