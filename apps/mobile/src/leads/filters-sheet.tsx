import { countActiveFilters, groupByRole, isInvertedRange } from '@sofiapp/core';
import type { LeadsFilters } from '@sofiapp/shared/leads';
import { useState, type ReactElement, type ReactNode } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { actionsHooks, inboxHooks } from '@/inbox/hooks';
import { DayField } from '@/organizer/date-field';
import { leadsHooks } from './hooks';

/** "Any value" of an optional filter; never sent to the API. */
const ALL = '__all__';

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
 * The lead filters (MOB-14 D7), the same as the web: stage, owner, traffic light, tag and dates.
 * The board (`mode: 'board'`) hides stage and tag, which `/pipeline` does not take. Each choice
 * applies at once; a date range only once it is the right way round.
 */
export function LeadFiltersSheet({
  open,
  onClose,
  filters,
  onChange,
  onClear,
  mode,
}: {
  open: boolean;
  onClose(): void;
  filters: LeadsFilters;
  onChange(patch: Partial<LeadsFilters>): void;
  onClear(): void;
  mode: 'list' | 'board';
}): ReactElement {
  const stages = actionsHooks.useStages(open && mode === 'list');
  const trafficLights = leadsHooks.useTrafficLights(open);
  const tags = inboxHooks.useTags();
  const users = inboxHooks.useTenantUsers({ includeInactive: true });
  const userSections = groupByRole(users.data ?? [], { includeInactive: true });
  const activeCount = countActiveFilters(filters);

  // The dates are edited here and only applied the right way round (an inverted range is flagged
  // and never sent).
  const [from, setFrom] = useState(filters.desde);
  const [to, setTo] = useState(filters.hasta);
  const [synced, setSynced] = useState({ desde: filters.desde, hasta: filters.hasta });
  if (synced.desde !== filters.desde || synced.hasta !== filters.hasta) {
    setSynced({ desde: filters.desde, hasta: filters.hasta });
    setFrom(filters.desde);
    setTo(filters.hasta);
  }
  const inverted = isInvertedRange(from, to);

  function changeDate(next: { desde?: string; hasta?: string }): void {
    const desde = 'desde' in next ? next.desde : from;
    const hasta = 'hasta' in next ? next.hasta : to;
    setFrom(desde);
    setTo(hasta);
    if (!isInvertedRange(desde, hasta)) onChange({ desde, hasta });
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filtros"
      description={activeCount > 0 ? `${activeCount} ${activeCount === 1 ? 'filtro aplicado' : 'filtros aplicados'}` : undefined}
      footer={
        <View className="flex-row gap-3">
          {activeCount > 0 ? (
            <Button variant="outline" className="flex-1" onPress={onClear} accessibilityLabel="Quitar todos los filtros">
              <Text>Limpiar</Text>
            </Button>
          ) : null}
          <Button className="flex-1" onPress={onClose} testID="filters-apply">
            <Text>{mode === 'list' ? 'Ver leads' : 'Ver embudo'}</Text>
          </Button>
        </View>
      }
    >
      <View className="gap-6 pb-2">
        {mode === 'list' ? (
          <Section title="Etapa">
            <RadioGroup value={filters.estado ?? ALL} onValueChange={(v) => onChange({ estado: v === ALL ? undefined : v })}>
              <RadioGroupOption value={ALL} label="Todas las etapas" />
              {(stages.data ?? []).map((stage) => (
                <RadioGroupOption key={stage.key} value={stage.key} label={stage.label} testID={`filter-stage-${stage.key}`} />
              ))}
            </RadioGroup>
          </Section>
        ) : null}

        <Section title="Semáforo">
          <RadioGroup
            value={filters.semaforo ?? ALL}
            onValueChange={(v) => onChange({ semaforo: v === ALL ? undefined : v })}
          >
            <RadioGroupOption value={ALL} label="Cualquier semáforo" />
            {(trafficLights.data ?? [])
              .filter((t) => t.activo)
              .map((t) => (
                <RadioGroupOption key={t.key} value={t.key} label={t.label} testID={`filter-light-${t.key}`} />
              ))}
          </RadioGroup>
        </Section>

        <Section title="Responsable">
          <RadioGroup value={filters.asesor ?? ALL} onValueChange={(v) => onChange({ asesor: v === ALL ? undefined : v })}>
            <RadioGroupOption value={ALL} label="Cualquier responsable" />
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

        {mode === 'list' ? (
          <Section title="Etiqueta">
            <RadioGroup
              value={filters.etiqueta ?? ALL}
              onValueChange={(v) => onChange({ etiqueta: v === ALL ? undefined : v })}
            >
              <RadioGroupOption value={ALL} label="Todas las etiquetas" />
              {(tags.data ?? []).map((tag) => (
                <RadioGroupOption key={tag.id} value={tag.id} label={tag.nombre} />
              ))}
            </RadioGroup>
          </Section>
        ) : null}

        <Section title="Creado entre">
          <View className="gap-2 px-2">
            <View className="flex-row gap-3">
              <DayField label="Desde" placeholder="Desde" value={from ?? null} onChange={(d) => changeDate({ desde: d })} testID="filter-from" />
              <DayField label="Hasta" placeholder="Hasta" value={to ?? null} onChange={(d) => changeDate({ hasta: d })} testID="filter-to" />
            </View>
            {inverted ? (
              <Text accessibilityRole="alert" className="text-sm text-destructive">
                «Desde» no puede ser posterior a «Hasta». Corrige una de las dos fechas.
              </Text>
            ) : null}
            {from || to ? (
              <Button variant="ghost" className="self-start px-0" onPress={() => changeDate({ desde: undefined, hasta: undefined })}>
                <Text>Quitar fechas</Text>
              </Button>
            ) : null}
          </View>
        </Section>
      </View>
    </Sheet>
  );
}
