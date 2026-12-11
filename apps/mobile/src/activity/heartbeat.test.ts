import { ACTIVITY_HEARTBEAT_MS, ACTIVITY_IDLE_MS } from '@sofiapp/core';
import { createHeartbeat } from './heartbeat';

// MOB-10 criterion 8: only in the foreground, with a recent touch, never ahead of time.
describe('createHeartbeat', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function setup() {
    const send = jest.fn(async () => undefined);
    const heartbeat = createHeartbeat({
      send,
      now: () => Date.now(),
      setInterval: (fn, ms) => setInterval(fn, ms),
      clearInterval: (id) => clearInterval(id),
    });
    return { send, heartbeat };
  }

  it('beats every interval in the foreground with a recent touch', () => {
    const { send, heartbeat } = setup();
    heartbeat.foreground(true);
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS);
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('never beats ahead: nothing right after coming to the foreground', () => {
    const { send, heartbeat } = setup();
    heartbeat.foreground(true);
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS - 1);
    expect(send).not.toHaveBeenCalled();
  });

  it('does not beat in the background', () => {
    const { send, heartbeat } = setup();
    heartbeat.foreground(true);
    heartbeat.foreground(false);
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS * 3);
    expect(send).not.toHaveBeenCalled();
  });

  it('stops counting after the idle time without a touch, and resumes on touch', () => {
    const { send, heartbeat } = setup();
    heartbeat.foreground(true);
    jest.advanceTimersByTime(ACTIVITY_IDLE_MS + ACTIVITY_HEARTBEAT_MS);
    const beforeIdle = send.mock.calls.length;
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS * 2);
    expect(send).toHaveBeenCalledTimes(beforeIdle);

    heartbeat.touch();
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS);
    expect(send).toHaveBeenCalledTimes(beforeIdle + 1);
  });

  it('does not beat once stopped (signed out)', () => {
    const { send, heartbeat } = setup();
    heartbeat.foreground(true);
    heartbeat.stop();
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS * 2);
    expect(send).not.toHaveBeenCalled();
  });

  it('ignores a failed beat', async () => {
    const { send, heartbeat } = setup();
    send.mockRejectedValueOnce(new Error('offline'));
    heartbeat.foreground(true);
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS);
    await Promise.resolve();
    jest.advanceTimersByTime(ACTIVITY_HEARTBEAT_MS);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
