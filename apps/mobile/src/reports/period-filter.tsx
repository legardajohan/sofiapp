import { PERIOD_LABEL, REPORT_PERIOD_PRESETS, type PeriodPreset } from '@sofiapp/core';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { DayField } from '@/organizer/date-field';
import { Chips } from '@/components/chips';
import { usePeriodRange, useReportPeriod } from './period.store';

const SHORT_LABEL: Readonly<Partial<Record<PeriodPreset, string>>> = {
  '7d': '7 días',
  '30d': '30 días',
  mes: 'Este mes',
  personalizado: 'Personalizado',
};

const OPTIONS = REPORT_PERIOD_PRESETS.map((p) => ({ value: p, label: SHORT_LABEL[p] ?? PERIOD_LABEL[p] }));

/** The web's period, shared by the four reports (MOB-17 D5). */
export function PeriodFilter(): ReactElement {
  const { preset, from, to, setPreset, setDate } = useReportPeriod();
  const { inverted } = usePeriodRange();
  return (
    <View className="gap-3 py-3">
      <Chips options={OPTIONS} value={preset} onChange={setPreset} label="Periodo" testID="period" scroll />
      {preset === 'personalizado' ? (
        <View className="gap-2 px-4">
          <View className="flex-row gap-2">
            <DayField label="Desde" placeholder="Desde" value={from || null} testID="period-from" onChange={(d) => setDate('from', d)} />
            <DayField label="Hasta" placeholder="Hasta" value={to || null} testID="period-to" onChange={(d) => setDate('to', d)} />
          </View>
          {inverted ? (
            <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
              La fecha final es anterior a la inicial. Mostramos los últimos 30 días hasta que lo corrijas.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
