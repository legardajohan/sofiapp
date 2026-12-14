import type { ManageablePending } from '@sofiapp/shared/organizer';
import { scheduleLabel } from '@sofiapp/core';
import { Check } from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { inboxHooks } from '@/inbox/hooks';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

/** Same cap as the conversation's tags (`PATCH /conversations/:id/tags`). */
export const MAX_TAGS = 20;
/** The API's limits for a reason's text (`textoMotivo` of the backend). */
export const REASON_MIN = 3;
export const REASON_MAX = 500;

/** Which pending task the form acts on: its contact, what it says and when it was due. */
export function PendingSummary({ pending }: { pending: ManageablePending }): ReactElement {
  return (
    <View className="gap-0.5 rounded-md bg-muted p-3">
      <Text className="text-sm font-semibold">{pending.clienteNombre}</Text>
      <Text className="text-sm" numberOfLines={3}>
        {pending.descripcion}
      </Text>
      <Text className="text-xs text-muted-foreground">{scheduleLabel(pending.programadoDia, pending.programadoHora)}</Text>
    </View>
  );
}

export function FormGroup({ title, hint, children }: { title: string; hint?: string; children: ReactNode }): ReactElement {
  return (
    <View className="gap-1.5">
      <Text accessibilityRole="header" className="text-sm font-semibold">
        {title}
      </Text>
      {hint ? <Text className="text-xs text-muted-foreground">{hint}</Text> : null}
      {children}
    </View>
  );
}

/** A checkbox row of 48 pt: label on the left, the box on the right. */
export function CheckRow({
  label,
  checked,
  onPress,
  testID,
}: {
  label: string;
  checked: boolean;
  onPress(): void;
  testID?: string;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      className="min-h-12 flex-row items-center gap-3 rounded-xl px-2 active:bg-accent"
    >
      <Text className="flex-1 text-base">{label}</Text>
      <View className={checked ? 'h-6 w-6 items-center justify-center rounded-md bg-primary' : 'h-6 w-6 rounded-md border border-input'}>
        {checked ? <Check size={16} color={colors.primaryForeground} /> : null}
      </View>
    </Pressable>
  );
}

/**
 * Tags to add to the contact while handling the pending task (optional, as on the web). Chips that
 * wrap, so a company with many tags still fits without a second screen.
 */
export function TagPicker({ selected, onToggle }: { selected: ReadonlySet<string>; onToggle(id: string): void }): ReactElement | null {
  const tags = inboxHooks.useTags();
  const all = tags.data ?? [];
  if (all.length === 0) return null;
  return (
    <FormGroup title="Etiquetar al contacto" hint="Opcional. Se suman a las que ya tiene.">
      <View className="flex-row flex-wrap gap-2">
        {all.map((tag) => {
          const on = selected.has(tag.id);
          return (
            <Pressable
              key={tag.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !on && selected.size >= MAX_TAGS }}
              accessibilityLabel={tag.nombre}
              onPress={() => onToggle(tag.id)}
              className={cn(
                'min-h-11 flex-row items-center gap-1.5 rounded-full border px-3',
                on ? 'border-primary bg-primary/10' : 'border-border bg-background active:bg-accent',
              )}
            >
              {/* The tag's own color is data chosen by the company, not a UI token. */}
              <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tag.color }} />
              <Text className={on ? 'text-sm font-medium text-primary' : 'text-sm'}>{tag.nombre}</Text>
            </Pressable>
          );
        })}
      </View>
    </FormGroup>
  );
}

/** Toggle one id in a set, up to `max`. */
export function toggleIn(set: ReadonlySet<string>, id: string, max = Number.POSITIVE_INFINITY): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else if (next.size < max) next.add(id);
  return next;
}
