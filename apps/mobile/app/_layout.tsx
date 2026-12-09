import '../global.css';
import { PortalHost } from '@rn-primitives/portal';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactElement } from 'react';
import { useAppColorScheme } from '@/theme/color-scheme';
import { NAV_THEME } from '@/theme/nav-theme';

export default function RootLayout(): ReactElement {
  const scheme = useAppColorScheme();
  return (
    <ThemeProvider value={NAV_THEME[scheme]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }} />
      <PortalHost />
    </ThemeProvider>
  );
}
