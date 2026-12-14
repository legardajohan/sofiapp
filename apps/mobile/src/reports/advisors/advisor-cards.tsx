import {
  ADVISOR_SORT_LABEL,
  advisorTotals,
  defaultOrder,
  formatHoursMinutes,
  formatInteger,
  formatPercent,
  rowInFilter,
  sectionsByRole,
  sortAdvisorRows,
  type AdvisorSortField,
  type SortOrder,
  type UserRoleFilter,
} from '@sofiapp/core';
import type { AdvisorReportDTO, AdvisorRowDTO, AdvisorTotalsDTO } from '@sofiapp/shared/reports';
import { ArrowDownUp } from 'lucide-react-native';
import { useMemo, useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { ReportSection, SectionEmpty } from '../kpi-grid';

const FIELDS = Object.keys(ADVISOR_SORT_LABEL) as AdvisorSortField[];

interface Figure {
  label: string;
  value: string;
  strong?: boolean;
}

function figuresOf(r: Pick<AdvisorRowDTO, 'conversacionesAtendidas' | 'asignadasActivas' | 'ventas' | 'tasaCierre' | 'segundosActivos'>): Figure[] {
  return [
    { label: 'Atendidas', value: formatInteger(r.conversacionesAtendidas) },
    { label: 'Asignadas activas', value: formatInteger(r.asignadasActivas) },
    { label: 'Ventas', value: formatInteger(r.ventas), strong: true },
    { label: 'Tasa de cierre', value: r.conversacionesAtendidas === 0 ? '—' : formatPercent(r.tasaCierre) },
    { label: 'Tiempo activo', value: r.segundosActivos === 0 ? '—' : formatHoursMinutes(r.segundosActivos) },
  ];
}

function Card({ title, badges, figures, muted, testID }: { title: string; badges?: string[]; figures: Figure[]; muted?: boolean; testID?: string }): ReactElement {
  return (
    <View
      accessible
      accessibilityLabel={`${title}${badges?.length ? ` (${badges.join(', ')})` : ''}. ${figures.map((f) => `${f.label}: ${f.value}`).join(', ')}`}
      testID={testID}
      className={cn('gap-2 rounded-lg border border-border p-3', muted && 'bg-muted/40')}
    >
      <View className="flex-row flex-wrap items-center gap-2">
        <Text className={cn('text-sm font-semibold', muted && 'font-normal italic text-muted-foreground')}>{title}</Text>
        {badges?.map((b) => (
          <View key={b} className="rounded-md bg-secondary px-1.5 py-px">
            <Text className="text-[11px] font-medium text-secondary-foreground">{b}</Text>
          </View>
        ))}
      </View>
      <View className="flex-row flex-wrap gap-y-2">
        {figures.map((f) => (
          <View key={f.label} className="w-1/3 pr-2">
            <Text className="text-[11px] text-muted-foreground">{f.label}</Text>
            <Text className={cn('text-sm', f.strong && 'font-semibold')} style={{ fontVariant: ['tabular-nums'] }}>
              {f.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Detail per person (HU-REP-01), the web's table as cards: sections by role, any field as order,
 * «Sin asesor asignado» and the total. It filters the whole company's report locally (AUTH-06).
 */
export function AdvisorCards({
  report,
  filter,
  filterControl,
}: {
  report: AdvisorReportDTO | undefined;
  filter: UserRoleFilter;
  filterControl: ReactElement;
}): ReactElement {
  const colors = useThemeColors();
  const [field, setField] = useState<AdvisorSortField>('conversacionesAtendidas');
  const [order, setOrder] = useState<SortOrder>('desc');
  const [sorting, setSorting] = useState(false);
  const filtered = !!filter.group;
  const rows = useMemo(
    () => sortAdvisorRows((report?.porAsesor ?? []).filter((r) => rowInFilter(r, filter)), field, order),
    [report, filter, field, order],
  );
  const totals: AdvisorTotalsDTO | undefined = !report ? undefined : filtered ? advisorTotals(rows) : report.totales;
  const sections = sectionsByRole(rows);
  const unassigned = report?.sinAsignar;
  const showUnassigned = !filtered && !!unassigned && unassigned.conversacionesAtendidas + unassigned.ventas > 0;

  return (
    <ReportSection
      title="Detalle por persona"
      description={
        filtered
          ? 'Ordena por cualquier cifra; los totales son los de las personas filtradas'
          : 'Ordena por cualquier cifra; los totales incluyen lo que no tiene asesor'
      }
      controls={
        <View className="flex-row flex-wrap gap-2">
          {filterControl}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ordenar: ${ADVISOR_SORT_LABEL[field]}, ${order === 'asc' ? 'ascendente' : 'descendente'}`}
            testID="cards-sort"
            onPress={() => setSorting(true)}
            className="min-h-11 flex-row items-center gap-2 rounded-full border border-border bg-background px-3 active:bg-accent"
          >
            <ArrowDownUp size={16} color={colors.mutedForeground} />
            <Text className="text-sm">{ADVISOR_SORT_LABEL[field]}</Text>
          </Pressable>
        </View>
      }
    >
      {rows.length === 0 ? (
        <SectionEmpty>
          {filtered ? 'Nadie de este filtro tiene datos en el periodo.' : 'Tu empresa aún no tiene asesores con cuenta en el panel.'}
        </SectionEmpty>
      ) : (
        <View className="gap-2">
          {sections.map((s) => (
            <View key={s.role} className="gap-2">
              {sections.length > 1 ? (
                <Text accessibilityRole="header" className="pt-1 text-xs font-medium text-muted-foreground">
                  {s.label}
                </Text>
              ) : null}
              {s.rows.map((r) => (
                <Card
                  key={r.asesorId}
                  testID={`advisor-card-${r.asesorId}`}
                  title={r.nombre}
                  badges={[...(r.esPrincipal ? ['principal'] : []), ...(r.activo ? [] : ['Inactivo'])]}
                  figures={figuresOf(r)}
                />
              ))}
            </View>
          ))}
          {showUnassigned && unassigned ? (
            <Card
              muted
              title="Sin asesor asignado"
              figures={[
                { label: 'Atendidas', value: formatInteger(unassigned.conversacionesAtendidas) },
                { label: 'Ventas', value: formatInteger(unassigned.ventas) },
              ]}
            />
          ) : null}
          {totals ? <Card testID="advisor-card-total" title="Total" figures={figuresOf(totals)} /> : null}
        </View>
      )}

      {sorting ? (
        <Sheet
          open
          onClose={() => setSorting(false)}
          title="Ordenar el detalle"
          footer={
            <Button testID="sort-done" onPress={() => setSorting(false)}>
              <Text>Listo</Text>
            </Button>
          }
        >
          <View className="gap-4 pt-2">
            <RadioGroup
              value={field}
              onValueChange={(v) => {
                const next = v as AdvisorSortField;
                setField(next);
                setOrder(defaultOrder(next));
              }}
            >
              {FIELDS.map((f) => (
                <RadioGroupOption key={f} value={f} label={ADVISOR_SORT_LABEL[f]} testID={`sort-${f}`} />
              ))}
            </RadioGroup>
            <RadioGroup value={order} onValueChange={(v) => setOrder(v as SortOrder)}>
              <RadioGroupOption value="desc" label={field === 'nombre' ? 'De la Z a la A' : 'De mayor a menor'} testID="sort-desc" />
              <RadioGroupOption value="asc" label={field === 'nombre' ? 'De la A a la Z' : 'De menor a mayor'} testID="sort-asc" />
            </RadioGroup>
          </View>
        </Sheet>
      ) : null}
    </ReportSection>
  );
}
