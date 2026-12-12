import { activityApi } from '@/api/notifications-client';

/** Latido de actividad (HU-REP-06). Sin cuerpo: quién y cuándo los decide el servidor. */
export function enviarLatido(): Promise<void> {
  return activityApi.heartbeat();
}
