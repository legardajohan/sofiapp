import type { RequestHandler } from 'express';
import { registerDevice, removeDevice } from './device.service.js';
import type { RegisterDeviceDTO } from './device.types.js';

export const registerDeviceController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  const device = await registerDevice(tenantId, req.user!.sub, req.body as RegisterDeviceDTO);
  res.status(200).json(device);
};

export const removeDeviceController: RequestHandler = async (req, res) => {
  const tenantId = req.user!.tenantId!.toString();
  await removeDevice(tenantId, req.user!.sub, req.params['deviceId'] as string);
  res.status(204).send();
};
