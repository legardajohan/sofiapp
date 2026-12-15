import { userDependenciesFromError } from '@sofiapp/api-client';
import { COMPANY_ROLE_LABEL, creatableRoles } from '@sofiapp/core';
import type { CompanyRole } from '@sofiapp/shared/auth';
import type { ManagedUserDTO, UpdateUserBody, UserDependenciesDTO } from '@sofiapp/shared/users';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { usePeople, usersHooks, useViewer } from './hooks';
import { EMPTY_TEAM, teamBody, TeamResolution, type TeamChoice } from './resolution';

const NO_COORDINATOR = 'none';

const ROLE_HINT: Readonly<Record<CompanyRole, string>> = {
  administrador: 'Gestiona la empresa y a su equipo.',
  coordinador: 'Coordina a un equipo de asesores.',
  asesor: 'Atiende las conversaciones que le asignan.',
};

/**
 * Change someone's role (MOB-18 D7). A coordinator with a team gets a 409: the same sheet then asks
 * where the team goes and tries again. The backend closes the person's sessions.
 */
export function RoleSheet({ user, open, onClose }: { user: ManagedUserDTO; open: boolean; onClose(): void }): ReactElement {
  const viewer = useViewer();
  const roles = creatableRoles(viewer.user);
  const { coordinators } = usePeople(user.id);
  const update = usersHooks.useUpdate();
  const [role, setRole] = useState<CompanyRole | undefined>(user.rolEmpresa);
  const [coordinator, setCoordinator] = useState<string>(user.coordinadorId ?? NO_COORDINATOR);
  const [conflict, setConflict] = useState<UserDependenciesDTO | null>(null);
  const [team, setTeam] = useState<TeamChoice>(EMPTY_TEAM);

  const roleChanged = role !== undefined && role !== user.rolEmpresa;
  const coordinatorId = coordinator === NO_COORDINATOR ? null : coordinator;
  const coordinatorChanged = role === 'asesor' && coordinatorId !== user.coordinadorId;
  const resolvedTeam = teamBody(team);
  const canSave =
    (roleChanged || coordinatorChanged) && !update.isPending && (conflict === null || resolvedTeam !== null);

  function save(): void {
    if (!canSave || !role) return;
    const body: UpdateUserBody = {
      ...(roleChanged ? { rolEmpresa: role } : {}),
      ...(role === 'asesor' ? { coordinadorId: coordinatorId } : {}),
      ...(conflict && resolvedTeam ? { equipo: resolvedTeam } : {}),
    };
    update.mutate(
      { id: user.id, body },
      {
        onSuccess: onClose,
        onError: (error) => {
          const dependencies = userDependenciesFromError(error);
          if (dependencies) setConflict(dependencies);
          else showActionError('No se pudo cambiar el rol', error);
        },
      },
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Rol de ${user.nombre}`}
      description={roleChanged ? 'Se cerrarán sus sesiones en todos sus dispositivos.' : undefined}
      footer={
        <Button testID="role-save" disabled={!canSave} onPress={save}>
          <Text>{update.isPending ? 'Guardando…' : 'Guardar'}</Text>
        </Button>
      }
    >
      <View className="gap-4">
        <RadioGroup
          value={role ?? ''}
          onValueChange={(value) => {
            setRole(value as CompanyRole);
            setConflict(null);
          }}
          accessibilityLabel="Rol"
        >
          {roles.map((r) => (
            <RadioGroupOption
              key={r}
              value={r}
              label={COMPANY_ROLE_LABEL[r]}
              description={ROLE_HINT[r]}
              testID={`role-${r}`}
              disabled={conflict !== null}
            />
          ))}
        </RadioGroup>
        {role === 'asesor' && conflict === null ? (
          <View className="gap-1">
            <Text accessibilityRole="header" className="text-sm font-semibold">
              Coordinador
            </Text>
            <RadioGroup value={coordinator} onValueChange={setCoordinator} accessibilityLabel="Coordinador">
              <RadioGroupOption value={NO_COORDINATOR} label="Sin coordinador" testID="coordinator-none" />
              {coordinators.map((c) => (
                <RadioGroupOption key={c.id} value={c.id} label={c.nombre} testID={`coordinator-${c.id}`} />
              ))}
            </RadioGroup>
          </View>
        ) : null}
        {conflict ? (
          <View className="gap-3 rounded-xl bg-muted p-3">
            <Text className="text-sm text-muted-foreground">
              Al dejar de coordinar, su equipo necesita otro lugar.
            </Text>
            <TeamResolution count={conflict.asesores} coordinators={coordinators} value={team} onChange={setTeam} />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}
