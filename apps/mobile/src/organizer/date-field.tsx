import { dayLabel, fromCivilDay, toCivilDay } from '@sofiapp/core';
import NativeDateTimePicker from '@expo/ui/community/datetime-picker';
import { CalendarDays, Clock } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

/** `HH:mm` → today at that time, for the picker. */
function timeToDate(time: string): Date {
  const date = new Date();
  const [h, m] = time.split(':').map(Number) as [number, number];
  date.setHours(h, m, 0, 0);
  return date;
}

function dateToTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

interface PickerFieldProps {
  /** What it is, for the screen reader («Desde», «Nueva fecha»…). */
  label: string;
  testID: string;
  disabled?: boolean;
}

interface DayFieldProps extends PickerFieldProps {
  /** Civil day `YYYY-MM-DD`, or `null` when not chosen. */
  value: string | null;
  placeholder?: string;
  onChange(day: string): void;
}

/**
 * A day chosen with the native picker of `@expo/ui` (MOB-13 D6; a dialog on Android, inline on iOS),
 * mounted only while open, like the notes' schedule (MOB-12).
 */
export function DayField({ label, value, placeholder = 'Elegir fecha', onChange, testID, disabled }: DayFieldProps): ReactElement {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const shown = value ? dayLabel(value) : placeholder;
  return (
    <View className="flex-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        accessibilityHint="Abre el calendario"
        disabled={disabled}
        testID={testID}
        onPress={() => setOpen(true)}
        className="min-h-11 flex-row items-center gap-2 rounded-md border border-input bg-background px-3 active:bg-accent"
      >
        <CalendarDays size={18} color={colors.mutedForeground} />
        <Text className={value ? 'text-sm' : 'text-sm text-muted-foreground'}>{shown}</Text>
      </Pressable>
      {open ? (
        <NativeDateTimePicker
          testID={`${testID}-picker`}
          mode="date"
          presentation="dialog"
          value={value ? fromCivilDay(value) : new Date()}
          accentColor={colors.primary}
          onValueChange={(_event, date) => {
            setOpen(false);
            onChange(toCivilDay(date));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

interface TimeFieldProps extends PickerFieldProps {
  /** `HH:mm`. */
  value: string;
  onChange(time: string): void;
}

export function TimeField({ label, value, onChange, testID, disabled }: TimeFieldProps): ReactElement {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <View className="flex-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint="Abre el reloj"
        disabled={disabled}
        testID={testID}
        onPress={() => setOpen(true)}
        className="min-h-11 flex-row items-center gap-2 rounded-md border border-input bg-background px-3 active:bg-accent"
      >
        <Clock size={18} color={colors.mutedForeground} />
        <Text className="text-sm" style={{ fontVariant: ['tabular-nums'] }}>
          {value}
        </Text>
      </Pressable>
      {open ? (
        <NativeDateTimePicker
          testID={`${testID}-picker`}
          mode="time"
          presentation="dialog"
          value={timeToDate(value)}
          accentColor={colors.primary}
          onValueChange={(_event, date) => {
            setOpen(false);
            onChange(dateToTime(date));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}
