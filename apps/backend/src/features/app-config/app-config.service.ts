import { env } from '../../config/env.js';
import type { IAppConfig } from './app-config.types.js';

/** Public: read before the login. Never tenant data (MOB-05 D5). */
export function getAppConfig(): IAppConfig {
  return {
    minAppVersion: {
      ios: env.MOBILE_MIN_APP_VERSION_IOS,
      android: env.MOBILE_MIN_APP_VERSION_ANDROID,
    },
    supportEmail: env.SUPPORT_EMAIL ?? null,
    privacyPolicyUrl: env.LEGAL_PRIVACY_URL,
    accountDeletionUrl: env.ACCOUNT_DELETION_URL ?? null,
  };
}
