import type { TenantUserDTO } from '@sofiapp/shared/inbox';
import type { MoveConversations, MoveTeam } from '@sofiapp/shared/users';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';

/** A choice in progress: the action, and the person when the action needs one. */
export interface ConversationsChoice {
  accion: MoveConversations['accion'] | null;
  destinoId: string | null;
}
export interface TeamChoice {
  accion: MoveTeam['accion'] | null;
  coordinadorDestinoId: string | null;
}

export const EMPTY_CONVERSATIONS: ConversationsChoice = { accion: null, destinoId: null };
export const EMPTY_TEAM: TeamChoice = { accion: null, coordinadorDestinoId: null };

/** The body part once the choice is complete; `null` while something is missing. */
export function conversationsBody(c: ConversationsChoice): MoveConversations | null {
  if (c.accion === 'desasignar') return { accion: 'desasignar' };
  if (c.accion === 'reasignar' && c.destinoId) return { accion: 'reasignar', destinoId: c.destinoId };
  return null;
}
export function teamBody(c: TeamChoice): MoveTeam | null {
  if (c.accion === 'liberar') return { accion: 'liberar' };
  if (c.accion === 'reasignar' && c.coordinadorDestinoId) {
    return { accion: 'reasignar', coordinadorDestinoId: c.coordinadorDestinoId };
  }
  return null;
}

function PeoplePicker({
  people,
  value,
  onChange,
  label,
  empty,
  testID,
}: {
  people: readonly TenantUserDTO[];
  value: string | null;
  onChange(id: string): void;
  label: string;
  empty: string;
  testID: string;
}): ReactElement {
  if (people.length === 0) return <Text className="ml-9 text-sm text-muted-foreground">{empty}</Text>;
  return (
    <RadioGroup
      value={value ?? ''}
      onValueChange={onChange}
      accessibilityLabel={label}
      className="ml-7 border-l border-border pl-2"
    >
      {people.map((p) => (
        <RadioGroupOption key={p.id} value={p.id} label={p.nombre} testID={`${testID}-${p.id}`} />
      ))}
    </RadioGroup>
  );
}

/** Where the assigned conversations of someone who leaves go (another active person, or nobody). */
export function ConversationsResolution({
  count,
  people,
  value,
  onChange,
}: {
  count: number;
  people: readonly TenantUserDTO[];
  value: ConversationsChoice;
  onChange(value: ConversationsChoice): void;
}): ReactElement {
  return (
    <View className="gap-1">
      <Text accessibilityRole="header" className="text-sm font-semibold">
        {count === 1 ? 'Su conversación asignada' : `Sus ${count} conversaciones asignadas`}
      </Text>
      <RadioGroup
        value={value.accion ?? ''}
        onValueChange={(accion) => onChange({ ...value, accion: accion as MoveConversations['accion'] })}
        accessibilityLabel="Qué hacer con sus conversaciones"
      >
        <RadioGroupOption value="reasignar" label="Pasarlas a otra persona" testID="conversations-reassign" />
        {value.accion === 'reasignar' ? (
          <PeoplePicker
            people={people}
            value={value.destinoId}
            onChange={(destinoId) => onChange({ ...value, destinoId })}
            label="Persona que recibe las conversaciones"
            empty="No hay otra persona activa."
            testID="conversations-to"
          />
        ) : null}
        <RadioGroupOption
          value="desasignar"
          label="Dejarlas sin asignar"
          description="Quedan en la bandeja para que alguien las tome."
          testID="conversations-unassign"
        />
      </RadioGroup>
    </View>
  );
}

/** Where the advisors of a coordinator go (another coordinator, or none). */
export function TeamResolution({
  count,
  coordinators,
  value,
  onChange,
}: {
  count: number;
  coordinators: readonly TenantUserDTO[];
  value: TeamChoice;
  onChange(value: TeamChoice): void;
}): ReactElement {
  return (
    <View className="gap-1">
      <Text accessibilityRole="header" className="text-sm font-semibold">
        {count === 1 ? 'El asesor de su equipo' : `Los ${count} asesores de su equipo`}
      </Text>
      <RadioGroup
        value={value.accion ?? ''}
        onValueChange={(accion) => onChange({ ...value, accion: accion as MoveTeam['accion'] })}
        accessibilityLabel="Qué hacer con su equipo"
      >
        <RadioGroupOption value="reasignar" label="Pasarlos a otro coordinador" testID="team-reassign" />
        {value.accion === 'reasignar' ? (
          <PeoplePicker
            people={coordinators}
            value={value.coordinadorDestinoId}
            onChange={(coordinadorDestinoId) => onChange({ ...value, coordinadorDestinoId })}
            label="Coordinador que recibe el equipo"
            empty="No hay otro coordinador activo."
            testID="team-to"
          />
        ) : null}
        <RadioGroupOption
          value="liberar"
          label="Dejarlos sin coordinador"
          description="Los gestiona un administrador."
          testID="team-release"
        />
      </RadioGroup>
    </View>
  );
}
