import type { Socket } from 'socket.io-client';

type Listener = (...args: unknown[]) => void;

/** A Socket.IO client double: records listeners and lets the test fire server events. */
export interface FakeSocket {
  socket: Socket;
  connected: boolean;
  connectCalls: number;
  disconnectCalls: number;
  emitFromServer(event: string, ...args: unknown[]): void;
  listenerCount(event: string): number;
}

export function createFakeSocket(): FakeSocket {
  const listeners = new Map<string, Set<Listener>>();
  const fake: FakeSocket = {
    connected: false,
    connectCalls: 0,
    disconnectCalls: 0,
    emitFromServer(event, ...args) {
      for (const listener of listeners.get(event) ?? []) listener(...args);
    },
    listenerCount: (event) => listeners.get(event)?.size ?? 0,
    socket: undefined as unknown as Socket,
  };
  const socket = {
    get connected() {
      return fake.connected;
    },
    on(event: string, listener: Listener) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(listener);
      return socket;
    },
    off(event: string, listener: Listener) {
      listeners.get(event)?.delete(listener);
      return socket;
    },
    removeAllListeners() {
      listeners.clear();
      return socket;
    },
    connect() {
      fake.connectCalls += 1;
      return socket;
    },
    disconnect() {
      fake.disconnectCalls += 1;
      fake.connected = false;
      return socket;
    },
  };
  fake.socket = socket as unknown as Socket;
  return fake;
}
