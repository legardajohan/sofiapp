import { isApiError } from '@sofiapp/api-client';
import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showToast } from '@/components/toast';
import { OfflineBanner } from '@/components/offline-banner';
import { mobileErrorMessage } from '@/lib/errors';
import { useThemeColors } from '@/theme/use-theme-colors';
import { ConversationPicker } from './conversation-picker';
import { LeadForm } from './lead-form';

/** The lead that already holds the phone, if the API said so with its 409 (HU-CRM-01). */
function existingLeadId(error: unknown): string | null {
  if (!isApiError(error) || error.status !== 409) return null;
  const leadId = (error.data as { leadId?: unknown } | undefined)?.leadId;
  return typeof leadId === 'string' ? leadId : null;
}

/** «Nuevo lead» (MOB-14 D9): pick the conversation, then confirm the contact's data. */
export function NewLeadScreen(): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const [conversation, setConversation] = useState<ConversationDTO | null>(null);

  function failed(error: unknown): void {
    const leadId = existingLeadId(error);
    const message = mobileErrorMessage(error, 'Inténtalo de nuevo.');
    if (leadId) {
      Alert.alert('Ese lead ya existe', message, [
        { text: 'Cerrar', style: 'cancel' },
        { text: 'Ver lead', onPress: () => router.replace(`/leads/${leadId}`) },
      ]);
    } else {
      Alert.alert('No se pudo crear el lead', message);
    }
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <OfflineBanner />
      {conversation ? (
        <LeadForm
          key={conversation.id}
          conversation={conversation}
          onCreated={(lead) => {
            showToast('Lead creado', `${lead.nombre} entró al embudo.`);
            router.replace(`/leads/${lead.id}`);
          }}
          onFailed={failed}
          onBack={() => setConversation(null)}
        />
      ) : (
        <ConversationPicker onPick={setConversation} />
      )}
    </SafeAreaView>
  );
}
