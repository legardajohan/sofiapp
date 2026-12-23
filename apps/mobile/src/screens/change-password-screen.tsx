import { useRouter } from 'expo-router';
import { Eye, EyeOff } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { isApiError } from '@sofiapp/api-client';
import { isPasswordChangeValid, validatePasswordChange } from '@sofiapp/core';
import { PASSWORD_MIN_LENGTH } from '@sofiapp/shared/auth';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { mobileErrorMessage } from '@/lib/errors';
import { changeOwnPassword } from '@/session/change-password';
import { useThemeColors } from '@/theme/use-theme-colors';

type Field = 'actual' | 'nueva' | 'confirmacion';

interface PasswordFieldProps {
  field: Field;
  label: string;
  hint?: string;
  value: string;
  onChange(value: string): void;
  error: string | null;
  visible: boolean;
  editable: boolean;
  autoComplete: 'current-password' | 'new-password';
  returnKeyType: 'next' | 'done';
  onSubmitEditing?: () => void;
  trailing?: ReactElement;
}

function PasswordField(props: PasswordFieldProps): ReactElement {
  const id = `password-${props.field}`;
  return (
    <View className="gap-2">
      <Label nativeID={id}>{props.label}</Label>
      <View className="relative justify-center">
        <Input
          accessibilityLabelledBy={id}
          accessibilityLabel={props.label}
          testID={id}
          value={props.value}
          onChangeText={props.onChange}
          secureTextEntry={!props.visible}
          autoCapitalize="none"
          autoComplete={props.autoComplete}
          textContentType={props.autoComplete === 'current-password' ? 'password' : 'newPassword'}
          invalid={props.error !== null}
          editable={props.editable}
          returnKeyType={props.returnKeyType}
          onSubmitEditing={props.onSubmitEditing}
          className={props.trailing ? 'pr-12' : undefined}
        />
        {props.trailing}
      </View>
      {props.error ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
          {props.error}
        </Text>
      ) : props.hint ? (
        <Text className="text-sm text-muted-foreground">{props.hint}</Text>
      ) : null}
    </View>
  );
}

/**
 * Ajustes › Cambiar mi contraseña (MOB-10 criterion 9). Same rules as the web dialog (D9). On success
 * every other session ends and this phone stays signed in (D8).
 */
export function ChangePasswordScreen(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [visible, setVisible] = useState(false);
  const [tried, setTried] = useState(false);
  const [wrongCurrent, setWrongCurrent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const rules = validatePasswordChange({ actual, nueva, confirmacion });
  const show = (field: Field): string | null => {
    if (field === 'actual' && wrongCurrent) return 'La contraseña actual no es correcta.';
    return tried ? rules[field] : null;
  };

  async function onSubmit(): Promise<void> {
    setTried(true);
    setFormError(null);
    if (!isPasswordChangeValid(rules)) return;
    setSaving(true);
    try {
      await changeOwnPassword(actual, nueva);
      router.back();
      Alert.alert('Contraseña cambiada', 'Cerramos tus otras sesiones. En este teléfono sigues conectado.');
    } catch (error) {
      setSaving(false);
      // 400 = the current one does not match: the error goes next to its field.
      if (isApiError(error) && error.status === 400) {
        setWrongCurrent(true);
        return;
      }
      setFormError(mobileErrorMessage(error, 'No se pudo cambiar la contraseña. Inténtalo de nuevo.'));
    }
  }

  const toggle = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={visible ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
      accessibilityState={{ selected: visible }}
      className="absolute bottom-0 right-0 top-0 w-12 items-center justify-center rounded-r-md active:opacity-60"
      onPress={() => setVisible((v) => !v)}
    >
      {visible ? <EyeOff size={20} color={colors.mutedForeground} /> : <Eye size={20} color={colors.mutedForeground} />}
    </Pressable>
  );

  return (
    <Screen edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView contentContainerClassName="gap-6 py-6" keyboardShouldPersistTaps="handled">
          <Text className="text-base text-muted-foreground">
            Al guardar, cerramos tu sesión en los demás dispositivos y en el computador. En este teléfono sigues conectado.
          </Text>

          <View className="gap-5">
            <PasswordField
              field="actual"
              label="Contraseña actual"
              value={actual}
              onChange={(v) => {
                setActual(v);
                setWrongCurrent(false);
              }}
              error={show('actual')}
              visible={visible}
              editable={!saving}
              autoComplete="current-password"
              returnKeyType="next"
              trailing={toggle}
            />
            <PasswordField
              field="nueva"
              label="Contraseña nueva"
              hint={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
              value={nueva}
              onChange={setNueva}
              error={show('nueva')}
              visible={visible}
              editable={!saving}
              autoComplete="new-password"
              returnKeyType="next"
            />
            <PasswordField
              field="confirmacion"
              label="Repite la contraseña nueva"
              value={confirmacion}
              onChange={setConfirmacion}
              error={show('confirmacion')}
              visible={visible}
              editable={!saving}
              autoComplete="new-password"
              returnKeyType="done"
              onSubmitEditing={() => void onSubmit()}
            />
          </View>

          {formError ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="rounded-md bg-destructive-subtle px-4 py-3">
              <Text className="text-sm text-destructive">{formError}</Text>
            </View>
          ) : null}

          <Button size="lg" disabled={saving} testID="save-password" onPress={() => void onSubmit()}>
            <Text>{saving ? 'Guardando…' : 'Cambiar contraseña'}</Text>
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
