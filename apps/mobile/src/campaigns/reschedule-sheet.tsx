import { scheduleOpeningFromError } from '@sofiapp/api-client';
import { deviceTimeZone, formatOpeningTime, localInstant, SCHEDULE_MIN_LEAD_MS, toCivilDay } from '@sofiapp/core';
import type { CampaignDTO } from '@sofiapp/shared/campaigns';
import { Clock } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { mobileErrorMessage } from '@/lib/errors';
import { DayField, TimeField } from '@/organizer/date-field';
import { useThemeColors } from '@/theme/use-theme-colors';
import { campaignsHooks } from './hooks';

function timeOf(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/**
 * Move a scheduled campaign to another day and time (MOB-16 D7). The company's sending hours are
 * checked by the server: an hour outside them comes back as a 422 with the next opening, offered
 * with one tap (it is almost always an AM/PM mix-up). Mounted only while open.
 */
export function RescheduleSheet({ campaign, onClose }: { campaign: CampaignDTO; onClose(): void }): ReactElement {
  const colors = useThemeColors();
  const reschedule = campaignsHooks.useReschedule();
  const [initial] = useState(() => (campaign.programadaPara ? new Date(campaign.programadaPara) : new Date()));
  const [day, setDay] = useState(() => toCivilDay(initial));
  const [time, setTime] = useState(() => timeOf(initial));
  const [openedAt] = useState(() => Date.now());
  // The 422's next opening; `null` = outside the hours with no opening in sight. Cleared on change.
  const [opening, setOpening] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const chosen = localInstant(day, time);
  const tooSoon = chosen.getTime() - openedAt < SCHEDULE_MIN_LEAD_MS;
  const unchanged = campaign.programadaPara !== null && chosen.getTime() === new Date(campaign.programadaPara).getTime();
  const canSubmit = !tooSoon && !unchanged && opening === undefined && !reschedule.isPending;

  function change(next: { day?: string; time?: string }): void {
    if (next.day) setDay(next.day);
    if (next.time) setTime(next.time);
    setOpening(undefined);
    setError(null);
  }

  function applyOpening(iso: string): void {
    const date = new Date(iso);
    change({ day: toCivilDay(date), time: timeOf(date) });
  }

  function submit(): void {
    reschedule.mutate(
      { id: campaign.id, changes: { programadaPara: chosen.toISOString() } },
      {
        onSuccess: onClose,
        onError: (e) => {
          const next = scheduleOpeningFromError(e);
          if (next !== undefined) setOpening(next);
          else setError(mobileErrorMessage(e, 'No se pudo reprogramar la campaña.'));
        },
      },
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Reprogramar campaña"
      footer={
        <Button testID="reschedule-submit" disabled={!canSubmit} onPress={submit}>
          <Text>{reschedule.isPending ? 'Reprogramando…' : 'Reprogramar'}</Text>
        </Button>
      }
    >
      <View className="gap-4 pt-1">
        <Text className="text-sm text-muted-foreground">
          «{campaign.nombre}». Los contactos se cuentan a la hora nueva, con los mismos filtros.
        </Text>
        <View className="flex-row gap-2">
          <DayField label="Nueva fecha" value={day} testID="reschedule-day" onChange={(d) => change({ day: d })} />
          <TimeField label="Nueva hora" value={time} testID="reschedule-time" onChange={(t) => change({ time: t })} />
        </View>

        {tooSoon ? (
          <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
            Elige una hora al menos 2 minutos en el futuro.
          </Text>
        ) : null}

        {opening !== undefined ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            testID="reschedule-outside-hours"
            className="gap-2 rounded-lg border border-border bg-muted p-3"
          >
            <View className="flex-row gap-2">
              <Clock size={16} color={colors.secondaryForeground} />
              <Text className="flex-1 text-sm text-secondary-foreground">
                A esa hora no salen campañas: está fuera del horario de envío de tu empresa.
              </Text>
            </View>
            {opening ? (
              <Button variant="outline" testID="reschedule-use-opening" onPress={() => applyOpening(opening)}>
                <Text>Usar {formatOpeningTime(opening, deviceTimeZone())}</Text>
              </Button>
            ) : null}
          </View>
        ) : null}

        {error ? (
          <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}
