import '../global.css';
import { PortalHost } from '@rn-primitives/portal';
import * as Sentry from '@sentry/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactElement } from 'react';
import { queryClient } from '@/lib/query-client';
import { usePushResponses } from '@/notifications/use-push-handlers';
import { initSentry } from '@/observability/sentry';
import { bootstrap } from '@/session/session-actions';
import { useSessionStore } from '@/session/session.store';
import { useAppColorScheme } from '@/theme/color-scheme';
import { NAV_THEME } from '@/theme/nav-theme';
import { loadThemePreference } from '@/theme/theme-preference';

// MOB-08: crash reports from the first line (no-op without a DSN).
initSentry();

// MOB-10: the theme chosen in Ajustes, read while the splash is still up.
void loadThemePreference();

// Keep the splash until the first session check answers.
void SplashScreen.preventAutoHideAsync();

/**
 * MOB-05 D7: one place decides which screens are reachable, from the session status. When a guard
 * turns false, expo-router leaves that screen for the first reachable one.
 */
function RootLayout(): ReactElement {
  const scheme = useAppColorScheme();
  const status = useSessionStore((s) => s.status);
  // MOB-08 D4: a tapped push is stored from the first frame, also the one that launched the app.
  usePushResponses();

  useEffect(() => {
    void bootstrap();
  }, []);

  useEffect(() => {
    if (status !== 'booting') void SplashScreen.hideAsync();
  }, [status]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={NAV_THEME[scheme]}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={status === 'booting' || status === 'offline'}>
            <Stack.Screen name="starting" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'update-required'}>
            <Stack.Screen name="update-required" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'access-unavailable'}>
            <Stack.Screen name="access-unavailable" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'signed-out'}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'signed-in' || status === 'needs-ai-consent'}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
        </Stack>
        <PortalHost />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default Sentry.wrap(RootLayout);
