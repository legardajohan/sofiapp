import type { RequestHandler } from 'express';
import { setAuthCookies, clearAuthCookies } from '../../utils/cookies.util.js';
import {
  login,
  getProfile,
  changeOwnPassword,
  changeOwnPasswordMobile,
  mobileLogin,
  mobileLogout,
  refreshMobileSession,
} from './auth.service.js';
import type { ChangeOwnPasswordDTO, LoginDTO, MobileChangePasswordDTO, MobileLoginDTO, RefreshTokenDTO } from './auth.types.js';

export const loginController: RequestHandler = async (req, res) => {
  const dto = req.body as LoginDTO;
  const { token, csrfToken, session } = await login(dto.email, dto.password);
  setAuthCookies(res, token, csrfToken);
  res.status(200).json(session);
};

export const meController: RequestHandler = async (req, res) => {
  const { sub, tenantId } = req.user!;
  const session = await getProfile(sub, tenantId?.toString() ?? null);
  res.status(200).json(session);
};

export const logoutController: RequestHandler = (_req, res) => {
  clearAuthCookies(res);
  res.status(204).end();
};

// ─── Mobile (MOB-01): tokens in the body, never cookies ─────────────────────────

export const mobileLoginController: RequestHandler = async (req, res) => {
  const result = await mobileLogin(req.body as MobileLoginDTO);
  res.status(200).json(result);
};

export const mobileRefreshController: RequestHandler = async (req, res) => {
  const { refreshToken } = req.body as RefreshTokenDTO;
  res.status(200).json(await refreshMobileSession(refreshToken));
};

export const mobileLogoutController: RequestHandler = async (req, res) => {
  const { refreshToken } = req.body as RefreshTokenDTO;
  await mobileLogout(refreshToken);
  res.status(204).end();
};

export const changeOwnPasswordController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const dto = req.body as ChangeOwnPasswordDTO;
  const { token, csrfToken } = await changeOwnPassword(tenantId, req.user!.sub, dto.actual, dto.nueva);
  setAuthCookies(res, token, csrfToken);
  res.status(204).end();
};

// MOB-10 D8: tokens in the body for this device; every other session ends.
export const mobileChangePasswordController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const tokens = await changeOwnPasswordMobile(tenantId, req.user!.sub, req.body as MobileChangePasswordDTO);
  res.status(200).json(tokens);
};
