import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Types } from 'mongoose';
import jwt from 'jsonwebtoken';
import type { Server } from 'socket.io';
import { io as connect, type Socket as ClientSocket } from 'socket.io-client';
import { revokeUserSessions } from '../features/auth/session.service.js';
import { crearUsuario, SECRET, tokenDe, type IUsuarioPrueba } from '../features/users/user.test-helpers.js';
import { createSocketGateway } from './socket.gateway.js';

// MOB-02 (CA-1, CA-2): Socket.IO handshake with `auth.token` (mobile) or the cookie (web).

let http: HttpServer;
let io: Server;
let url: string;
const open: ClientSocket[] = [];

beforeAll(async () => {
  http = createServer();
  io = createSocketGateway(http);
  await new Promise<void>((resolve) => http.listen(0, resolve));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const s of open) s.close();
  await new Promise<void>((resolve) => {
    void io.close(() => resolve());
  });
});

interface IConnectOptions {
  auth?: Record<string, unknown>;
  cookie?: string;
}

/** Resolves with the connected socket, or rejects with the handshake error message. */
function client(opts: IConnectOptions): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = connect(url, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      ...(opts.auth ? { auth: opts.auth } : {}),
      ...(opts.cookie ? { extraHeaders: { cookie: opts.cookie } } : {}),
    });
    open.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });
}

function nextEvent(socket: ClientSocket, event: string, timeoutMs = 300): Promise<unknown> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), timeoutMs);
    socket.once(event, (data: unknown) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

async function user(): Promise<IUsuarioPrueba> {
  return crearUsuario(new Types.ObjectId().toString());
}

describe('handshake with auth.token (CA-1)', () => {
  it('connects and only receives events of its own tenant and user', async () => {
    const a = await user();
    const b = await user();
    const socketA = await client({ auth: { token: tokenDe(a) } });
    const socketB = await client({ auth: { token: tokenDe(b) } });

    const gotA = nextEvent(socketA, 'ping:test');
    const gotB = nextEvent(socketB, 'ping:test');
    io.to(`tenant:${a.tenantId}`).emit('ping:test', { ok: true });
    expect(await gotA).toEqual({ ok: true });
    expect(await gotB).toBeUndefined();

    const personal = nextEvent(socketA, 'ping:user');
    io.to(`asesor:${a.id}`).emit('ping:user', 1);
    expect(await personal).toBe(1);
  });
});

describe('rejected handshakes (CA-2)', () => {
  it('no token', async () => {
    await expect(client({})).rejects.toThrow('No autenticado.');
  });

  it('invalid, expired or refresh token', async () => {
    const u = await user();
    await expect(client({ auth: { token: 'nope' } })).rejects.toThrow('Token inválido o expirado.');

    const expired = jwt.sign(
      { sub: u.id, tenantId: u.tenantId, rol: 'admin', exp: Math.floor(Date.now() / 1000) - 60 },
      SECRET,
    );
    await expect(client({ auth: { token: expired } })).rejects.toThrow('Token inválido o expirado.');

    const refresh = jwt.sign({ sub: u.id, tenantId: u.tenantId, typ: 'refresh', fam: 'f', jti: 'j' }, SECRET, {
      audience: 'sofiapp-refresh',
      expiresIn: '1h',
    });
    await expect(client({ auth: { token: refresh } })).rejects.toThrow('Token inválido o expirado.');
  });

  it('a revoked token (ADR 0016)', async () => {
    const u = await user();
    const old = tokenDe(u, -10);
    await revokeUserSessions(u.tenantId, u.id);
    await expect(client({ auth: { token: old } })).rejects.toThrow('Sesión revocada.');
  });

  it('an invalid auth.token never falls back to a valid cookie', async () => {
    const u = await user();
    await expect(client({ auth: { token: 'nope' }, cookie: `token=${tokenDe(u)}` })).rejects.toThrow(
      'Token inválido o expirado.',
    );
  });

  it('the web with only the cookie still connects', async () => {
    const u = await user();
    const socket = await client({ cookie: `token=${tokenDe(u)}` });
    expect(socket.connected).toBe(true);
  });
});
