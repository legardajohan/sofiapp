import { ORGANIZER_STATE_LABEL } from '@sofiapp/core';
import type { OrganizerState } from '@sofiapp/shared/organizer';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

// Color only says urgency, as on the web: red for overdue, green for closed, a soft primary for
// rescheduled and neutral for what is not due yet.
const BOX: Record<OrganizerState, string> = {
  pendiente: 'border-border bg-muted',
  vencido: 'border-destructive/20 bg-destructive-subtle',
  pospuesto: 'border-primary/20 bg-primary/10',
  cerrado: 'border-success/20 bg-success-subtle',
};
const LABEL: Record<OrganizerState, string> = {
  pendiente: 'text-muted-foreground',
  vencido: 'text-destructive',
  pospuesto: 'text-primary',
  cerrado: 'text-success',
};

export function StateBadge({ state }: { state: OrganizerState }): ReactElement {
  return (
    <View className={cn('self-start rounded-md border px-1.5 py-px', BOX[state])}>
      <Text className={cn('text-xs font-medium', LABEL[state])}>{ORGANIZER_STATE_LABEL[state]}</Text>
    </View>
  );
}
