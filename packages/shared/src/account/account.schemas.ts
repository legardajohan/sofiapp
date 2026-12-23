import { z } from 'zod';
import { MOBILE_PLATFORMS, type CompanyRole, type MobilePlatform } from '../auth/roles.js';

// Account endpoints of the mobile app (MOB-05): AI disclosure consent, account deletion request and
// the public app config. The API composes these schemas in its `validation`; the clients derive
// their request types from them.

/**
 * Version of the AI disclosure text the mobile app shows (Apple 5.1.2). Bump it whenever the text
 * changes: every user must accept again (MOB-05 D4).
 */
export const AI_DISCLOSURE_VERSION = '2026-12-10' as const;

/** Semantic version `major.minor.patch`, as the stores show it. */
export const APP_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export const aiConsentBodySchema = z
  .object({
    textVersion: z.string().min(1).max(32),
    platform: z.enum(MOBILE_PLATFORMS),
    appVersion: z.string().regex(APP_VERSION_PATTERN),
  })
  .strict();

export type AiConsentRequest = z.infer<typeof aiConsentBodySchema>;

/** Format of an Expo push token: `ExponentPushToken[...]` (or the newer `ExpoPushToken[...]`). */
export const EXPO_PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[[^\]]+\]$/;

/** `POST /api/devices` (MOB-02): the push token of this install, registered by the mobile app (MOB-08). */
export const registerDeviceBodySchema = z
  .object({
    deviceId: z.string().uuid('Dispositivo inválido.'),
    platform: z.enum(MOBILE_PLATFORMS),
    token: z.string().max(200).regex(EXPO_PUSH_TOKEN_PATTERN, 'Token de notificaciones inválido.'),
    appVersion: z.string().regex(APP_VERSION_PATTERN, 'Versión de la app inválida.'),
  })
  .strict();

export type RegisterDeviceBody = z.infer<typeof registerDeviceBodySchema>;

/** `GET/POST /api/account/ai-consent`. */
export interface IAiConsentStatus {
  currentVersion: string;
  /** Latest version this user accepted; null if never. */
  acceptedVersion: string | null;
  /** ISO date of that acceptance. */
  acceptedAt: string | null;
}

export const DELETION_REQUEST_STATUSES = ['pending', 'completed', 'dismissed'] as const;
export type DeletionRequestStatus = (typeof DELETION_REQUEST_STATUSES)[number];

/** `GET/POST /api/account/deletion-request`. */
export interface IDeletionRequest {
  id: string;
  status: DeletionRequestStatus;
  requestedAt: string;
}

/** Pending request as the company's administrators see it on the web. */
export interface IDeletionRequestListItem extends IDeletionRequest {
  userId: string;
  userName: string;
  userEmail: string;
  companyRole: CompanyRole | null;
}

/** `GET /api/app/config`: public, read before the login (MOB-05 D5). */
export interface IAppConfig {
  minAppVersion: Record<MobilePlatform, string>;
  supportEmail: string | null;
  privacyPolicyUrl: string;
  /** Public account deletion page on the landing (MOB-05 D3); null hides the link. */
  accountDeletionUrl: string | null;
}
