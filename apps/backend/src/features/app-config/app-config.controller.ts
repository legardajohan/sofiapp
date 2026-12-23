import type { RequestHandler } from 'express';
import { getAppConfig } from './app-config.service.js';

export const getAppConfigController: RequestHandler = (_req, res) => {
  res.status(200).json(getAppConfig());
};
