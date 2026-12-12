import { ACTIVITY_HEARTBEAT_MS, ACTIVITY_IDLE_MS } from '@sofiapp/core';

type TimerId = ReturnType<typeof setInterval>;

export interface HeartbeatDeps {
  send(): Promise<void>;
  now(): number;
  setInterval(fn: () => void, ms: number): TimerId;
  clearInterval(id: TimerId): void;
}

export interface Heartbeat {
  /** The app came to (or left) the foreground. Coming back counts as interaction. */
  foreground(active: boolean): void;
  /** The user touched the app. */
  touch(): void;
  stop(): void;
}

/**
 * Active time on mobile (HU-REP-06, MOB-10 D7), the same rules as the web tab: while in the foreground
 * and touched within `ACTIVITY_IDLE_MS`, beat every `ACTIVITY_HEARTBEAT_MS`. Each beat says «I was
 * active the last interval», so it never beats ahead: on coming back the cycle restarts and the first
 * beat leaves one interval later. Failures are ignored: a lost beat is an uncounted minute.
 */
export function createHeartbeat(deps: HeartbeatDeps): Heartbeat {
  let lastTouch = deps.now();
  let timer: TimerId | null = null;

  const halt = (): void => {
    if (timer !== null) deps.clearInterval(timer);
    timer = null;
  };

  const tick = (): void => {
    if (deps.now() - lastTouch < ACTIVITY_IDLE_MS) void deps.send().catch(() => undefined);
  };

  return {
    foreground(active) {
      halt();
      if (!active) return;
      lastTouch = deps.now();
      timer = deps.setInterval(tick, ACTIVITY_HEARTBEAT_MS);
    },
    touch() {
      lastTouch = deps.now();
    },
    stop: halt,
  };
}
