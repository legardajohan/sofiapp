import type { ContactOptionDTO } from '@sofiapp/shared/contacts';
import { Check, ChevronDown } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { OptionChip } from '../option-chip';

interface OptionSelectProps {
  label: string;
  /** All options of the catalog, archived included. */
  options: ContactOptionDTO[];
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

/**
 * Pick an interest, objection or role from the company's catalog (MOB-12 D7). Archived options are
 * not offered, but the current one still shows even when it was archived. Creating options stays
 * on the web.
 */
export function OptionSelect({ label, options, value, onChange, disabled = false }: OptionSelectProps): ReactElement {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const current = value === null ? undefined : options.find((o) => o.key === value);
  const offered = options.filter((o) => o.activo || o.key === value).sort((a, b) => a.orden - b.orden);

  function choose(next: string | null): void {
    setOpen(false);
    if (next !== value) onChange(next);
  }

  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? value ?? 'sin elegir'}`}
        accessibilityHint="Abre la lista para elegir"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        className="min-h-12 flex-row items-center gap-2 rounded-md border border-input bg-background px-3 active:bg-accent"
      >
        <View className="flex-1">
          {current ? (
            <OptionChip option={current} />
          ) : (
            <Text className="text-muted-foreground">{value ?? 'Sin elegir'}</Text>
          )}
        </View>
        <ChevronDown size={18} color={colors.mutedForeground} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <View accessibilityRole="radiogroup">
          {[null, ...offered].map((option) => {
            const key = option?.key ?? null;
            const on = key === value;
            return (
              <Pressable
                key={key ?? 'none'}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={option?.label ?? 'Sin elegir'}
                onPress={() => choose(key)}
                className="min-h-12 flex-row items-center gap-3 rounded-xl px-2 active:bg-accent"
              >
                {/* The option color is the company's data, not a UI token. */}
                {option ? (
                  <View className="h-3 w-3 rounded-full" style={{ backgroundColor: option.color }} />
                ) : (
                  <View className="h-3 w-3" />
                )}
                <Text className={option ? 'flex-1 text-base' : 'flex-1 text-base text-muted-foreground'}>
                  {option ? (option.activo ? option.label : `${option.label} (archivada)`) : 'Sin elegir'}
                </Text>
                {on ? <Check size={20} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}
