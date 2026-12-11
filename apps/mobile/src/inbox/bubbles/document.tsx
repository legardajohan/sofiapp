import { fileFormatLabel, formatFileSize } from '@sofiapp/core';
import type { MediaDTO } from '@sofiapp/shared/inbox';
import { FileText } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useThreadMedia } from '../media-context';

/** Document card: name, format and size; opens with the phone's viewer (MOB-06 D9). */
export function DocumentBubble({ media, outbound }: { media: MediaDTO; outbound: boolean }): ReactElement {
  const colors = useThemeColors();
  const { resolve } = useThreadMedia();
  const url = resolve(media.urlArchivo);
  const name = media.nombreArchivo ?? 'Documento';
  const details = [fileFormatLabel(media.mimeType, media.nombreArchivo)];
  if (media.tamanoBytes !== null) details.push(formatFileSize(media.tamanoBytes));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${details.join(', ')}`}
      accessibilityHint="Abre el documento"
      disabled={!url}
      onPress={() => url && void Linking.openURL(url)}
      className={cn(
        'w-60 flex-row items-center gap-3 rounded-lg p-2.5 active:opacity-80',
        outbound ? 'bg-primary-foreground/15' : 'bg-muted',
      )}
    >
      <View className="h-10 w-10 items-center justify-center rounded-md bg-background">
        <FileText size={20} color={colors.primary} />
      </View>
      <View className="flex-1">
        <Text numberOfLines={2} className={cn('text-sm font-medium', outbound && 'text-primary-foreground')}>
          {name}
        </Text>
        <Text className={cn('text-xs', outbound ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
          {details.join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}
