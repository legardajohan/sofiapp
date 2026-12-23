import { dayLabel, fromCivilDay, toCivilDay } from '@sofiapp/core';
import { REMINDER_LEAD_MINUTES, type ReminderLeadMinutes } from '@sofiapp/shared/contacts';
import NativeDateTimePicker from '@expo/ui/community/datetime-picker';
import { CalendarDays, Clock } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

const LEAD_LABEL: Record<ReminderLeadMinutes, string> = { 0: 'A la hora', 5: '5 min antes', 10: '10 min antes' };

/** `HH:mm` → a `Date` of today at that time, for the picker. */
function timeToDate(time: string | null): Date {
  const date = new Date();
  if (time) {
    const [h, m] = time.split(':').map(Number) as [number, number];
    date.setHours(h, m, 0, 0);
  }
  return date;
}

function dateToTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

interface PendingScheduleProps {
  /** Civil day `YYYY-MM-DD`; `null` = not chosen, the backend makes it today. */
  day: string | null;
  /** `HH:mm`; `null` = all day. */
  time: string | null;
  lead: ReminderLeadMinutes;
  onDayChange: (day: string) => void;
  onTimeChange: (time: string | null) => void;
  onLeadChange: (lead: ReminderLeadMinutes) => void;
  disabled?: boolean;
}

/**
 * Day, time and «remind me» of a pending note (MOB-12 D10, HU-PDF-01 A1, HU-PDF-02 A1). The native
 * picker of `@expo/ui` opens on demand: a dialog on Android, inline on iOS. Choosing closes it.
 */
export function PendingSchedule({
  day,
  time,
  lead,
  onDayChange,
  onTimeChange,
  onLeadChange,
  disabled = false,
}: PendingScheduleProps): ReactElement {
  const colors = useThemeColors();
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const shownDay = day ?? toCivilDay(new Date());

  return (
    <View className="gap-3 rounded-md bg-muted p-3">
      <View className="flex-row gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Fecha del pendiente: ${dayLabel(shownDay)}`}
          accessibilityHint="Abre el calendario"
          disabled={disabled}
          onPress={() => setPicker('date')}
          className="min-h-11 flex-1 flex-row items-center gap-2 rounded-md border border-input bg-background px-3 active:bg-accent"
        >
          <CalendarDays size={18} color={colors.mutedForeground} />
          <Text className="text-sm">{dayLabel(shownDay)}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={time ? `Hora del pendiente: ${time}` : 'Hora del pendiente: todo el día'}
          accessibilityHint="Abre el reloj"
          disabled={disabled}
          onPress={() => setPicker('time')}
          className="min-h-11 flex-1 flex-row items-center gap-2 rounded-md border border-input bg-background px-3 active:bg-accent"
        >
          <Clock size={18} color={colors.mutedForeground} />
          <Text className="text-sm">{time ?? 'Todo el día'}</Text>
        </Pressable>
      </View>
      {time ? (
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => onTimeChange(null)}
          className="min-h-11 justify-center self-start"
          hitSlop={4}
        >
          <Text className="text-sm text-primary">Quitar la hora (todo el día)</Text>
        </Pressable>
      ) : null}
      <View className="gap-1.5">
        <Text nativeID="reminder-lead" className="text-sm text-muted-foreground">
          Recordarme
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabelledBy="reminder-lead" className="flex-row gap-2">
          {REMINDER_LEAD_MINUTES.map((minutes) => {
            const on = minutes === lead;
            return (
              <Pressable
                key={minutes}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled }}
                disabled={disabled}
                onPress={() => onLeadChange(minutes)}
                className={
                  on
                    ? 'min-h-11 flex-1 items-center justify-center rounded-md bg-primary px-2'
                    : 'min-h-11 flex-1 items-center justify-center rounded-md border border-input bg-background px-2 active:bg-accent'
                }
              >
                <Text className={on ? 'text-sm font-medium text-primary-foreground' : 'text-sm'}>{LEAD_LABEL[minutes]}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {picker ? (
        <NativeDateTimePicker
          testID={picker === 'date' ? 'pending-day-picker' : 'pending-time-picker'}
          mode={picker}
          presentation="dialog"
          value={picker === 'date' ? fromCivilDay(shownDay) : timeToDate(time)}
          accentColor={colors.primary}
          onValueChange={(_event, value) => {
            setPicker(null);
            if (picker === 'date') onDayChange(toCivilDay(value));
            else onTimeChange(dateToTime(value));
          }}
          onDismiss={() => setPicker(null)}
        />
      ) : null}
    </View>
  );
}
