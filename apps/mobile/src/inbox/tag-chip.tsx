import type { TagDTO } from '@sofiapp/shared/inbox';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

/** A tag as the inbox paints it (MOB-06); shared with the thread's intent strip since MOB-11. */
export function TagChip({ tag }: { tag: TagDTO }): ReactElement {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-muted px-2 py-0.5">
      {/* The tag color is data chosen by the administrator, not a design token. */}
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />
      <Text className="text-xs text-muted-foreground" numberOfLines={1}>
        {tag.nombre}
      </Text>
    </View>
  );
}
