import type { MediaDTO } from '@sofiapp/shared/inbox';
import { TriangleAlert } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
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

/**
 * The file could not be fetched: the backend's reason, and «Reintentar» (MOB-11 D9). The bubble does
 * not change on its own after the tap: the API puts the file back to `pendiente` and the socket's
 * `message:updated` repaints it.
 */
export function MediaFailed({
  media,
  onRetry,
  retrying = false,
}: {
  media: MediaDTO;
  onRetry?: () => void;
  retrying?: boolean;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <View className="w-60 gap-2 rounded-lg border border-border bg-destructive-subtle p-3">
      <View className="flex-row items-start gap-2">
        <TriangleAlert size={16} color={colors.destructive} style={{ marginTop: 2 }} />
        <Text className="flex-1 text-sm text-foreground">{media.error ?? 'No se pudo descargar el archivo.'}</Text>
      </View>
      {onRetry ? (
        <Button
          variant="outline"
          disabled={retrying}
          onPress={onRetry}
          accessibilityLabel="Reintentar la descarga del archivo"
        >
          <Text className="text-sm">{retrying ? 'Reintentando…' : 'Reintentar'}</Text>
        </Button>
      ) : null}
    </View>
  );
}
