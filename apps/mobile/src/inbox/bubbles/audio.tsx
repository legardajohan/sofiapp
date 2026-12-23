import { formatDuration } from '@sofiapp/core';
import type { MediaDTO } from '@sofiapp/shared/inbox';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Mic, Pause, Play } from 'lucide-react-native';
import { useEffect, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useAudioPlayerStore } from '../audio-player.store';
import { useThreadMedia } from '../media-context';

interface AudioBubbleProps {
  messageId: string;
  media: MediaDTO;
  outbound: boolean;
}

/** Voice note or audio file (MOB-06 D9): one plays at a time across the thread. */
export function AudioBubble({ messageId, media, outbound }: AudioBubbleProps): ReactElement {
  const colors = useThemeColors();
  const { resolve } = useThreadMedia();
  const url = resolve(media.urlArchivo);
  const player = useAudioPlayer(url ? { uri: url } : null);
  const status = useAudioPlayerStatus(player);
  const activeId = useAudioPlayerStore((s) => s.activeId);
  const setActive = useAudioPlayerStore((s) => s.setActive);

  // Another audio started: this one stops.
  useEffect(() => {
    if (activeId !== messageId && status.playing) player.pause();
  }, [activeId, messageId, player, status.playing]);

  // Back to the start at the end, like WhatsApp.
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      void player.seekTo(0);
    }
  }, [player, status.didJustFinish]);

  const total = status.duration > 0 ? status.duration : (media.duracionSegundos ?? 0);
  const progress = total > 0 ? Math.min(status.currentTime / total, 1) : 0;
  const shown = status.playing || status.currentTime > 0 ? status.currentTime : total;
  const kind = media.esNotaDeVoz ? 'Nota de voz' : 'Audio';

  const toggle = (): void => {
    if (!url) return;
    if (status.playing) {
      player.pause();
      return;
    }
    setActive(messageId);
    player.play();
  };

  return (
    <View className="w-60 flex-row items-center gap-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${status.playing ? 'Pausar' : 'Reproducir'} ${kind.toLowerCase()}, ${formatDuration(total)}`}
        disabled={!url}
        onPress={toggle}
        className={cn(
          'h-11 w-11 items-center justify-center rounded-full active:opacity-80',
          media.esNotaDeVoz ? 'bg-nota-voz' : outbound ? 'bg-primary-foreground' : 'bg-primary',
        )}
      >
        {status.playing ? (
          <Pause size={20} color={media.esNotaDeVoz ? colors.notaVozForeground : outbound ? colors.primary : colors.primaryForeground} />
        ) : (
          <Play size={20} color={media.esNotaDeVoz ? colors.notaVozForeground : outbound ? colors.primary : colors.primaryForeground} />
        )}
      </Pressable>
      <View className="flex-1 gap-1.5">
        <View className={cn('h-1 overflow-hidden rounded-full', outbound ? 'bg-primary-foreground/30' : 'bg-muted')}>
          <View
            className={cn('h-1 rounded-full', outbound ? 'bg-primary-foreground' : 'bg-primary')}
            style={{ width: `${progress * 100}%` }}
          />
        </View>
        <View className="flex-row items-center gap-1">
          {media.esNotaDeVoz ? (
            <Mic size={12} color={outbound ? colors.primaryForeground : colors.mutedForeground} />
          ) : null}
          <Text className={cn('text-xs tabular-nums', outbound ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
            {formatDuration(shown)}
          </Text>
        </View>
      </View>
    </View>
  );
}
