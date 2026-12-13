import { isApiError } from '@sofiapp/api-client';
import { useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks } from '@/inbox/hooks';
import { ContactDetails, ContactHistory } from './contact-details';
import { ExtractCard } from './extract-card';
import { contactsHooks } from './hooks';
import { LeadCard } from './lead-card';
import { NotesCard } from './notes/notes-card';
import { SummaryCard } from './summary-card';

/**
 * The contact card (MOB-12 D4), opened from the thread header. Order of the web panel: identity, the
 * action that edits it, the lead, what the team wrote, and last what the AI inferred, so a fact and a
 * suggestion are never confused. The thread already shows the messages: only their total is asked.
 */
export function ContactScreen({ contactId }: { contactId: string }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const history = contactsHooks.useContactHistory(contactId, { limit: 1 });
  const options = contactsHooks.useContactOptions();
  const overview = actionsHooks.useOverview(contactId);

  let body: ReactElement;
  if (history.isLoading) {
    body = (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando la ficha del contacto" />
      </View>
    );
  } else if (!history.data) {
    const gone = isApiError(history.error) && history.error.status === 404;
    body = gone ? (
      <StateMessage
        title="Este contacto ya no está disponible"
        description="Puede que lo hayan eliminado."
        action={{ label: 'Volver', onPress: () => router.back() }}
      />
    ) : (
      <StateMessage
        title="No se pudo cargar la ficha"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void history.refetch() }}
      />
    );
  } else {
    const { contacto, resumen, datosExtraidos, mensajes } = history.data;
    body = (
      <ScrollView contentContainerClassName="gap-4 px-4 pb-8 pt-4" keyboardShouldPersistTaps="handled">
        <View className="gap-1">
          <Text accessibilityRole="header" className="text-2xl font-semibold">
            {contacto.nombre ?? contacto.telefono}
          </Text>
          {contacto.nombre ? <Text className="text-muted-foreground">{contacto.telefono}</Text> : null}
        </View>
        <Button variant="outline" onPress={() => router.push(`/contacts/${contactId}/edit`)}>
          <Pencil size={18} color={colors.foreground} />
          <Text>Editar datos</Text>
        </Button>
        <ContactDetails contact={contacto} options={options.data} />
        <LeadCard leadId={contacto.leadId} conversation={overview.data?.conversation} />
        <NotesCard contactId={contactId} allowed={contacto.puedeVerSensibles} />
        <ExtractCard contactId={contactId} data={datosExtraidos} canSeeSensitive={contacto.puedeVerSensibles} />
        <SummaryCard contactId={contactId} summary={resumen} allowed={contacto.puedeVerSensibles} />
        <ContactHistory contact={contacto} messageCount={mensajes.total} />
      </ScrollView>
    );
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <OfflineBanner />
      {body}
    </SafeAreaView>
  );
}
