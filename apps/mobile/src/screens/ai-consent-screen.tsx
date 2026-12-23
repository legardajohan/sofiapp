import { useState, type ReactElement } from 'react';
import { ScrollView, View } from 'react-native';
import { AI_DISCLOSURE_VERSION } from '@sofiapp/shared/account';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { acceptAiDisclosure, signOut } from '@/session/session-actions';

// MOB-05 D4 / Apple 5.1.2: before the first use, what goes to the AI provider, to whom and why.
// Changing this text means bumping AI_DISCLOSURE_VERSION in @sofiapp/shared/account.
const POINTS: readonly { title: string; body: string }[] = [
  {
    title: 'Qué datos se envían',
    body: 'Los mensajes de tus contactos, su nombre y teléfono, y el historial de la conversación.',
  },
  {
    title: 'A quién',
    body: 'A Google, que presta el modelo de IA Gemini. SofiApp no usa estos datos para publicidad.',
  },
  {
    title: 'Para qué',
    body: 'Para que Sofi, el asistente, responda a tus contactos, sugiera respuestas y califique los leads.',
  },
];

export function AiConsentScreen(): ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onAccept(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await acceptAiDisclosure();
    } catch {
      setError('No se pudo guardar tu respuesta. Inténtalo de nuevo.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerClassName="gap-8 py-10">
        <View className="gap-3">
          <Text accessibilityRole="header" className="text-3xl font-semibold">
            Cómo usamos la inteligencia artificial
          </Text>
          <Text className="text-lg text-muted-foreground">
            SofiApp usa un asistente de IA para atender a tus contactos. Para eso envía datos a un proveedor externo.
          </Text>
        </View>

        <View className="gap-6 border-l-2 border-primary pl-4">
          {POINTS.map((point) => (
            <View key={point.title} className="gap-1">
              <Text accessibilityRole="header" className="font-semibold">
                {point.title}
              </Text>
              <Text className="text-muted-foreground">{point.body}</Text>
            </View>
          ))}
        </View>

        <Text className="text-sm text-muted-foreground">
          Si no aceptas, no puedes usar la bandeja. Versión del aviso: {AI_DISCLOSURE_VERSION}.
        </Text>
      </ScrollView>

      <View className="gap-2 pb-6">
        {error ? (
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            {error}
          </Text>
        ) : null}
        <Button size="lg" disabled={busy} onPress={() => void onAccept()}>
          <Text>Aceptar y continuar</Text>
        </Button>
        <Button variant="ghost" disabled={busy} onPress={() => void signOut()}>
          <Text>Cerrar sesión</Text>
        </Button>
      </View>
    </Screen>
  );
}
