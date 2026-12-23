import { groupByRole, matchesSearch } from '@sofiapp/core';
import { ESTADOS_COMERCIALES, type EstadoComercial, type FiltroBandeja } from '@sofiapp/shared/inbox';
import { useState, type ReactElement, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { FilterChip } from '@/components/filter-chip';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { inboxHooks } from './hooks';
import { STATUS_LABEL, VIEW_LABEL, type InboxFiltersControl } from './inbox-filters.store';

/** "Any value" option of the optional filters; never sent to the API. */
const ALL = '__all__';
/** The literal the API expects in `?asignadoA=` (not a UI sentinel). */
const UNASSIGNED = 'sin_asignar';
/** Past this many options, the picker gets a search field. */
const SEARCH_FROM = 8;

const VIEWS: readonly FiltroBandeja[] = ['todos', 'mios', 'sin_asignar', 'sofi'];

type FilterKey = 'view' | 'status' | 'tag' | 'owner';

const SHEET_TITLE: Record<FilterKey, string> = {
  view: 'Vista',
  status: 'Estado',
  tag: 'Etiqueta',
  owner: 'Asignada a',
};

interface InboxFilterBarProps {
  control: InboxFiltersControl;
  /** Conversations matching the filters, once the first page arrived. */
  total: number | undefined;
}

/**
 * The inbox filters (MOB-06 D1, MOB-20 D3): the same four as the web, one chip each, showing its
 * value. Each chip opens a picker with only its options; choosing applies and closes, so the list
 * behind is already right. With any filter on, a line under the chips counts the result and clears.
 */
export function InboxFilterBar({ control, total }: InboxFilterBarProps): ReactElement {
  const tags = inboxHooks.useTags();
  const users = inboxHooks.useTenantUsers({ includeInactive: true });
  const [open, setOpen] = useState<FilterKey | null>(null);
  const { filters, update, clear, activeCount, defaultView } = control;

  const tag = filters.etiqueta ? tags.data?.find((t) => t.id === filters.etiqueta) : undefined;
  const owner =
    filters.asignadoA === UNASSIGNED
      ? 'Sin asignar'
      : filters.asignadoA
        ? (users.data?.find((u) => u.id === filters.asignadoA)?.nombre ?? '…')
        : undefined;

  const viewLabel = VIEW_LABEL[filters.filtro];
  const statusLabel = filters.estado ? STATUS_LABEL[filters.estado] : undefined;
  const tagLabel = filters.etiqueta ? (tag?.nombre ?? '…') : undefined;
  const summary = [viewLabel, statusLabel, tagLabel, owner ? `asignada a ${owner}` : undefined].filter(Boolean).join(', ');

  function choose(patch: Parameters<InboxFiltersControl['update']>[0]): void {
    update(patch);
    setOpen(null);
  }

  return (
    <View className="gap-1 pb-2">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={`Filtros de la bandeja: ${summary}`}
        contentContainerClassName="gap-2 px-6"
        className="grow-0"
      >
        <FilterChip
          testID="inbox-filters"
          label={viewLabel}
          active={filters.filtro !== defaultView}
          onPress={() => setOpen('view')}
          accessibilityLabel={`Vista: ${viewLabel}`}
        />
        <FilterChip
          testID="inbox-filter-status"
          label={statusLabel ? `Estado: ${statusLabel}` : 'Estado'}
          active={statusLabel !== undefined}
          onPress={() => setOpen('status')}
          accessibilityLabel={`Estado: ${statusLabel ?? 'todos'}`}
        />
        <FilterChip
          testID="inbox-filter-tag"
          label={tagLabel ? `Etiqueta: ${tagLabel}` : 'Etiqueta'}
          active={tagLabel !== undefined}
          // The tag color is data chosen by the administrator, not a design token.
          leading={tag ? <View className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} /> : undefined}
          onPress={() => setOpen('tag')}
          accessibilityLabel={`Etiqueta: ${tagLabel ?? 'todas'}`}
        />
        <FilterChip
          testID="inbox-filter-owner"
          label={owner ? `Asignada a: ${owner}` : 'Asignada a'}
          active={owner !== undefined}
          onPress={() => setOpen('owner')}
          accessibilityLabel={`Asignada a: ${owner ?? 'cualquier responsable'}`}
        />
      </ScrollView>

      {activeCount > 0 ? (
        <View className="min-h-11 flex-row items-center justify-between pl-6 pr-3">
          <Text accessibilityLiveRegion="polite" className="text-sm text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
            {total === undefined ? 'Buscando…' : `${total} ${total === 1 ? 'conversación' : 'conversaciones'}`}
          </Text>
          <Button variant="ghost" onPress={clear} testID="inbox-filters-clear" accessibilityLabel="Limpiar todos los filtros">
            <Text>Limpiar filtros</Text>
          </Button>
        </View>
      ) : null}

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? SHEET_TITLE[open] : ''}>
        {open === 'view' ? (
          <RadioGroup value={filters.filtro} onValueChange={(v) => choose({ filtro: v as FiltroBandeja })}>
            {VIEWS.map((view) => (
              <RadioGroupOption
                key={view}
                value={view}
                label={VIEW_LABEL[view]}
                testID={`inbox-filter-option-${view}`}
                // Tapping the current choice changes nothing, but still means «done».
                onPress={() => setOpen(null)}
              />
            ))}
          </RadioGroup>
        ) : null}

        {open === 'status' ? (
          <RadioGroup
            value={filters.estado ?? ALL}
            onValueChange={(v) => choose({ estado: v === ALL ? undefined : (v as EstadoComercial) })}
          >
            <RadioGroupOption value={ALL} label="Todos los estados" />
            {ESTADOS_COMERCIALES.map((status) => (
              <RadioGroupOption key={status} value={status} label={STATUS_LABEL[status]} />
            ))}
          </RadioGroup>
        ) : null}

        {open === 'tag' ? (
          <Searchable count={tags.data?.length ?? 0} placeholder="Buscar etiqueta">
            {(query) => (
              <RadioGroup value={filters.etiqueta ?? ALL} onValueChange={(v) => choose({ etiqueta: v === ALL ? undefined : v })}>
                <RadioGroupOption value={ALL} label="Todas las etiquetas" />
                {(tags.data ?? [])
                  .filter((t) => matchesSearch(query, t.nombre))
                  .map((t) => (
                    <RadioGroupOption key={t.id} value={t.id} label={t.nombre} />
                  ))}
              </RadioGroup>
            )}
          </Searchable>
        ) : null}

        {open === 'owner' ? (
          <Searchable count={users.data?.length ?? 0} placeholder="Buscar persona">
            {(query) => (
              <RadioGroup value={filters.asignadoA ?? ALL} onValueChange={(v) => choose({ asignadoA: v === ALL ? undefined : v })}>
                <RadioGroupOption value={ALL} label="Cualquier responsable" />
                <RadioGroupOption value={UNASSIGNED} label="Sin asignar" />
                {groupByRole(users.data ?? [], { includeInactive: true }).map((section) => {
                  const shown = section.users.filter((u) => matchesSearch(query, u.nombre));
                  return shown.length === 0 ? null : (
                    <View key={section.key} className="gap-1 pt-2">
                      <Text className="px-2 text-xs font-medium text-muted-foreground">{section.label}</Text>
                      {shown.map((u) => (
                        <RadioGroupOption key={u.id} value={u.id} label={u.nombre} />
                      ))}
                    </View>
                  );
                })}
              </RadioGroup>
            )}
          </Searchable>
        ) : null}
      </Sheet>
    </View>
  );
}

/** A long option list gets a search field on top; a short one is shown as is. */
function Searchable({
  count,
  placeholder,
  children,
}: {
  count: number;
  placeholder: string;
  children: (query: string) => ReactNode;
}): ReactElement {
  const [query, setQuery] = useState('');
  return (
    <View className="gap-3">
      {count > SEARCH_FROM ? (
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={placeholder}
          accessibilityLabel={placeholder}
          autoCorrect={false}
          returnKeyType="search"
        />
      ) : null}
      {children(query)}
    </View>
  );
}
