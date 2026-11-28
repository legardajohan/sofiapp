import type { Request, Response } from 'express';
import { listPayablePlans } from './billing-catalog.service.js';
import { createAttempt, getAttemptStatus, listPayments } from './billing-attempt.service.js';
import { getFiscalProfile, saveFiscalProfile } from './billing-fiscal-profile.service.js';
import { getTerms } from './billing-terms.service.js';
import { getTenantSubscription } from './billing-subscription.service.js';
import type { CreateAttemptDTO, SaveFiscalProfileDTO } from './billing.types.js';

// Thin controllers: `tenantId` ALWAYS comes from the token (rule 2).

export async function listPlansController(_req: Request, res: Response): Promise<void> {
  res.json(await listPayablePlans());
}

export async function getSubscriptionController(req: Request, res: Response): Promise<void> {
  res.json(await getTenantSubscription(req.user!.tenantId!.toString()));
}

export async function getFiscalProfileController(req: Request, res: Response): Promise<void> {
  res.json(await getFiscalProfile(req.user!.tenantId!.toString()));
}

export async function saveFiscalProfileController(req: Request, res: Response): Promise<void> {
  const dto = req.body as SaveFiscalProfileDTO;
  res.json(await saveFiscalProfile(req.user!.tenantId!.toString(), dto));
}

export async function getTermsController(_req: Request, res: Response): Promise<void> {
  res.json(await getTerms());
}

export async function createAttemptController(req: Request, res: Response): Promise<void> {
  const checkout = await createAttempt(
    req.user!.tenantId!.toString(),
    { userId: req.user!.sub, ip: req.ip ?? 'unknown' },
    req.body as CreateAttemptDTO,
  );
  res.status(201).json(checkout);
}

export async function getAttemptStatusController(req: Request, res: Response): Promise<void> {
  const reference = String(req.params['reference']);
  res.json(await getAttemptStatus(req.user!.tenantId!.toString(), reference));
}

export async function listPaymentsController(req: Request, res: Response): Promise<void> {
  const { page, limit } = req.validatedQuery as { page: number; limit: number };
  res.json(await listPayments(req.user!.tenantId!.toString(), page, limit));
}
