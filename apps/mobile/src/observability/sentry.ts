import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { getSentryDsn } from '@/config/env';
import { useSessionStore } from '@/session/session.store';
import { scrubBreadcrumb, scrubEvent } from './scrub';

// MOB-08 D8: crash reports. Without a DSN (local dev, tests) Sentry never starts.

let started = false;

export function initSentry(): boolean {
  const dsn = getSentryDsn();
  if (!dsn || started) return started;
  started = true;
  const extra = Constants.expoConfig?.extra as { appVariant?: string } | undefined;
  Sentry.init({
    dsn,
    environment: extra?.appVariant ?? 'development',
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
  // The user travels only as its opaque id, never name or email.
  useSessionStore.subscribe((state, previous) => {
    if (state.user?.sub === previous.user?.sub) return;
    Sentry.setUser(state.user ? { id: state.user.sub } : null);
  });
  return true;
}
