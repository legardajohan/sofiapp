import { io, type Socket } from 'socket.io-client';

let socket: Socket | null = null;

/**
 * Gateway origin derived from the API base URL. In production `VITE_API_BASE_URL` carries the `/api`
 * path, and Socket.IO reads any path in the URL as a namespace: connecting to `/api` is rejected with
 * "Invalid namespace" and no event ever arrives. An empty or relative base means same-origin (Vite's
 * proxy in dev).
 */
export function resolveSocketOrigin(apiBaseUrl: string | undefined): string | undefined {
  if (!apiBaseUrl || !/^https?:\/\//i.test(apiBaseUrl)) return undefined;
  return new URL(apiBaseUrl).origin;
}

/**
 * Single Socket.IO client for the backend gateway. The JWT travels in the httpOnly cookie
 * (`withCredentials`), same as `apiClient`.
 */
export function getSocket(): Socket {
  if (!socket) {
    const origin = resolveSocketOrigin(import.meta.env['VITE_API_BASE_URL'] as string | undefined);
    socket = io(origin, { withCredentials: true });
  }
  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
