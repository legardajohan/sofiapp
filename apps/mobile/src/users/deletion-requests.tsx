import { COMPANY_ROLE_LABEL, formatRelativeTime } from '@sofiapp/core';
import type { IDeletionRequestListItem } from '@sofiapp/shared/account';
import { UserX } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { useThemeColors } from '@/theme/use-theme-colors';
import { usersHooks } from './hooks';

/**
 * Account deletion requests made from the app (MOB-18 D9, administrators only). Deleting goes
 * through the same flow as any deletion (and closes the request); dismissing asks first.
 */
export function DeletionRequests({
  requests,
  canDelete,
  onDelete,
}: {
  requests: readonly IDeletionRequestListItem[];
  /** Only when the person is still in the list with `acciones.eliminar`. */
  canDelete(userId: string): boolean;
  onDelete(userId: string): void;
}): ReactElement | null {
  const colors = useThemeColors();
  const dismiss = usersHooks.useDismissDeletionRequest();
  const [toDismiss, setToDismiss] = useState<IDeletionRequestListItem | null>(null);

  if (requests.length === 0) return null;

  function confirmDismiss(): void {
    if (!toDismiss) return;
    dismiss.mutate(toDismiss.id, { onError: (error) => showActionError('No se pudo descartar la solicitud', error) });
  }

  return (
    <View testID="deletion-requests" className="mx-4 mt-3 gap-3 rounded-2xl border border-border bg-card p-4">
      <View className="flex-row items-center gap-2">
        <UserX size={18} color={colors.destructive} />
        <Text accessibilityRole="header" className="flex-1 text-base font-semibold">
          {`Solicitudes de eliminación (${requests.length})`}
        </Text>
      </View>
      <Text className="text-sm text-muted-foreground">
        Pidieron eliminar su cuenta desde la app. Al eliminarlas se borran su acceso, su nombre y su correo; sus
        conversaciones las reasignas tú.
      </Text>
      {requests.map((r) => (
        <View key={r.id} testID={`deletion-request-${r.id}`} className="gap-2 border-t border-border pt-3">
          <View>
            <Text className="text-base font-medium">{r.userName}</Text>
            <Text className="text-sm text-muted-foreground">
              {[r.companyRole ? COMPANY_ROLE_LABEL[r.companyRole] : null, `pedida ${formatRelativeTime(r.requestedAt).toLowerCase()}`]
                .filter(Boolean)
                .join(', ')}
            </Text>
          </View>
          <View className="flex-row gap-2">
            {canDelete(r.userId) ? (
              <Button testID={`deletion-delete-${r.id}`} variant="destructive" className="flex-1" onPress={() => onDelete(r.userId)}>
                <Text>Eliminar cuenta</Text>
              </Button>
            ) : null}
            <Button
              testID={`deletion-dismiss-${r.id}`}
              variant="outline"
              className="flex-1"
              disabled={dismiss.isPending}
              onPress={() => setToDismiss(r)}
            >
              <Text>Descartar</Text>
            </Button>
          </View>
        </View>
      ))}
      <AlertDialog open={toDismiss !== null} onOpenChange={(open) => (open ? undefined : setToDismiss(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`¿Descartar la solicitud de ${toDismiss?.userName ?? ''}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              La cuenta sigue activa y la solicitud sale de esta lista. Si la persona vuelve a pedirlo, aparecerá de
              nuevo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction testID="deletion-dismiss-confirm" onPress={confirmDismiss}>
              <Text>Descartar</Text>
            </AlertDialogAction>
            <AlertDialogCancel>
              <Text>Volver</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
