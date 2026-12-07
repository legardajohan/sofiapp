import type { UserRol } from '@/stores/authStore';
import type { ISessionProfile } from '@/features/auth/api';

export type SubscriptionGate = 'loading' | 'open' | 'locked-principal' | 'locked-member';

export const PLANS_URL = '/settings/billing?plans=open';
export const HOME_PATH = '/inbox';
export const WHATSAPP_SETUP_PATH = '/settings/channels/whatsapp';

export interface GateInput {
  rol: UserRol;
  esPrincipal: boolean;
  session: Pick<ISessionProfile, 'subscriptionRequired'> | undefined;
  sessionFailed: boolean;
}

/**
 * ADR 0025 §6: presentation only, the real lock is the backend 402. Without session data and with
 * a failed request the shell stays open: the first locked request answers 402 and revalidates.
 */
export function resolveSubscriptionGate(input: GateInput): SubscriptionGate {
  if (input.rol === 'superadmin') return 'open';
  if (!input.session) return input.sessionFailed ? 'open' : 'loading';
  if (!input.session.subscriptionRequired) return 'open';
  return input.esPrincipal ? 'locked-principal' : 'locked-member';
}
