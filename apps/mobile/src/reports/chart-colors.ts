import { useThemeColors } from '@/theme/use-theme-colors';

export interface ChartColors {
  /** `chart1…chart5`, in fixed order: validated for color blindness in light and dark. */
  series: readonly string[];
  /** «Otros», «Resto»: neutral ink, never a sixth hue. */
  others: string;
  axis: string;
  rule: string;
  label: string;
  /** The card the charts sit on: the 2px gaps and the donut's hole. */
  surface: string;
}

/** The chart colors of the current theme, from the generated tokens (never hardcoded). */
export function useChartColors(): ChartColors {
  const c = useThemeColors();
  return {
    series: [c.chart1, c.chart2, c.chart3, c.chart4, c.chart5],
    others: c.mutedForeground,
    axis: c.border,
    rule: c.border,
    label: c.mutedForeground,
    surface: c.card,
  };
}

/** `hsl(h, s%, l%)` → `hsla(h, s%, l%, alpha)`: the same hue, lighter, for the bars that are not the peak. */
export function withAlpha(color: string, alpha: number): string {
  const m = /^hsl\((.+)\)$/.exec(color);
  return m ? `hsla(${m[1]}, ${alpha})` : color;
}
