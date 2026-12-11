import type { RequestHandler } from 'express';
import {
  acceptAiConsent,
  getAiConsentStatus,
  getPendingDeletionRequest,
  requestAccountDeletion,
} from './account.service.js';
import type { AcceptAiConsentDTO } from './account.types.js';

// MOB-05: the caller's own account. User and tenant come from the token (rule 2).

export const getAiConsentController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.status(200).json(await getAiConsentStatus(tenantId, req.user!.sub));
};

export const acceptAiConsentController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.status(200).json(await acceptAiConsent(tenantId, req.user!.sub, req.body as AcceptAiConsentDTO));
};

export const getDeletionRequestController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.status(200).json(await getPendingDeletionRequest(tenantId, req.user!.sub));
};

export const requestDeletionController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const { request, created } = await requestAccountDeletion(tenantId, req.user!.sub);
  res.status(created ? 201 : 200).json(request);
};
