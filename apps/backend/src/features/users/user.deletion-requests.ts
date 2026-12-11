import { Types } from 'mongoose';
import { findOneAndUpdateScoped, findScoped } from '../../repositories/base.repository.js';
import { AppError } from '../../utils/AppError.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { AccountDeletionRequest } from '../account/deletion-request.model.js';
import { toDeletionRequest } from '../account/account.service.js';
import type {
  IAccountDeletionRequest,
  IDeletionRequest,
  IDeletionRequestListItem,
} from '../account/account.types.js';
import { User } from './user.model.js';
import type { RolEmpresa } from './user.types.js';

// MOB-05 D2: the administrators' side of the account deletion requests. The deletion itself is the
// AUTH-05 one (`deleteTenantUser`), which completes the request.

type TenantId = string | Types.ObjectId;
type RequestLean = IAccountDeletionRequest & { _id: Types.ObjectId };

interface IRequesterInfo {
  _id: Types.ObjectId;
  nombre: string;
  email: string;
  rolEmpresa?: RolEmpresa;
}

/** Pending requests of the tenant, newest first, with who asked. */
export async function listPendingDeletionRequests(tenantId: TenantId): Promise<IDeletionRequestListItem[]> {
  const requests = await findScoped(AccountDeletionRequest, tenantId, { status: 'pending' })
    .sort({ requestedAt: -1 })
    .lean<RequestLean[]>();
  if (requests.length === 0) return [];

  const users = await findScoped(User, tenantId, { _id: { $in: requests.map((r) => r.userId) } })
    .select('nombre email rolEmpresa')
    .lean<IRequesterInfo[]>();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));

  return requests.flatMap((r) => {
    const user = byId.get(r.userId.toString());
    if (!user) return [];
    return [
      {
        ...toDeletionRequest(r),
        userId: user._id.toString(),
        userName: user.nombre,
        userEmail: user.email,
        companyRole: user.rolEmpresa ?? null,
      },
    ];
  });
}

/** Dismisses a pending request of the tenant. Any other request (or another tenant's) → 404. */
export async function dismissDeletionRequest(
  tenantId: TenantId,
  actorId: string,
  requestId: string,
): Promise<IDeletionRequest> {
  const doc = await findOneAndUpdateScoped(
    AccountDeletionRequest,
    tenantId,
    { _id: new Types.ObjectId(requestId), status: 'pending' },
    { $set: { status: 'dismissed', resolvedAt: new Date(), resolvedBy: new Types.ObjectId(actorId) } },
    { new: true },
  ).lean<RequestLean>();
  if (!doc) throw new AppError('Solicitud no encontrada.', 404);

  await recordAuditEvent(tenantId, {
    actorId,
    accion: 'account.deletion_dismissed',
    entidad: 'user',
    entidadId: doc.userId.toString(),
    antes: { status: 'pending' },
    despues: { status: 'dismissed' },
  });
  return toDeletionRequest(doc);
}
