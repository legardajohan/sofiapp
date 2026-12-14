import { groupOptions, membersOf, type UserRoleFilter } from '@sofiapp/core';
import { ChevronDown, Users } from 'lucide-react-native';
import { useMemo, useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { inboxHooks } from '@/inbox/hooks';
import { useThemeColors } from '@/theme/use-theme-colors';

/** «Everyone» in the radio groups; never sent to the API. */
const ALL = '__all__';

interface RoleFilterProps {
  value: UserRoleFilter;
  onChange(value: UserRoleFilter): void;
  /** What the filter decides («Quiénes», «Rol del tiempo activo»…). */
  label: string;
  allLabel?: string;
  testID: string;
}

/**
 * The web's «role + person» filter (AUTH-06), in a sheet: first the role or team, then a person among
 * its members. Changing the role clears the person, so nobody outside the role stays picked.
 */
export function RoleFilter({ value, onChange, label, allLabel = 'Todos', testID }: RoleFilterProps): ReactElement {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const users = inboxHooks.useTenantUsers({ includeInactive: true });
  const list = useMemo(() => users.data ?? [], [users.data]);
  const { roles, teams } = useMemo(() => groupOptions(list), [list]);
  const members = useMemo(() => (value.group ? membersOf(list, value.group) : []), [list, value.group]);

  const groupLabel = [...roles, ...teams].find((o) => o.value === value.group)?.label ?? allLabel;
  const personLabel = value.person ? list.find((u) => u.id === value.person)?.nombre : undefined;
  const summary = personLabel ? `${groupLabel} · ${personLabel}` : groupLabel;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary}`}
        accessibilityHint="Elige un rol, un equipo o una persona"
        testID={testID}
        onPress={() => setOpen(true)}
        className="min-h-11 flex-row items-center gap-2 self-start rounded-full border border-border bg-background px-3 active:bg-accent"
      >
        <Users size={16} color={colors.mutedForeground} />
        <Text className="text-sm" numberOfLines={1}>
          {summary}
        </Text>
        <ChevronDown size={16} color={colors.mutedForeground} />
      </Pressable>
      {open ? (
        <Sheet
          open
          onClose={() => setOpen(false)}
          title={label}
          footer={
            <Button testID={`${testID}-done`} onPress={() => setOpen(false)}>
              <Text>Listo</Text>
            </Button>
          }
        >
          <View className="gap-5 pt-2">
            <RadioGroup
              value={value.group ?? ALL}
              onValueChange={(v) => onChange({ group: v === ALL ? undefined : v, person: undefined })}
            >
              <RadioGroupOption value={ALL} label={allLabel} testID={`${testID}-all`} />
              <Text className="px-2 pt-2 text-xs font-medium text-muted-foreground">Por rol</Text>
              {roles.map((o) => (
                <RadioGroupOption key={o.value} value={o.value} label={o.label} testID={`${testID}-${o.value}`} />
              ))}
              {teams.length > 0 ? <Text className="px-2 pt-2 text-xs font-medium text-muted-foreground">Por coordinador</Text> : null}
              {teams.map((o) => (
                <RadioGroupOption key={o.value} value={o.value} label={o.label} testID={`${testID}-${o.value}`} />
              ))}
            </RadioGroup>
            {value.group ? (
              <View className="gap-1">
                <Text accessibilityRole="header" className="text-sm font-semibold text-muted-foreground">
                  Persona
                </Text>
                <RadioGroup
                  value={value.person ?? ALL}
                  onValueChange={(v) => onChange({ ...value, person: v === ALL ? undefined : v })}
                >
                  <RadioGroupOption value={ALL} label="Todas las personas del grupo" testID={`${testID}-person-all`} />
                  {members.map((u) => (
                    <RadioGroupOption
                      key={u.id}
                      value={u.id}
                      label={u.nombre}
                      description={[u.esPrincipal ? 'principal' : '', u.activo ? '' : 'inactivo'].filter(Boolean).join(', ') || undefined}
                      testID={`${testID}-person-${u.id}`}
                    />
                  ))}
                </RadioGroup>
              </View>
            ) : null}
          </View>
        </Sheet>
      ) : null}
    </>
  );
}
