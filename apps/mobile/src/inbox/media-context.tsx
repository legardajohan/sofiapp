import { resolveMediaUrl } from '@sofiapp/api-client';
import { createContext, useContext } from 'react';
import { getApiUrl } from '@/config/env';

export type ViewerItem = { kind: 'image' | 'video'; url: string; label: string };

export interface ThreadMedia {
  /** Absolute URL of a signed `urlArchivo` (MOB-06 D9). */
  resolve(urlArchivo: string | null): string | null;
  /** A file failed to load: its signed URL may have expired (1 h). Refetches the thread page. */
  onLoadError(): void;
  openViewer(item: ViewerItem): void;
}

export const ThreadMediaContext = createContext<ThreadMedia>({
  resolve: (url) => resolveMediaUrl(getApiUrl(), url),
  onLoadError: () => undefined,
  openViewer: () => undefined,
});

export function useThreadMedia(): ThreadMedia {
  return useContext(ThreadMediaContext);
}
