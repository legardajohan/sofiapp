import { z } from 'zod';
import { registerDeviceBodySchema } from '@sofiapp/shared/account';

const empty = z.object({});

/** The body schema is shared with the mobile app (MOB-08), which registers its push token. */
export const registerDeviceSchema = z.object({
  body: registerDeviceBodySchema,
  params: empty,
  query: empty,
});

export const removeDeviceSchema = z.object({
  body: empty,
  params: z.object({ deviceId: z.string().uuid('Dispositivo inválido.') }),
  query: empty,
});
