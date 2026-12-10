import { Types, type ClientSession } from 'mongoose';
import { AI_DISCLOSURE_VERSION } from '@sofiapp/shared/account';
import { env } from '../../config/env.js';
import {
  createScoped,
  findByIdScoped,
  findOneAndUpdateScoped,
  findOneScoped,
  findScoped,
  updateManyScoped,
} from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { createNotification } from '../notification/notification.service.js';
import { publishRealtime } from '../../realtime/realtime.publisher.js';
import { User } from '../users/user.model.js';
import { AiConsent } from './ai-consent.model.js';
import { AccountDeletionRequest } from './deletion-request.model.js';
import type {
  AcceptAiConsentDTO,
  IAccountDeletionRequest,
  IAiConsent,
  IAiConsentStatus,
  IDeletionRequest,
  IDeletionRequestResult,
} from './account.types.js';

type TenantId = string | Types.ObjectId;

interface IRequesterSource {
  _id: Types.ObjectId;
  nombre: string;
  activo: boolean;
  eliminado?: boolean;
  esPrincipal?: boolean;
}

interface IRecipientSource {
  _id: Types.ObjectId;
}

function oid(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

function isDuplicateKey(err: unknown): boolean {
  return (err as { code?: number } | null)?.code === 11000;
}

// ─── AI disclosure consent (MOB-05 D4) ──────────────────────────────────────────────────────────

function toConsentStatus(doc: Pick<IAiConsent, 'textVersion' | 'acceptedAt'> | null): IAiConsentStatus {
  return {
    currentVersion: AI_DISCLOSURE_VERSION,
    acceptedVersion: doc?.textVersion ?? null,
    acceptedAt: doc?.acceptedAt.toISOString() ?? null,
  };
}

/** The caller's latest acceptance and the current version of the text. */
export async function getAiConsentStatus(tenantId: TenantId, userId: string): Promise<IAiConsentStatus> {
  const [latest] = await findScoped(AiConsent, tenantId, { userId: oid(userId) })
    .sort({ acceptedAt: -1 })
    .limit(1)
    .select('textVersion acceptedAt')
    .lean<Pick<IAiConsent, 'textVersion' | 'acceptedAt'>[]>();
  return toConsentStatus(latest ?? null);
}

async function upsertConsent(tenantId: TenantId, userId: string, dto: AcceptAiConsentDTO): Promise<IAiConsent | null> {
  // `$setOnInsert`: accepting the same version again keeps the first date (the evidence).
  return findOneAndUpdateScoped(
    AiConsent,
    tenantId,
    { userId: oid(userId), textVersion: dto.textVersion },
    { $setOnInsert: { acceptedAt: new Date(), platform: dto.platform, appVersion: dto.appVersion } },
    { upsert: true, new: true },
  ).lean<IAiConsent>();
}

/** Records the acceptance of the current text. Idempotent; an outdated text → 409. */
export async function acceptAiConsent(
  tenantId: TenantId,
  userId: string,
  dto: AcceptAiConsentDTO,
): Promise<IAiConsentStatus> {
  if (dto.textVersion !== AI_DISCLOSURE_VERSION) {
    throw new AppError('El aviso de IA cambió. Vuelve a leerlo.', 409);
  }
  let doc: IAiConsent | null;
  try {
    doc = await upsertConsent(tenantId, userId, dto);
  } catch (err) {
    // Two simultaneous acceptances hit the unique index: the second one reads the first.
    if (!isDuplicateKey(err)) throw err;
    doc = await upsertConsent(tenantId, userId, dto);
  }
  return toConsentStatus(doc);
}

// ─── Account deletion request (MOB-05 D1, D2) ───────────────────────────────────────────────────

export function toDeletionRequest(doc: IAccountDeletionRequest & { _id: Types.ObjectId }): IDeletionRequest {
  return { id: doc._id.toString(), status: doc.status, requestedAt: doc.requestedAt.toISOString() };
}

type DeletionRequestLean = IAccountDeletionRequest & { _id: Types.ObjectId };

function findPending(tenantId: TenantId, userId: string) {
  return findOneScoped(AccountDeletionRequest, tenantId, { userId: oid(userId), status: 'pending' }).lean<DeletionRequestLean>();
}

/** The caller's pending request, or null. */
export async function getPendingDeletionRequest(tenantId: TenantId, userId: string): Promise<IDeletionRequest | null> {
  const doc = await findPending(tenantId, userId);
  return doc ? toDeletionRequest(doc) : null;
}

/** Text for the principal user, who is never deleted this way (AUTH-05). */
export function principalDeletionMessage(supportEmail: string | null): string {
  const contact = supportEmail ? `escríbenos a ${supportEmail}` : 'escríbenos a soporte de SofiApp';
  return `Eres el usuario principal de tu empresa. Para eliminar tu cuenta ${contact}.`;
}

/**
 * Tells the company's active administrators and the principal user. Never throws (best effort, like
 * `createNotification`): the request is already saved and shows up in their list anyway.
 */
async function notifyDeletionRequest(tenantId: TenantId, requester: IRequesterSource): Promise<void> {
  const recipients = await findScoped(User, tenantId, {
    _id: { $ne: requester._id },
    activo: true,
    eliminado: { $ne: true },
    $or: [{ rolEmpresa: 'administrador' }, { esPrincipal: true }],
  })
    .select('_id')
    .lean<IRecipientSource[]>();

  const message = `${requester.nombre} solicitó eliminar su cuenta`;
  for (const recipient of recipients) {
    const userId = recipient._id.toString();
    await createNotification(tenantId, {
      userId,
      tipo: 'account_deletion_request',
      conversacionId: null,
      clienteResumen: requester.nombre,
      actorId: requester._id.toString(),
      actorNombre: requester.nombre,
      mensaje: message,
    });
    // Persisted first: the web refreshes the bell when this event arrives (never throws either).
    await publishRealtime({
      type: 'notification:new',
      tenantId: tenantId.toString(),
      targetUserId: userId,
      notificationType: 'account_deletion_request',
      message,
    });
  }
}

/**
 * The caller asks to delete their own account (MOB-05 D1). Idempotent: an existing pending request is
 * returned as is. The principal user gets a 403.
 */
export async function requestAccountDeletion(tenantId: TenantId, userId: string): Promise<IDeletionRequestResult> {
  const user = await findByIdScoped(User, tenantId, userId)
    .select('nombre activo eliminado esPrincipal')
    .lean<IRequesterSource>();
  if (!user || !user.activo || user.eliminado) throw new AppError('Usuario no encontrado.', 404);
  if (user.esPrincipal) throw new AppError(principalDeletionMessage(env.SUPPORT_EMAIL ?? null), 403);

  const existing = await findPending(tenantId, userId);
  if (existing) return { request: toDeletionRequest(existing), created: false };

  let created: DeletionRequestLean;
  try {
    const doc = await createScoped(AccountDeletionRequest, tenantId, {
      userId: oid(userId),
      status: 'pending',
      requestedAt: new Date(),
      source: 'mobile',
    });
    created = doc.toObject() as DeletionRequestLean;
  } catch (err) {
    // A concurrent request created it first: return that one.
    if (!isDuplicateKey(err)) throw err;
    const again = await findPending(tenantId, userId);
    if (!again) throw err;
    return { request: toDeletionRequest(again), created: false };
  }

  await recordAuditEvent(tenantId, {
    actorId: userId,
    accion: 'account.deletion_requested',
    entidad: 'user',
    entidadId: userId,
    antes: {},
    despues: { status: 'pending' },
  });
  await notifyDeletionRequest(tenantId, user);
  return { request: toDeletionRequest(created), created: true };
}

/**
 * Marks the user's pending request as completed. Called by the AUTH-05 deletion inside its
 * transaction, so the request closes together with the deletion.
 */
export async function completeDeletionRequests(
  tenantId: TenantId,
  userId: string,
  actorId: string,
  session?: ClientSession,
): Promise<void> {
  await updateManyScoped(
    AccountDeletionRequest,
    tenantId,
    { userId: oid(userId), status: 'pending' },
    { $set: { status: 'completed', resolvedAt: new Date(), resolvedBy: oid(actorId) } },
    session ? { session } : {},
  );
}
