import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

// MOB-06 D8 (apps/mobile/CLAUDE.md §5.3): TanStack Query's `onlineManager` follows NetInfo. Offline,
// queries pause and keep their cached data; back online, they refetch on their own.

/** `null` means "not known yet": treated as online so the first launch never starts offline. */
export function isOnline(state: Pick<NetInfoState, 'isConnected'>): boolean {
  return state.isConnected !== false;
}

export function bindOnlineManager(): void {
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => setOnline(isOnline(state))),
  );
}

/** Whether the app has network, as TanStack Query sees it. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  );
}
