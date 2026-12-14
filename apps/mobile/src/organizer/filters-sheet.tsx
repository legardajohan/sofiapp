import { groupByRole } from '@sofiapp/core';
import { X } from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { inboxHooks } from '@/inbox/hooks';
import { useThemeColors } from '@/theme/use-theme-colors';
import { DayField } from './date-field';
import { activeFiltersCount, useOrganizerFilters } from './filters.store';

/** «Any responsible»; never sent to the API. */
const ALL = '__all__';

function Group({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="text-sm font-semibold text-muted-foreground">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * The Organizer's filters (MOB-13 D4), the web's three: scheduled day range, responsible (the note's
 * author) and contact. The contact comes from a pending task's detail («Ver pendientes de este
 * contacto»); here it only shows and can be removed. Each choice applies at once.
 */
export function FiltersSheet({ open, onClose }: { open: boolean; onClose(): void }): ReactElement {
  const colors = useThemeColors();
  const { filters, clientName, update, clear } = useOrganizerFilters();
  const users = inboxHooks.useTenantUsers({ includeInactive: true });
  const sections = groupByRole(users.data ?? [], { includeInactive: true });
  const count = activeFiltersCount(filters);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filtros"
      footer={
        <View className="flex-row gap-2">
          {count > 0 ? (
            <Button variant="outline" className="flex-1" onPress={clear} accessibilityLabel="Quitar todos los filtros">
              <Text>Limpiar</Text>
            </Button>
          ) : null}
          <Button className="flex-1" onPress={onClose}>
            <Text>Ver pendientes</Text>
          </Button>
        </View>
      }
    >
      <View className="gap-6 pt-2">
        <Group title="Fecha programada">
          <View className="flex-row gap-2">
            <DayField
              label="Desde"
              placeholder="Desde"
              value={filters.desde ?? null}
              testID="filter-from"
              onChange={(desde) => update({ desde })}
            />
            <DayField
              label="Hasta"
              placeholder="Hasta"
              value={filters.hasta ?? null}
              testID="filter-to"
              onChange={(hasta) => update({ hasta })}
            />
          </View>
          {filters.desde || filters.hasta ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => update({ desde: undefined, hasta: undefined })}
              className="min-h-11 justify-center self-start"
            >
              <Text className="text-sm text-primary">Quitar las fechas</Text>
            </Pressable>
          ) : null}
        </Group>

        {filters.clienteId ? (
          <Group title="Contacto">
            <View className="flex-row items-center gap-2 self-start rounded-full bg-muted pl-3">
              <Text className="text-sm">{clientName ?? 'Un contacto'}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quitar el filtro de contacto"
                onPress={() => update({ clienteId: undefined })}
                className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
              >
                <X size={16} color={colors.mutedForeground} />
              </Pressable>
            </View>
          </Group>
        ) : null}

        <Group title="Responsable">
          <RadioGroup
            value={filters.responsableId ?? ALL}
            onValueChange={(v) => update({ responsableId: v === ALL ? undefined : v })}
          >
            <RadioGroupOption value={ALL} label="Cualquier responsable" />
            {sections.map((section) => (
              <View key={section.key} className="gap-1 pt-2">
                <Text className="px-2 text-xs font-medium text-muted-foreground">{section.label}</Text>
                {section.users.map((u) => (
                  <RadioGroupOption key={u.id} value={u.id} label={u.nombre} />
                ))}
              </View>
            ))}
          </RadioGroup>
        </Group>
      </View>
    </Sheet>
  );
}
