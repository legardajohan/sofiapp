import type { MediaDTO } from '@sofiapp/shared/inbox';
import { Image } from 'expo-image';
import type { ReactElement } from 'react';
import { Pressable } from 'react-native';
import { useThreadMedia } from '../media-context';

interface ImageBubbleProps {
  messageId: string;
  media: MediaDTO;
  label: string;
  sticker?: boolean;
}

/**
 * Image or sticker (MOB-06 D9). The box has a fixed ratio before the file loads, so a burst of
 * photos never pushes the thread around; tapping opens the full-screen viewer.
 */
export function ImageBubble({ messageId, media, label, sticker = false }: ImageBubbleProps): ReactElement {
  const { resolve, onLoadError, openViewer } = useThreadMedia();
  const url = resolve(media.urlArchivo);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={label}
      accessibilityHint="Abre la imagen en pantalla completa"
      disabled={!url}
      onPress={() => url && openViewer({ kind: 'image', url, label })}
      className={sticker ? 'h-40 w-40' : 'aspect-[4/3] w-60 overflow-hidden rounded-xl bg-muted'}
    >
      <Image
        source={url ? { uri: url } : null}
        recyclingKey={messageId}
        contentFit={sticker ? 'contain' : 'cover'}
        transition={120}
        onError={onLoadError}
        style={{ width: '100%', height: '100%' }}
      />
    </Pressable>
  );
}
