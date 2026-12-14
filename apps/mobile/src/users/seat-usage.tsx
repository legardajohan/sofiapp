import { isSeatFull, seatLabel } from '@sofiapp/core';
import type { SeatUsageDTO } from '@sofiapp/shared/users';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/**
 * How many seats are taken (MOB-18 D5): «Usuarios activos: X de Y». Never «plan», price or upgrade
 * (ADR 0027 D6); a full seat only says how to free one.
 */
export function SeatUsage({ seats }: { seats: SeatUsageDTO }): ReactElement {
  const usersFull = isSeatFull(seats.usuarios);
  const adminsFull = isSeatFull(seats.administradores);
  return (
    <View testID="users-seats" className="gap-1 px-4 pb-1 pt-3">
      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        <Text className={cn('text-sm tabular-nums', usersFull ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
          {seatLabel('usuarios', seats.usuarios)}
        </Text>
        <Text className={cn('text-sm tabular-nums', adminsFull ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
          {seatLabel('administradores', seats.administradores)}
        </Text>
      </View>
      {usersFull ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-muted-foreground">
          Para dar de alta a otra persona, desactiva o elimina a alguien.
        </Text>
      ) : null}
    </View>
  );
}
