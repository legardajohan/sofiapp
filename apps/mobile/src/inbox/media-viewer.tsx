import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { X } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ViewerItem } from './media-context';

function VideoContent({ url }: { url: string }): ReactElement {
  const player = useVideoPlayer(url, (p) => p.play());
  return <VideoView player={player} nativeControls style={{ width: '100%', height: '100%' }} contentFit="contain" />;
}

/**
 * Full-screen image or video (MOB-06 D9). Always on black: it is the photo's own frame, in light and
 * dark alike. The video player only exists while the viewer is open.
 */
export function MediaViewer({ item, onClose }: { item: ViewerItem | null; onClose(): void }): ReactElement {
  return (
    <Modal visible={item !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={{ flex: 1, backgroundColor: 'black' }}>
        <View className="flex-row justify-end px-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            onPress={onClose}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-white/20"
          >
            <X size={24} color="white" />
          </Pressable>
        </View>
        <View className="flex-1" accessibilityLabel={item?.label}>
          {item?.kind === 'image' ? (
            <Image source={{ uri: item.url }} contentFit="contain" style={{ width: '100%', height: '100%' }} />
          ) : null}
          {item?.kind === 'video' ? <VideoContent url={item.url} /> : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
