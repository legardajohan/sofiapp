import { groupByRole } from '@sofiapp/core';
import { ESTADOS_COMERCIALES, type EstadoComercial, type FiltroBandeja } from '@sofiapp/shared/inbox';
import type { ReactElement, ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { inboxHooks } from './hooks';
import { STATUS_LABEL, VIEW_LABEL, type InboxFiltersControl } from './inbox-filters.store';

/** "Any value" option of the optional filters; never sent to the API. */
const ALL = '__all__';
/** The literal the API expects in `?asignadoA=` (not a UI sentinel). */
const UNASSIGNED = 'sin_asignar';

const VIEWS: readonly FiltroBandeja[] = ['todos', 'mios', 'sin_asignar', 'sofi'];

interface InboxFiltersSheetProps {
  open: boolean;
  onClose(): void;
  control: InboxFiltersControl;
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <View className="gap-1">
      <Text accessibilityRole="header" className="px-2 text-sm font-semibold text-muted-foreground">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * The inbox filters (MOB-06 D1): the same four as the web. Each choice applies at once, so the list
 * behind is already right when the sheet closes.
 */
export function InboxFiltersSheet({ open, onClose, control }: InboxFiltersSheetProps): ReactElement {
  const insets = useSafeAreaInsets();
  const tags = inboxHooks.useTags();
  const users = inboxHooks.useTenantUsers({ includeInactive: true });
  const { filters, update, clear, activeCount } = control;
  const userSections = groupByRole(users.data ?? [], { includeInactive: true });

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar filtros"
          onPress={onClose}
          className="absolute inset-0 bg-black/50"
        />
        <View
          accessibilityViewIsModal
          className="max-h-[85%] rounded-t-2xl border-t border-border bg-background"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="min-h-14 flex-row items-center justify-between px-6 pt-2">
            <Text accessibilityRole="header" className="text-xl font-semibold">
              Filtros
            </Text>
            {activeCount > 0 ? (
              <Button variant="ghost" onPress={clear} accessibilityLabel="Quitar todos los filtros">
                <Text>Limpiar</Text>
              </Button>
            ) : null}
          </View>

          <ScrollView contentContainerClassName="gap-6 px-4 pb-4">
            <Section title="Vista">
              <RadioGroup value={filters.filtro} onValueChange={(v) => update({ filtro: v as FiltroBandeja })}>
                {VIEWS.map((view) => (
                  <RadioGroupOption key={view} value={view} label={VIEW_LABEL[view]} />
                ))}
              </RadioGroup>
            </Section>

            <Section title="Estado">
              <RadioGroup
                value={filters.estado ?? ALL}
                onValueChange={(v) => update({ estado: v === ALL ? undefined : (v as EstadoComercial) })}
              >
                <RadioGroupOption value={ALL} label="Todos los estados" />
                {ESTADOS_COMERCIALES.map((status) => (
                  <RadioGroupOption key={status} value={status} label={STATUS_LABEL[status]} />
                ))}
              </RadioGroup>
            </Section>

            <Section title="Etiqueta">
              <RadioGroup
                value={filters.etiqueta ?? ALL}
                onValueChange={(v) => update({ etiqueta: v === ALL ? undefined : v })}
              >
                <RadioGroupOption value={ALL} label="Todas las etiquetas" />
                {(tags.data ?? []).map((tag) => (
                  <RadioGroupOption key={tag.id} value={tag.id} label={tag.nombre} />
                ))}
              </RadioGroup>
            </Section>

            <Section title="Asignada a">
              <RadioGroup
                value={filters.asignadoA ?? ALL}
                onValueChange={(v) => update({ asignadoA: v === ALL ? undefined : v })}
              >
                <RadioGroupOption value={ALL} label="Cualquier responsable" />
                <RadioGroupOption value={UNASSIGNED} label="Sin asignar" />
                {userSections.map((section) => (
                  <View key={section.key} className="gap-1 pt-2">
                    <Text className="px-2 text-xs font-medium text-muted-foreground">{section.label}</Text>
                    {section.users.map((u) => (
                      <RadioGroupOption key={u.id} value={u.id} label={u.nombre} />
                    ))}
                  </View>
                ))}
              </RadioGroup>
            </Section>
          </ScrollView>

          <View className="border-t border-border px-6 pt-3">
            <Button onPress={onClose}>
              <Text>Ver conversaciones</Text>
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}
