import { afterEach, describe, expect, it, vi } from 'vitest';

const io = vi.hoisted(() => vi.fn(() => ({ disconnect: vi.fn() })));
vi.mock('socket.io-client', () => ({ io }));

import { disconnectSocket, getSocket, resolveSocketOrigin } from './socket.js';

afterEach(() => {
  disconnectSocket();
  vi.unstubAllEnvs();
  io.mockClear();
});

describe('resolveSocketOrigin', () => {
  it('drops the API path so Socket.IO does not read it as a namespace', () => {
    expect(resolveSocketOrigin('https://api.example.com/api')).toBe('https://api.example.com');
  });

  it('keeps an origin with a port', () => {
    expect(resolveSocketOrigin('http://localhost:4000')).toBe('http://localhost:4000');
  });

  it.each([undefined, '', '/api'])('uses the same origin for %j', (base) => {
    expect(resolveSocketOrigin(base)).toBeUndefined();
  });
});

describe('getSocket', () => {
  it('connects once to the default namespace, with the session cookie', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/api');

    expect(getSocket()).toBe(getSocket());

    expect(io).toHaveBeenCalledTimes(1);
    expect(io).toHaveBeenCalledWith('https://api.example.com', { withCredentials: true });
  });
});
