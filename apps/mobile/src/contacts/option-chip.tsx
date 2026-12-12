import type { ContactOptionDTO } from '@sofiapp/shared/contacts';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

/** An interest / objection / role option, painted like a tag (MOB-12). */
export function OptionChip({ option }: { option: Pick<ContactOptionDTO, 'label' | 'color' | 'activo'> }): ReactElement {
  return (
    <View className="flex-row items-center gap-1.5 self-start rounded-full bg-muted px-2 py-0.5">
      {/* The option color is data chosen by the company, not a design token. */}
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: option.color }} />
      <Text className="text-xs text-muted-foreground" numberOfLines={1}>
        {option.activo ? option.label : `${option.label} (archivada)`}
      </Text>
    </View>
  );
}
