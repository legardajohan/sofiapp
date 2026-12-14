import { rowActions } from '@sofiapp/core';
import type { ManagedUserDTO } from '@sofiapp/shared/users';
import { useRouter } from 'expo-router';
import { EllipsisVertical } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

function Badge({ label, tone }: { label: string; tone: 'primary' | 'muted' }): ReactElement {
  return (
    <View className={cn('rounded-full px-2 py-0.5', tone === 'primary' ? 'bg-primary/10' : 'bg-muted')}>
      <Text className={cn('text-xs font-medium', tone === 'primary' ? 'text-primary' : 'text-muted-foreground')}>
        {label}
      </Text>
    </View>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

interface UserRowProps {
  user: ManagedUserDTO;
  isSelf: boolean;
  /** Name of the advisor's coordinator, when there is one. */
  coordinatorName?: string;
  onOpenActions(user: ManagedUserDTO): void;
}

/**
 * One person of the list (MOB-18 D5/D6). The button only exists when the backend allowed something
 * (`acciones`); the own row only offers «Cambiar mi contraseña».
 */
export const UserRow = memo(function UserRow({ user, isSelf, coordinatorName, onOpenActions }: UserRowProps): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const actions = rowActions(user);
  const hasActions = !isSelf && actions.length > 0;

  return (
    <View testID={`user-row-${user.id}`} className={cn('min-h-[72px] flex-row items-center gap-3 px-4 py-3', !user.activo && 'opacity-60')}>
      <View className="h-11 w-11 items-center justify-center rounded-full bg-muted" importantForAccessibility="no-hide-descendants">
        <Text className="text-sm font-semibold text-muted-foreground">{initials(user.nombre)}</Text>
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Text className="text-base font-medium" numberOfLines={1}>
            {user.nombre}
          </Text>
          {isSelf ? <Badge label="Tú" tone="muted" /> : null}
          {user.esPrincipal ? <Badge label="Principal" tone="primary" /> : null}
          {!user.activo ? <Badge label="Inactivo" tone="muted" /> : null}
        </View>
        <Text selectable className="text-sm text-muted-foreground" numberOfLines={1}>
          {user.email}
        </Text>
        {coordinatorName ? (
          <Text className="text-sm text-muted-foreground" numberOfLines={1}>
            Equipo de {coordinatorName}
          </Text>
        ) : null}
      </View>
      {isSelf ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings/password')}
          className="min-h-11 justify-center rounded-full px-3 active:bg-accent"
        >
          <Text className="text-sm font-medium text-primary">Cambiar mi contraseña</Text>
        </Pressable>
      ) : hasActions ? (
        <Pressable
          testID={`user-actions-${user.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Acciones sobre ${user.nombre}`}
          onPress={() => onOpenActions(user)}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
        >
          <EllipsisVertical size={22} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
});
