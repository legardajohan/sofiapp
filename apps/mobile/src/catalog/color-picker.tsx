import { CATALOG_COLOR_PRESETS, tagColors } from '@sofiapp/core';
import { Check } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useAppColorScheme } from '@/theme/color-scheme';
import { useThemeColors } from '@/theme/use-theme-colors';

/**
 * The tenant color of a stage or a tag, painted as the CRM paints it: background composed over the
 * surface and text adjusted to WCAG AA in the active theme (`tagColors`, the same as the web).
 */
export function CatalogChip({ label, color }: { label: string; color: string }): ReactElement {
  const scheme = useAppColorScheme();
  const chip = tagColors(color, scheme);
  return (
    <View
      className="max-w-full flex-row items-center gap-1.5 self-start rounded-full border px-2.5 py-1"
      style={{ backgroundColor: chip.bg, borderColor: chip.border }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no"
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: color }}
      />
      <Text numberOfLines={1} className="text-sm font-medium" style={{ color: chip.fg }}>
        {label}
      </Text>
    </View>
  );
}

/**
 * The 8 colors shared with the web (MOB-15 D4). No free hex on the phone. Each swatch is a 44 pt
 * radio; below, the chip previews the name exactly as lists and the board will show it.
 */
export function ColorPicker({
  value,
  onChange,
  previewLabel,
  disabled,
}: {
  value: string;
  onChange(hex: string): void;
  /** The name being typed, shown in the preview chip. */
  previewLabel: string;
  disabled?: boolean;
}): ReactElement {
  const colors = useThemeColors();
  const selected = value.toUpperCase();
  return (
    <View className="gap-3">
      <Text className="text-sm font-medium">Color</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Color" className="flex-row flex-wrap gap-2">
        {CATALOG_COLOR_PRESETS.map((preset) => {
          const on = preset.hex === selected;
          return (
            <Pressable
              key={preset.hex}
              testID={`color-${preset.hex}`}
              accessibilityRole="radio"
              accessibilityLabel={preset.name}
              accessibilityState={{ checked: on, disabled }}
              disabled={disabled}
              onPress={() => onChange(preset.hex)}
              className={`h-11 w-11 items-center justify-center rounded-full active:scale-95 ${
                on ? 'border-2 border-foreground' : 'border border-border'
              }`}
            >
              <View className="h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: preset.hex }}>
                {on ? <Check size={18} color={colors.primaryForeground} strokeWidth={3} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View accessibilityLabel={`Vista previa: ${previewLabel || 'sin nombre'}`} className="gap-1.5">
        <Text className="text-sm text-muted-foreground">Así se verá</Text>
        <CatalogChip label={previewLabel.trim() || 'Sin nombre'} color={value} />
      </View>
    </View>
  );
}
