import type { Request, Response } from 'express';
import { listPayablePlans } from './billing-catalog.service.js';
import { createAttempt, getAttemptStatus, listPayments } from './billing-attempt.service.js';
import { getFiscalProfile, saveFiscalProfile } from './billing-fiscal-profile.service.js';
import { getTerms } from './billing-terms.service.js';
import { getTenantSubscription } from './billing-subscription.service.js';
import {
  getPaymentMethodView,
  removePaymentMethod,
  savePaymentMethod,
} from './payment-method.service.js';
import { setAutoRenew } from './auto-renew.service.js';
import type {
  CreateAttemptDTO,
  SaveFiscalProfileDTO,
  SavePaymentMethodDTO,
  SetAutoRenewDTO,
} from './billing.types.js';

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
  res.json(getTerms());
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

// ─── HU-BILL-04 ──────────────────────────────────────────────────────────────────────

export async function getPaymentMethodController(req: Request, res: Response): Promise<void> {
  res.json(await getPaymentMethodView(req.user!.tenantId!.toString()));
}

export async function savePaymentMethodController(req: Request, res: Response): Promise<void> {
  const card = await savePaymentMethod(
    req.user!.tenantId!.toString(),
    { userId: req.user!.sub, ip: req.ip ?? 'unknown' },
    req.body as SavePaymentMethodDTO,
  );
  res.status(201).json(card);
}

export async function removePaymentMethodController(req: Request, res: Response): Promise<void> {
  await removePaymentMethod(req.user!.tenantId!.toString(), req.user!.sub);
  res.status(204).end();
}

export async function setAutoRenewController(req: Request, res: Response): Promise<void> {
  const { enabled } = req.body as SetAutoRenewDTO;
  res.json(await setAutoRenew(req.user!.tenantId!.toString(), enabled));
}
