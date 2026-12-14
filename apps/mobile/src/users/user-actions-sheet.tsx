import { rowActions, type UserAction } from '@sofiapp/core';
import type { ManagedUserDTO } from '@sofiapp/shared/users';
import { KeyRound, Pencil, Power, RotateCcw, Trash2, UserCog } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Sheet, SheetRow } from '@/components/sheet';
import { useThemeColors } from '@/theme/use-theme-colors';

const LABEL: Readonly<Record<UserAction, string>> = {
  edit: 'Editar datos',
  changeRole: 'Cambiar rol',
  resetPassword: 'Restablecer contraseña',
  deactivate: 'Desactivar',
  reactivate: 'Reactivar',
  delete: 'Eliminar',
};

const HINT: Partial<Readonly<Record<UserAction, string>>> = {
  deactivate: 'Pierde el acceso; puedes reactivarlo después.',
  delete: 'Pierde el acceso y deja la lista. No se puede deshacer.',
};

/**
 * What can be done on one person (MOB-18 D6): exactly the actions the backend sent in `acciones`,
 * never recomputed here.
 */
export function UserActionsSheet({
  user,
  open,
  onClose,
  onAction,
  hideRoleAction = false,
}: {
  user: ManagedUserDTO;
  open: boolean;
  onClose(): void;
  onAction(action: UserAction, user: ManagedUserDTO): void;
  /** With a single role to give (a coordinator only creates advisors) there is no role to change. */
  hideRoleAction?: boolean;
}): ReactElement {
  const colors = useThemeColors();
  const icon = (action: UserAction): ReactElement => {
    const color = action === 'delete' ? colors.destructive : colors.mutedForeground;
    switch (action) {
      case 'edit':
        return <Pencil size={20} color={color} />;
      case 'changeRole':
        return <UserCog size={20} color={color} />;
      case 'resetPassword':
        return <KeyRound size={20} color={color} />;
      case 'deactivate':
        return <Power size={20} color={color} />;
      case 'reactivate':
        return <RotateCcw size={20} color={color} />;
      case 'delete':
        return <Trash2 size={20} color={color} />;
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={user.nombre} description={user.email}>
      {rowActions(user)
        .filter((action) => !(hideRoleAction && action === 'changeRole'))
        .map((action) => (
        <SheetRow
          key={action}
          icon={icon(action)}
          label={LABEL[action]}
          hint={HINT[action]}
          destructive={action === 'delete'}
          onPress={() => onAction(action, user)}
        />
      ))}
    </Sheet>
  );
}
