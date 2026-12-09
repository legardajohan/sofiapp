import { z } from 'zod';
import { MOBILE_PLATFORMS } from './device.types.js';

const empty = z.object({});

/** Format of an Expo push token: `ExponentPushToken[...]` (or the newer `ExpoPushToken[...]`). */
const EXPO_PUSH_TOKEN = /^Expo(nent)?PushToken\[[^\]]+\]$/;

export const registerDeviceSchema = z.object({
  body: z
    .object({
      deviceId: z.string().uuid('Dispositivo inválido.'),
      platform: z.enum(MOBILE_PLATFORMS),
      token: z.string().max(200).regex(EXPO_PUSH_TOKEN, 'Token de notificaciones inválido.'),
      appVersion: z.string().regex(/^\d+\.\d+\.\d+$/, 'Versión de la app inválida.'),
    })
    .strict(),
  params: empty,
  query: empty,
});

export const removeDeviceSchema = z.object({
  body: empty,
  params: z.object({ deviceId: z.string().uuid('Dispositivo inválido.') }),
  query: empty,
});
