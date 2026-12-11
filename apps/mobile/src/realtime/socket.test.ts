import { createFakeSocket, type FakeSocket } from './__fakes__/fake-socket';
import { openRealtime, type RealtimeOptions } from './socket';

// MOB-06 D7 (criterion 4): handshake rejections of the mobile socket.

function rejection(code: string): Error {
  return Object.assign(new Error('rejected'), { data: { code } });
}

function setup(refresh: () => Promise<string | null> = async () => 'access-2'): {
  fake: FakeSocket;
  options: RealtimeOptions & { refreshAccessToken: jest.Mock; onAccessUnavailable: jest.Mock };
  createSocket: jest.Mock;
} {
  const fake = createFakeSocket();
  const createSocket = jest.fn(() => fake.socket);
  let token = 'access-1';
  const options = {
    url: 'https://api.test',
    getAccessToken: () => token,
    refreshAccessToken: jest.fn(async () => {
      const next = await refresh();
      if (next) token = next;
      return next;
    }),
    onAccessUnavailable: jest.fn(),
    createSocket: createSocket as unknown as RealtimeOptions['createSocket'],
  };
  openRealtime(options);
  return { fake, options, createSocket };
}

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('openRealtime', () => {
  it('sends the token in memory at each (re)connection, over websocket', () => {
    const { createSocket } = setup();
    const [url, opts] = createSocket.mock.calls[0] as [string, { transports: string[]; auth: (cb: (d: object) => void) => void }];
    const sent: object[] = [];
    opts.auth((data) => sent.push(data));
    expect(url).toBe('https://api.test');
    expect(opts.transports).toEqual(['websocket']);
    expect(sent).toEqual([{ token: 'access-1' }]);
  });

  it('TOKEN_INVALID renews once and reconnects; a second rejection in a row is not retried', async () => {
    const { fake, options } = setup();
    fake.emitFromServer('connect_error', rejection('TOKEN_INVALID'));
    await flush();
    expect(options.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fake.connectCalls).toBe(1);

    fake.emitFromServer('connect_error', rejection('TOKEN_INVALID'));
    await flush();
    expect(options.refreshAccessToken).toHaveBeenCalledTimes(1);

    // After a successful connection, a later expiry renews again.
    fake.emitFromServer('connect');
    fake.emitFromServer('connect_error', rejection('TOKEN_INVALID'));
    await flush();
    expect(options.refreshAccessToken).toHaveBeenCalledTimes(2);
  });

  it('a refused renewal does not reconnect (the transport already ended the session)', async () => {
    const { fake, options } = setup(async () => null);
    fake.emitFromServer('connect_error', rejection('TOKEN_INVALID'));
    await flush();
    expect(options.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fake.connectCalls).toBe(0);
  });

  it('SESSION_REVOKED goes to access unavailable and closes the socket', () => {
    const { fake, options } = setup();
    fake.emitFromServer('connect_error', rejection('SESSION_REVOKED'));
    expect(options.onAccessUnavailable).toHaveBeenCalledTimes(1);
    expect(fake.disconnectCalls).toBe(1);
    expect(options.refreshAccessToken).not.toHaveBeenCalled();
  });

  it('a disconnect by the server goes to access unavailable; a network drop does not', () => {
    const { fake, options } = setup();
    fake.emitFromServer('disconnect', 'transport close');
    expect(options.onAccessUnavailable).not.toHaveBeenCalled();
    fake.emitFromServer('disconnect', 'io server disconnect');
    expect(options.onAccessUnavailable).toHaveBeenCalledTimes(1);
  });
});
