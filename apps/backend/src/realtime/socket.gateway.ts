import type { Server as HttpServer } from 'http';
import { Server, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { isTokenRevoked } from '../features/auth/session.service.js';
import { verifyAccessToken } from '../features/auth/access-token.js';
import type { RolEmpresa } from '../features/users/user.types.js';
import { logger } from '../utils/logger.js';
import { suscribirSesionRevocada } from './internal-bus.js';

/** Datos de autenticación que colgamos del socket tras validar el JWT del handshake. */
interface SocketAuth {
  sub: string;
  tenantId: string;
  rol: string;
  /** AUTH-04: traducido igual que en `authenticateJWT`. AUTH-05 lo usará para los rooms por equipo. */
  rolEmpresa: RolEmpresa;
}

/** Parsea la cabecera `Cookie` cruda del handshake en un mapa nombre→valor. */
function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

/**
 * Token of the handshake (MOB-02). Same rule as REST: if the client sends `auth.token` (mobile),
 * only that token counts and an invalid one never falls back to the cookie. Otherwise, the
 * `token` cookie (web).
 */
export function readHandshakeToken(socket: Pick<Socket, 'handshake'>): string | undefined {
  const auth = socket.handshake.auth as Record<string, unknown> | undefined;
  if (auth && 'token' in auth) {
    const token = auth['token'];
    return typeof token === 'string' && token.length > 0 ? token : undefined;
  }
  return parseCookies(socket.handshake.headers.cookie)['token'];
}

/**
 * Crea el gateway Socket.IO sobre el servidor HTTP del proceso web. Autentica cada conexión
 * con el mismo JWT que las rutas REST (`auth.token` del móvil o cookie `token` de la web) y une el socket **solo** a los rooms
 * de su propio `tenantId` y `asesorId`. Un socket nunca recibe eventos de otro tenant.
 */
export function createSocketGateway(server: HttpServer): Server {
  const io = new Server(server, {
    cors: { origin: env.WEB_ORIGIN, credentials: true },
  });

  io.use((socket, next) => {
    const token = readHandshakeToken(socket);
    if (!token) {
      next(new Error('No autenticado.'));
      return;
    }
    const claims = verifyAccessToken(token);
    if (!claims) {
      next(new Error('Token inválido o expirado.'));
      return;
    }
    if (!claims.tenantId) {
      next(new Error('Token sin tenant.'));
      return;
    }
    const auth: SocketAuth = {
      sub: claims.sub,
      tenantId: claims.tenantId,
      rol: claims.rol,
      rolEmpresa: claims.rolEmpresa,
    };
    // AUTH-03: un JWT revocado tampoco abre socket. Un fallo de BD no se confunde con un token
    // inválido: se loguea y se rechaza la conexión.
    isTokenRevoked(auth.tenantId, auth.sub, claims.iat)
      .then((revocado) => {
        if (revocado) {
          next(new Error('Sesión revocada.'));
          return;
        }
        socket.data.auth = auth;
        next();
      })
      .catch((err: unknown) => {
        logger.error('No se pudo comprobar la revocación del socket', { error: String(err) });
        next(new Error('No autenticado.'));
      });
  });

  io.on('connection', (socket) => {
    const auth = socket.data.auth as SocketAuth;
    void socket.join(`tenant:${auth.tenantId}`);
    void socket.join(`asesor:${auth.sub}`);
    logger.info('Socket conectado', { sub: auth.sub, tenantId: auth.tenantId });
  });

  return io;
}

/**
 * Corta los sockets vivos de un usuario cuando se revocan sus sesiones (AUTH-03). El room
 * `asesor:<id>` es por usuario, y el `tenantId` del aviso se comprueba contra el de cada socket:
 * un aviso nunca desconecta a nadie de otro tenant.
 */
export function subscribeSessionRevocations(io: Server): void {
  suscribirSesionRevocada(({ tenantId, userId }) => {
    void io
      .in(`asesor:${userId}`)
      .fetchSockets()
      .then((sockets) => {
        for (const s of sockets) {
          const auth = s.data.auth as SocketAuth | undefined;
          if (auth?.tenantId === tenantId) s.disconnect(true);
        }
      })
      .catch((err: unknown) => {
        logger.error('No se pudieron desconectar los sockets revocados', { error: String(err) });
      });
  });
}
