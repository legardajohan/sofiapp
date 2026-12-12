import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { ChartNoAxesColumn } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { StageSheet } from '@/inbox/actions/stage-sheet';
import { actionsHooks } from '@/inbox/hooks';
import { Field, Section } from './section';

/**
 * The contact's lead (MOB-12 D11): its name and stage, or the way to convert the contact. Both go
 * through the stage sheet of the thread (MOB-07), so creating a lead works the same in both places.
 */
export function LeadCard({ leadId, conversation }: { leadId: string | null; conversation: ConversationDTO | undefined }): ReactElement {
  const colors = useThemeColors();
  const lead = actionsHooks.useLead(leadId);
  const stages = actionsHooks.useStages(leadId !== null);
  const [open, setOpen] = useState(false);
  const stage = stages.data?.find((s) => s.key === lead.data?.estado);

  return (
    <Section icon={<ChartNoAxesColumn size={18} color={colors.primary} />} title="Lead">
      {leadId === null ? (
        <Text className="text-sm text-muted-foreground">
          Este contacto todavía no es un lead. Conviértelo para seguirlo en el embudo.
        </Text>
      ) : lead.isLoading ? (
        <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando el lead" />
      ) : lead.data ? (
        <View className="gap-2">
          <Field label="Nombre">
            <Text className="text-sm font-medium">{lead.data.nombre}</Text>
          </Field>
          <Field label="Etapa">
            <View className="flex-row items-center gap-1.5">
              {/* The stage color is the company's data, not a UI token. */}
              {stage ? <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: stage.color }} /> : null}
              <Text className="text-sm">{stage?.label ?? lead.data.estado}</Text>
            </View>
          </Field>
        </View>
      ) : (
        <Text className="text-sm text-muted-foreground">No se pudo cargar el lead.</Text>
      )}
      {conversation ? (
        <Button variant="outline" onPress={() => setOpen(true)}>
          <Text>{leadId === null ? 'Convertir en lead' : 'Cambiar etapa'}</Text>
        </Button>
      ) : null}
      {/* Mounted only while open: its draft starts from the conversation each time. */}
      {open && conversation ? <StageSheet conversation={conversation} open onClose={() => setOpen(false)} /> : null}
    </Section>
  );
}
