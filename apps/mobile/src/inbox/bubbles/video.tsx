import { formatDuration } from '@sofiapp/core';
import type { MediaDTO } from '@sofiapp/shared/inbox';
import { Play } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThreadMedia } from '../media-context';

/** A video card; the player opens in the viewer, never inline in a scrolling list (MOB-06 D9). */
export function VideoBubble({ media, label }: { media: MediaDTO; label: string }): ReactElement {
  const { resolve, openViewer } = useThreadMedia();
  const url = resolve(media.urlArchivo);
  const duration = media.duracionSegundos !== null ? formatDuration(media.duracionSegundos) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={duration ? `${label}, ${duration}` : label}
      accessibilityHint="Reproduce el video"
      disabled={!url}
      onPress={() => url && openViewer({ kind: 'video', url, label })}
      className="aspect-video w-60 items-center justify-center overflow-hidden rounded-xl bg-black active:opacity-80"
    >
      <View className="h-12 w-12 items-center justify-center rounded-full bg-white/90">
        <Play size={22} color="black" fill="black" />
      </View>
      {duration ? (
        <View className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5">
          <Text className="text-xs text-white">{duration}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
