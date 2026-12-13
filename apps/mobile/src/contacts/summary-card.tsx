import { SENSITIVE_DATA_REASON } from '@sofiapp/core';
import type { SummaryDTO } from '@sofiapp/shared/inbox';
import { Lock, Sparkles } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { contactsHooks } from './hooks';
import { formatDateTime } from './format';
import { Section } from './section';

/**
 * The AI summary of the conversation (MOB-12 D9). Without permission it explains why instead of
 * offering to generate: the backend would answer 403 and the user would not know why.
 */
export function SummaryCard({
  contactId,
  summary,
  allowed,
}: {
  contactId: string;
  summary: SummaryDTO | null;
  allowed: boolean;
}): ReactElement {
  const colors = useThemeColors();
  const generate = contactsHooks.useGenerateSummary(contactId);
  const stale = summary?.desactualizado ?? false;

  if (!allowed) {
    return (
      <Section icon={<Lock size={18} color={colors.mutedForeground} />} title="Resumen IA">
        <Text className="text-sm text-muted-foreground">{SENSITIVE_DATA_REASON}</Text>
      </Section>
    );
  }

  return (
    <Section
      icon={<Sparkles size={18} color={colors.primary} />}
      title="Resumen IA"
      trailing={
        stale ? (
          <View className="rounded-full bg-warning-subtle px-2 py-0.5">
            <Text className="text-xs text-warning">Desactualizado</Text>
          </View>
        ) : null
      }
    >
      {generate.isPending ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-center gap-2 py-1">
          <ActivityIndicator color={colors.mutedForeground} />
          <Text className="text-sm text-muted-foreground">Resumiendo la conversación… puede tardar unos segundos.</Text>
        </View>
      ) : summary ? (
        <View className="gap-1.5">
          <Text className="text-sm leading-relaxed" selectable>
            {summary.texto}
          </Text>
          <Text className="text-xs text-muted-foreground">Generado {formatDateTime(summary.generadoAt)}</Text>
        </View>
      ) : (
        <Text className="text-sm text-muted-foreground">
          Genera un resumen para tener el contexto de la conversación de un vistazo.
        </Text>
      )}
      <Button
        variant={summary ? 'outline' : 'default'}
        disabled={generate.isPending}
        onPress={() =>
          generate.mutate(undefined, { onError: (error) => showActionError('No se pudo generar el resumen', error) })
        }
      >
        <Text>{summary ? (stale ? 'Actualizar resumen' : 'Regenerar') : 'Generar resumen'}</Text>
      </Button>
    </Section>
  );
}
