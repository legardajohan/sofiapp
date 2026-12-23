import { io, type Socket } from 'socket.io-client';
import { SOCKET_ERROR_CODES } from '@sofiapp/shared/auth';

// MOB-06 D7: the mobile app's own Socket.IO client. The token travels in `auth` (the web uses the
// cookie); `auth` is a function so every (re)connection reads the token in memory at that moment.

export interface RealtimeOptions {
  url: string;
  getAccessToken(): string | null;
  /** Renews the session; `null` when it is over (the transport already emitted `session-ended`). */
  refreshAccessToken(): Promise<string | null>;
  /** Revoked session or deactivated user: the single "access unavailable" screen (ADR 0027 D7). */
  onAccessUnavailable(): void;
  /** Test seam; `socket.io-client`'s `io` otherwise. */
  createSocket?: typeof io;
}

function errorCode(error: Error): string | undefined {
  const data = (error as Error & { data?: { code?: unknown } }).data;
  return typeof data?.code === 'string' ? data.code : undefined;
}

/**
 * Opens the socket and handles the handshake rejections:
 * - `TOKEN_INVALID`: the access token expired while the app was open. Renew once and reconnect;
 *   a second rejection in a row is not retried (it would loop).
 * - `SESSION_REVOKED` or a server-side disconnect: access unavailable.
 * - `UNAUTHENTICATED`: no token in memory, the session is ending; nothing to do.
 *
 * A rejection by the server's middleware does not reconnect by itself (Socket.IO rule), hence the
 * explicit `connect()` after renewing. Network drops do reconnect automatically.
 */
export function openRealtime(options: RealtimeOptions): Socket {
  const createSocket = options.createSocket ?? io;
  const socket = createSocket(options.url, {
    transports: ['websocket'],
    auth: (cb: (data: object) => void) => cb({ token: options.getAccessToken() }),
  });
  let renewedSinceLastConnect = false;

  socket.on('connect', () => {
    renewedSinceLastConnect = false;
  });

  socket.on('connect_error', (error: Error) => {
    const code = errorCode(error);
    if (code === SOCKET_ERROR_CODES.sessionRevoked) {
      socket.disconnect();
      options.onAccessUnavailable();
      return;
    }
    if (code !== SOCKET_ERROR_CODES.tokenInvalid || renewedSinceLastConnect) return;
    renewedSinceLastConnect = true;
    options
      .refreshAccessToken()
      .then((token) => {
        if (token) socket.connect();
      })
      // Network trouble or a 5xx on the refresh: the tokens are kept; the next foreground or
      // reconnection tries again.
      .catch(() => undefined);
  });

  socket.on('disconnect', (reason: string) => {
    if (reason === 'io server disconnect') options.onAccessUnavailable();
  });

  return socket;
}
