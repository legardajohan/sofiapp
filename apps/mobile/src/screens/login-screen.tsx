import { useState, type ReactElement } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { isApiError } from '@sofiapp/api-client';
import { mobileLoginBodySchema } from '@sofiapp/shared/auth';
import { BrandLockup } from '@/brand/brand-lockup';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { signIn } from '@/session/session-actions';
import { useThemeColors } from '@/theme/use-theme-colors';

// MOB-05 criteria 1 and 3. Validated with the shared schema of the mobile login.
const credentialsSchema = mobileLoginBodySchema.pick({ email: true, password: true });

type Field = 'email' | 'password';

const FIELD_MESSAGE: Record<Field, string> = {
  email: 'Escribe un correo válido.',
  password: 'Escribe tu contraseña.',
};

/** Never the server text: a fixed message per case. */
export function loginErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.status === 0) return 'No se pudo conectar con el servidor. Revisa tu conexión.';
    if (error.status === 401 || error.status === 400) return 'El correo o la contraseña no son correctos.';
    if (error.status === 403) return 'Esta app es para usuarios de empresa.';
    if (error.status === 429) return 'Demasiados intentos. Espera unos minutos.';
  }
  return 'No se pudo iniciar sesión. Inténtalo de nuevo.';
}

export function LoginScreen(): ReactElement {
  const colors = useThemeColors();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(): Promise<void> {
    setFormError(null);
    const parsed = credentialsSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      const errors: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'email' || field === 'password') errors[field] = FIELD_MESSAGE[field];
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await signIn(parsed.data.email, parsed.data.password);
    } catch (error) {
      setFormError(loginErrorMessage(error));
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView contentContainerClassName="flex-grow justify-center gap-10 py-10" keyboardShouldPersistTaps="handled">
          {/* Brand block of the web login: lockup and tagline, centered. */}
          <View className="items-center gap-3">
            <BrandLockup width={220} />
            <Text className="text-center text-base font-medium text-secondary-foreground">Compra fácil, vende más.</Text>
          </View>

          <View className="gap-1">
            <Text accessibilityRole="header" className="text-xl font-semibold">
              Iniciar sesión
            </Text>
            <Text className="text-base text-muted-foreground">
              Entra con el correo y la contraseña que te dio tu empresa.
            </Text>
          </View>

          <View className="gap-5">
            <View className="gap-2">
              <Label nativeID="login-email">Correo</Label>
              <Input
                accessibilityLabelledBy="login-email"
                accessibilityLabel="Correo"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="username"
                placeholder="nombre@empresa.com"
                invalid={Boolean(fieldErrors.email)}
                editable={!submitting}
                returnKeyType="next"
              />
              {fieldErrors.email ? <Text className="text-sm text-destructive">{fieldErrors.email}</Text> : null}
            </View>

            <View className="gap-2">
              <Label nativeID="login-password">Contraseña</Label>
              {/* Eye toggle inside the field, like the web login. 48×48 target (≥ 44, §2.4). */}
              <View className="relative justify-center">
                <Input
                  accessibilityLabelledBy="login-password"
                  accessibilityLabel="Contraseña"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="current-password"
                  textContentType="password"
                  invalid={Boolean(fieldErrors.password)}
                  editable={!submitting}
                  returnKeyType="go"
                  onSubmitEditing={() => void onSubmit()}
                  className="pr-12"
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  accessibilityState={{ selected: showPassword }}
                  className="absolute bottom-0 right-0 top-0 w-12 items-center justify-center rounded-r-md active:opacity-60"
                  onPress={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? (
                    <EyeOff size={20} color={colors.mutedForeground} />
                  ) : (
                    <Eye size={20} color={colors.mutedForeground} />
                  )}
                </Pressable>
              </View>
              {fieldErrors.password ? (
                <Text className="text-sm text-destructive">{fieldErrors.password}</Text>
              ) : null}
            </View>

            {formError ? (
              <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="rounded-md bg-destructive-subtle px-4 py-3">
                <Text className="text-sm text-destructive">{formError}</Text>
              </View>
            ) : null}

            <Button size="lg" disabled={submitting} onPress={() => void onSubmit()}>
              <Text>{submitting ? 'Entrando…' : 'Entrar'}</Text>
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
