import type { MediaDTO } from '@sofiapp/shared/inbox';
import { TriangleAlert } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

/** The file is still downloading: the space is reserved so the thread does not jump when it lands. */
export function MediaPending({ label }: { label: string }): ReactElement {
  return (
    <View className="w-60 gap-1.5" accessibilityLabel={label}>
      <View className="aspect-[4/3] w-full rounded-lg bg-muted" />
      <Text className="text-xs text-muted-foreground">{label}</Text>
    </View>
  );
}

/** The file could not be fetched: the backend's reason, so the advisor can ask for it again. */
export function MediaFailed({ media }: { media: MediaDTO }): ReactElement {
  const colors = useThemeColors();
  return (
    <View className="w-60 flex-row items-start gap-2 rounded-lg border border-border bg-destructive-subtle p-3">
      <TriangleAlert size={16} color={colors.destructive} />
      <Text className="flex-1 text-sm text-foreground">{media.error ?? 'No se pudo descargar el archivo.'}</Text>
    </View>
  );
}
