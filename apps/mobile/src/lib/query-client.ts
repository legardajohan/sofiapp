import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { bindOnlineManager } from '@/lib/online-manager';

// MOB-05 (apps/mobile/CLAUDE.md §5.3, §5.5): back in the foreground, the server is the source of truth.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function onAppStateChange(status: AppStateStatus): void {
  if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
}

AppState.addEventListener('change', onAppStateChange);

// MOB-06 D8: queries pause without network and resume on their own when it comes back.
bindOnlineManager();
