import { useRouter } from 'expo-router';
import { useState, type ReactElement, type ReactNode } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { roleLabel } from '@sofiapp/core';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { useDeletionRequest, useRequestDeletion } from '@/account/use-deletion-request';
import { usePushPermission } from '@/notifications/use-push-permission';
import { signOut } from '@/session/session-actions';
import { useSessionStore } from '@/session/session.store';
import { useMe } from '@/session/use-me';
import {
  THEME_PREFERENCES,
  THEME_PREFERENCE_LABEL,
  setThemePreference,
  useThemePreference,
  type ThemePreference,
} from '@/theme/theme-preference';

/** Same text the API answers to the principal user (AUTH-05: never deleted this way). */
export function principalDeletionText(supportEmail: string | null): string {
  const contact = supportEmail ? `escríbenos a ${supportEmail}` : 'escríbenos a soporte de SofiApp';
  return `Eres el usuario principal de tu empresa. Para eliminar tu cuenta ${contact}.`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <View className="gap-3 border-t border-border pt-5">
      <Text accessibilityRole="header" className="text-lg font-semibold">
        {title}
      </Text>
      {children}
    </View>
  );
}

function LinkRow({ label, url }: { label: string; url: string }): ReactElement {
  return (
    <Button variant="ghost" className="justify-start px-0" accessibilityRole="link" onPress={() => void Linking.openURL(url)}>
      <Text className="text-primary">{label}</Text>
    </Button>
  );
}

/** MOB-08 D1: the second place where the permission is asked, always by the user's choice. */
function Notifications(): ReactElement | null {
  const { permission, enabling, enable } = usePushPermission();
  if (permission === null) return null;
  if (permission === 'granted') {
    return (
      <Text className="text-muted-foreground">
        Activadas. Te avisamos cuando te llega un mensaje o te asignan una conversación.
      </Text>
    );
  }
  if (permission === 'denied') {
    return (
      <View className="gap-3">
        <Text className="text-muted-foreground">
          Están desactivadas en tu teléfono. Actívalas en los ajustes del sistema para enterarte de los mensajes nuevos.
        </Text>
        <Button variant="outline" onPress={() => void Linking.openSettings()}>
          <Text>Abrir ajustes del teléfono</Text>
        </Button>
      </View>
    );
  }
  return (
    <View className="gap-3">
      <Text className="text-muted-foreground">
        Recibe un aviso cuando te llega un mensaje o te asignan una conversación, aunque la app esté cerrada.
      </Text>
      <Button variant="outline" disabled={enabling} onPress={() => void enable()}>
        <Text>Activar notificaciones</Text>
      </Button>
    </View>
  );
}

/** MOB-10: light, dark or the phone's theme (the default). */
function Appearance(): ReactElement {
  const preference = useThemePreference((s) => s.preference);
  return (
    <RadioGroup
      value={preference}
      onValueChange={(value) => void setThemePreference(value as ThemePreference)}
      accessibilityLabel="Tema de la app"
    >
      {THEME_PREFERENCES.map((option) => (
        <RadioGroupOption
          key={option}
          value={option}
          testID={`theme-${option}`}
          label={THEME_PREFERENCE_LABEL[option]}
          description={option === 'system' ? 'Cambia solo cuando cambias el tema del teléfono.' : undefined}
        />
      ))}
    </RadioGroup>
  );
}

function DeleteAccount({ isPrincipal, supportEmail }: { isPrincipal: boolean; supportEmail: string | null }): ReactElement {
  const pending = useDeletionRequest(!isPrincipal);
  const request = useRequestDeletion();
  const [failed, setFailed] = useState(false);

  if (isPrincipal) {
    return <Text className="text-muted-foreground">{principalDeletionText(supportEmail)}</Text>;
  }
  if (pending.data) {
    return (
      <Text className="text-muted-foreground">
        Solicitud enviada el {formatDate(pending.data.requestedAt)}. Un administrador de tu empresa la va a revisar.
      </Text>
    );
  }

  return (
    <View className="gap-3">
      <Text className="text-muted-foreground">
        Un administrador de tu empresa revisa la solicitud. Se borran tu acceso, tu nombre y tu correo; las conversaciones y
        los contactos se quedan en la empresa.
      </Text>
      {failed ? (
        <Text accessibilityRole="alert" className="text-sm text-destructive">
          No se pudo enviar la solicitud. Inténtalo de nuevo.
        </Text>
      ) : null}
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" disabled={pending.isLoading || request.isPending}>
            <Text className="text-destructive">Eliminar cuenta</Text>
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar tu cuenta?</AlertDialogTitle>
            <AlertDialogDescription>
              Un administrador de tu empresa revisará la solicitud. Las conversaciones y los contactos se quedan en la empresa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              variant="destructive"
              onPress={() => {
                setFailed(false);
                request.mutate(undefined, { onError: () => setFailed(true) });
              }}
            >
              <Text>Solicitar eliminación</Text>
            </AlertDialogAction>
            <AlertDialogCancel>
              <Text>Cancelar</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}

export function SettingsScreen(): ReactElement {
  const storedUser = useSessionStore((s) => s.user);
  const config = useSessionStore((s) => s.config);
  const { data: me } = useMe();
  const user = me ?? storedUser;
  const [leaving, setLeaving] = useState(false);
  const router = useRouter();

  if (!user) return <Screen edges={['bottom']}>{null}</Screen>;

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerClassName="gap-6 py-6">
        <View className="gap-1">
          <Text className="text-2xl font-semibold">{user.nombre}</Text>
          <Text className="text-muted-foreground">{user.email}</Text>
          <Text className="text-muted-foreground">{roleLabel(user)}</Text>
        </View>

        <Section title="Notificaciones">
          <Notifications />
        </Section>

        <Section title="Apariencia">
          <Appearance />
        </Section>

        <Section title="Contraseña">
          <Text className="text-muted-foreground">Cámbiala con la actual. Se cierran tus otras sesiones.</Text>
          <Button variant="outline" testID="change-password" onPress={() => router.push('/settings/password')}>
            <Text>Cambiar mi contraseña</Text>
          </Button>
        </Section>

        {config && (config.privacyPolicyUrl || config.accountDeletionUrl) ? (
          <Section title="Privacidad">
            {config.privacyPolicyUrl ? <LinkRow label="Política de privacidad" url={config.privacyPolicyUrl} /> : null}
            {config.accountDeletionUrl ? (
              <LinkRow label="Cómo se eliminan los datos" url={config.accountDeletionUrl} />
            ) : null}
          </Section>
        ) : null}

        <Section title="Eliminar cuenta">
          <DeleteAccount isPrincipal={user.esPrincipal} supportEmail={config?.supportEmail ?? null} />
        </Section>

        <Button
          variant="outline"
          size="lg"
          disabled={leaving}
          onPress={() => {
            setLeaving(true);
            void signOut();
          }}
        >
          <Text>Cerrar sesión</Text>
        </Button>
      </ScrollView>
    </Screen>
  );
}
