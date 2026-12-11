import { useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import { activityApi } from '@/lib/api';
import { createHeartbeat, type Heartbeat } from './heartbeat';

/**
 * Mounts the heartbeat while `enabled` (signed in). Returns the handler the `(app)` layout puts on
 * its root view's `onTouchStart`: it sees every touch without taking the gesture.
 */
export function useActivityHeartbeat(enabled: boolean): () => void {
  const heartbeat = useRef<Heartbeat | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const beat = createHeartbeat({
      send: () => activityApi.heartbeat(),
      now: () => Date.now(),
      setInterval: (fn, ms) => setInterval(fn, ms),
      clearInterval: (id) => clearInterval(id),
    });
    heartbeat.current = beat;
    beat.foreground(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (status) => beat.foreground(status === 'active'));
    return () => {
      subscription.remove();
      beat.stop();
      heartbeat.current = null;
    };
  }, [enabled]);

  return useCallback(() => heartbeat.current?.touch(), []);
}
