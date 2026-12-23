import type { RequestHandler } from 'express';
import {
  createTenantUser,
  deleteTenantUser,
  getCupoUsuarios,
  getTenantUser,
  listManageableUsers,
  listTenantUsers,
  resetTenantUserPassword,
  setTenantUserEstado,
  updateTenantUser,
  type UserActor,
} from './user.service.js';
import type {
  CreateUserBody,
  DeleteUserBody,
  ListUsersQuery,
  ManageUsersQuery,
  ResetUserPasswordBody,
  SetUserEstadoBody,
  UpdateUserBody,
} from './user.validation.js';
import { dismissDeletionRequest, listPendingDeletionRequests } from './user.deletion-requests.js';

function actorDe(req: Parameters<RequestHandler>[0]): UserActor {
  const { sub, rol, rolEmpresa } = req.user!;
  return { sub, rol, rolEmpresa };
}

export const listUsersController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const users = await listTenantUsers(tenantId, req.validatedQuery as unknown as ListUsersQuery);
  res.status(200).json(users);
};

export const manageUsersController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const users = await listManageableUsers(
    tenantId,
    actorDe(req),
    req.validatedQuery as unknown as ManageUsersQuery,
  );
  res.status(200).json(users);
};

export const getUserController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.status(200).json(await getTenantUser(tenantId, actorDe(req), String(req.params['id'])));
};

export const createUserController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const user = await createTenantUser(tenantId, actorDe(req), req.body as CreateUserBody);
  res.status(201).json(user);
};

export const updateUserController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const user = await updateTenantUser(
    tenantId,
    actorDe(req),
    String(req.params['id']),
    req.body as UpdateUserBody,
  );
  res.status(200).json(user);
};

export const setUserEstadoController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const user = await setTenantUserEstado(
    tenantId,
    actorDe(req),
    String(req.params['id']),
    req.body as SetUserEstadoBody,
  );
  res.status(200).json(user);
};

export const resetUserPasswordController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const { password } = req.body as ResetUserPasswordBody;
  await resetTenantUserPassword(tenantId, actorDe(req), String(req.params['id']), password);
  res.status(204).end();
};

export const deleteUserController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const user = await deleteTenantUser(
    tenantId,
    actorDe(req),
    String(req.params['id']),
    req.body as DeleteUserBody,
  );
  res.status(200).json(user);
};

export const cupoUsuariosController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.status(200).json(await getCupoUsuarios(tenantId));
};

// MOB-05 D2: deletion requests made from the mobile app.
export const listDeletionRequestsController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.status(200).json(await listPendingDeletionRequests(tenantId));
};

export const dismissDeletionRequestController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  res.status(200).json(await dismissDeletionRequest(tenantId, req.user!.sub, req.params['id'] as string));
};
