import {
  effectiveRange,
  REPORT_DEFAULT_PRESET,
  type EffectiveRange,
  type PeriodPreset,
} from '@sofiapp/core';
import { useMemo } from 'react';
import { create } from 'zustand';

/**
 * The period of the reports (MOB-17 D5). One for the four of them, so going from one report to another
 * keeps it. Not persisted: a new session starts on the default, like the web without `?periodo=`.
 */
interface PeriodState {
  preset: PeriodPreset;
  /** Raw dates of the custom mode (`''` = not chosen). */
  from: string;
  to: string;
  setPreset(preset: PeriodPreset): void;
  setDate(field: 'from' | 'to', value: string): void;
}

export const useReportPeriod = create<PeriodState>((set) => ({
  preset: REPORT_DEFAULT_PRESET,
  from: '',
  to: '',
  setPreset: (preset) => set(preset === 'personalizado' ? { preset } : { preset, from: '', to: '' }),
  setDate: (field, value) => set({ [field]: value } as Pick<PeriodState, 'from' | 'to'>),
}));

/** The range to send, the same the web computes for the same preset and dates. */
export function usePeriodRange(): EffectiveRange {
  const { preset, from, to } = useReportPeriod();
  return useMemo(() => effectiveRange(preset, from, to, new Date()), [preset, from, to]);
}
