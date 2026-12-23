import type { ManagedUserDTO } from '@sofiapp/shared/users';
import { useState, type ReactElement } from 'react';
import { Alert, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { usersHooks } from './hooks';

export const MIN_PASSWORD = 8;

/** A new password for someone else (MOB-18 D7). The backend closes all of their sessions. */
export function PasswordSheet({
  user,
  open,
  onClose,
}: {
  user: ManagedUserDTO;
  open: boolean;
  onClose(): void;
}): ReactElement {
  const reset = usersHooks.useResetPassword();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [tried, setTried] = useState(false);

  const tooShort = password.length < MIN_PASSWORD ? `Usa al menos ${MIN_PASSWORD} caracteres.` : null;
  const mismatch = confirm !== password ? 'Las contraseñas no coinciden.' : null;

  function save(): void {
    setTried(true);
    if (tooShort || mismatch || reset.isPending) return;
    reset.mutate(
      { id: user.id, password },
      {
        onSuccess: () => {
          onClose();
          Alert.alert('Contraseña restablecida', `Comparte la nueva contraseña con ${user.nombre} por un canal seguro.`);
        },
        onError: (error) => showActionError('No se pudo restablecer la contraseña', error),
      },
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Restablecer contraseña"
      description={`${user.nombre} tendrá que entrar de nuevo en todos sus dispositivos.`}
      footer={
        <Button testID="password-save" disabled={reset.isPending} onPress={save}>
          <Text>{reset.isPending ? 'Guardando…' : 'Restablecer'}</Text>
        </Button>
      }
    >
      <View className="gap-4">
        <View className="gap-1.5">
          <Text className="text-sm font-medium">Nueva contraseña</Text>
          <Input
            testID="password-new"
            accessibilityLabel="Nueva contraseña"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            maxLength={128}
            invalid={tried && tooShort !== null}
          />
          {tried && tooShort ? <Text className="text-sm text-destructive">{tooShort}</Text> : null}
        </View>
        <View className="gap-1.5">
          <Text className="text-sm font-medium">Confirmar contraseña</Text>
          <Input
            testID="password-confirm"
            accessibilityLabel="Confirmar contraseña"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            maxLength={128}
            invalid={tried && tooShort === null && mismatch !== null}
          />
          {tried && tooShort === null && mismatch ? <Text className="text-sm text-destructive">{mismatch}</Text> : null}
        </View>
      </View>
    </Sheet>
  );
}
