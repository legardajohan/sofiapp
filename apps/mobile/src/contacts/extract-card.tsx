import { mobileErrorMessage } from '@/lib/errors';
import {
  EXTRACTED_FIELD_LABEL,
  EXTRACTED_FIELD_PHRASE,
  PHONE_SOURCE_LABEL,
  confirmationNotice,
  extractedValue,
  isConfirmable,
} from '@sofiapp/core';
import { EXTRACTED_FIELDS, type ExtractedDataDTO, type ExtractedField } from '@sofiapp/shared/contacts';
import { Check, ScanLine } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { contactsHooks } from './hooks';
import { formatDateTime } from './format';
import { Section } from './section';

/**
 * «Extraer datos» (MOB-12 D8): the AI proposes name, email, phone and interest; nothing reaches the
 * card until the user confirms it, field by field or all at once. The WhatsApp phone is never
 * offered: it is the number the contact writes from, already on the card.
 */
export function ExtractCard({
  contactId,
  data,
  canSeeSensitive,
}: {
  contactId: string;
  data: ExtractedDataDTO | null;
  canSeeSensitive: boolean;
}): ReactElement {
  const colors = useThemeColors();
  const extract = contactsHooks.useExtractContactData(contactId);
  const confirm = contactsHooks.useConfirmExtraction(contactId);
  const confirmable = data ? EXTRACTED_FIELDS.filter((f) => isConfirmable(data, f)) : [];
  const confirming = confirm.isPending ? (confirm.variables ?? []) : [];

  function run(): void {
    extract.mutate(undefined, { onError: (error) => showActionError('No se pudieron extraer los datos', error) });
  }

  function apply(fields: ExtractedField[]): void {
    confirm.mutate(fields, {
      onSuccess: (result) => {
        const notice = confirmationNotice(result);
        const lines = [notice.applied ? `${notice.applied}.` : null, notice.skipped].filter(Boolean);
        if (lines.length > 0) Alert.alert('Datos confirmados', lines.join('\n'));
      },
      onError: (error) => Alert.alert('No se pudieron confirmar los datos', mobileErrorMessage(error, 'Inténtalo de nuevo.')),
    });
  }

  return (
    <Section
      icon={<ScanLine size={18} color={colors.primary} />}
      title="Datos de la conversación"
      trailing={data ? <Text className="text-xs text-muted-foreground">{formatDateTime(data.extraidoAt)}</Text> : null}
    >
      {extract.isPending ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-center gap-2 py-1">
          <ActivityIndicator color={colors.mutedForeground} />
          <Text className="text-sm text-muted-foreground">Leyendo la conversación… puede tardar unos segundos.</Text>
        </View>
      ) : data ? (
        <View className="gap-3">
          {EXTRACTED_FIELDS.map((field) => {
            const value = extractedValue(data, field);
            const done = data.confirmados.includes(field);
            const offered = confirmable.includes(field);
            const busy = confirming.includes(field);
            // Without permission the email arrives masked: show it as it came, never as the real one.
            const masked = field === 'correo' && !canSeeSensitive && value !== null;
            return (
              <View key={field} className="min-h-11 flex-row items-center gap-3">
                <View className="flex-1">
                  <Text className="text-xs text-muted-foreground">{EXTRACTED_FIELD_LABEL[field]}</Text>
                  {value === null ? (
                    <Text className="text-sm italic text-muted-foreground">No se mencionó</Text>
                  ) : (
                    <Text className={masked ? 'text-sm text-muted-foreground' : 'text-sm font-medium'}>{value}</Text>
                  )}
                  {field === 'telefono' && value ? (
                    <Text className="text-xs text-muted-foreground">{PHONE_SOURCE_LABEL[data.telefonoOrigen]}</Text>
                  ) : null}
                </View>
                {done ? (
                  <View accessibilityLabel={`${EXTRACTED_FIELD_LABEL[field]} confirmado`} className="flex-row items-center gap-1">
                    <Check size={16} color={colors.success} />
                    <Text className="text-xs text-success">En la ficha</Text>
                  </View>
                ) : offered ? (
                  <Button
                    variant="outline"
                    className="px-3"
                    accessibilityLabel={`Confirmar ${EXTRACTED_FIELD_PHRASE[field]}`}
                    disabled={confirm.isPending}
                    onPress={() => apply([field])}
                  >
                    <Text className="text-sm">{busy ? 'Guardando…' : 'Confirmar'}</Text>
                  </Button>
                ) : null}
              </View>
            );
          })}
          {confirmable.length > 1 ? (
            <Button disabled={confirm.isPending} onPress={() => apply(confirmable)}>
              <Text>Confirmar todo</Text>
            </Button>
          ) : null}
        </View>
      ) : (
        <Text className="text-sm text-muted-foreground">
          La IA lee la conversación y propone nombre, correo, teléfono e interés. Tú decides qué entra en la ficha.
        </Text>
      )}
      <Button variant={data ? 'outline' : 'default'} disabled={extract.isPending} onPress={run}>
        <Text>{data ? 'Extraer de nuevo' : 'Extraer datos'}</Text>
      </Button>
    </Section>
  );
}
