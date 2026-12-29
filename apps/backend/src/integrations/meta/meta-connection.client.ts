import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';

/** `unknown` = Meta gave no clear answer (network, 5xx, rate limit): never a reason to raise an alarm. */
export type ConnectionProbe = 'ok' | 'token_invalid' | 'access_lost' | 'unknown';

export interface ITokenInspection {
  /** `null` = Meta did not report a date. It does NOT mean "never expires": Meta does not say so. */
  expiresAt: Date | null;
}

export interface IMetaConnectionClient {
  /** Reads the number with the company's own credential. Never throws. */
  probe(phoneNumberId: string, accessToken: string): Promise<ConnectionProbe>;
  /** Asks Meta when the token expires. `null` when it cannot be known. Never throws. */
  inspectToken(accessToken: string): Promise<ITokenInspection | null>;
}

interface IGraphErrorBody {
  error?: { code?: number; error_subcode?: number };
}

const TIMEOUT_MS = 10_000;
/** Expired, revoked or malformed token. */
const INVALID_TOKEN_CODE = 190;
/** No permission on the object. */
const PERMISSION_CODES: ReadonlySet<number> = new Set([10, 200]);
/** 100/33: "object does not exist or cannot be loaded due to missing permissions". */
const UNSUPPORTED_REQUEST_CODE = 100;
const OBJECT_UNREACHABLE_SUBCODE = 33;

function graphUrl(path: string): string {
  return `https://graph.facebook.com/${env.META_GRAPH_VERSION}/${path}`;
}

/** A send rejected because the company's credential no longer works (see `toSendError`). */
export function isInvalidCredentialError(err: unknown): boolean {
  if (!(err instanceof AppError)) return false;
  const details = err.details as { metaCode?: unknown } | undefined;
  return details?.metaCode === INVALID_TOKEN_CODE;
}

export const metaConnectionClient: IMetaConnectionClient = {
  async probe(phoneNumberId, accessToken) {
    try {
      const res = await fetch(graphUrl(`${phoneNumberId}?fields=id`), {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return 'ok';
      if (res.status >= 500 || res.status === 429) return 'unknown';

      const { error } = (await res.json()) as IGraphErrorBody;
      if (error?.code === INVALID_TOKEN_CODE) return 'token_invalid';
      if (error?.code !== undefined && PERMISSION_CODES.has(error.code)) return 'access_lost';
      if (
        error?.code === UNSUPPORTED_REQUEST_CODE &&
        error.error_subcode === OBJECT_UNREACHABLE_SUBCODE
      ) {
        return 'access_lost';
      }
      return 'unknown';
    } catch (err) {
      logger.warn('WhatsApp connection probe failed', { phoneNumberId, error: String(err) });
      return 'unknown';
    }
  },

  async inspectToken(accessToken) {
    if (!env.META_APP_ID || !env.META_APP_SECRET) return null;
    try {
      // The inspected token only travels in the query because Meta offers no other way. This URL must
      // never reach a log: the errors below carry the status or the error name, nothing else.
      const query = new URLSearchParams({ input_token: accessToken });
      const res = await fetch(`${graphUrl('debug_token')}?${query.toString()}`, {
        headers: { Authorization: `Bearer ${env.META_APP_ID}|${env.META_APP_SECRET}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        logger.warn('Meta did not inspect the WhatsApp token', { status: res.status });
        return null;
      }
      const { data } = (await res.json()) as { data?: { expires_at?: number; is_valid?: boolean } };
      // An invalid token is decided by `probe`, with the company's own number; here it is just unknown.
      if (!data?.is_valid) return null;
      return { expiresAt: data.expires_at ? new Date(data.expires_at * 1000) : null };
    } catch (err) {
      logger.warn('Could not inspect the WhatsApp token', {
        error: err instanceof Error ? err.name : 'unknown',
      });
      return null;
    }
  },
};
