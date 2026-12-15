import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { Check } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { showToast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks } from '../hooks';
import { showActionError } from './use-action-feedback';

// MOB-07: the lead's stage, picked from the tenant's active catalog. A conversation without a lead
// first offers «Crear lead» (decision 3), then the stage.

function CreateLeadForm({
  conversation,
  onCreated,
}: {
  conversation: ConversationDTO;
  onCreated: (leadId: string) => void;
}): ReactElement {
  const createLead = actionsHooks.useCreateLead();
  const [name, setName] = useState(conversation.nombre ?? '');
  const phone = conversation.telefono.replace(/\D/g, '');

  function create(): void {
    createLead.mutate(
      { conversationId: conversation.id, clienteId: conversation.id, nombre: name.trim(), telefono: phone },
      {
        onSuccess: (lead) => {
          // MOB-14 D17: the sheet moves on to the stage list; the toast confirms what happened.
          showToast('Lead creado', `${lead.nombre} entró al embudo.`);
          onCreated(lead.id);
        },
        onError: (error) => showActionError('No se pudo crear el lead', error),
      },
    );
  }

  return (
    <View className="gap-4">
      <Text className="text-muted-foreground">
        Este contacto todavía no es un lead. Créalo para seguirlo en el embudo y elegir su etapa.
      </Text>
      <View className="gap-1.5">
        <Label nativeID="lead-name">Nombre</Label>
        <Input accessibilityLabelledBy="lead-name" value={name} onChangeText={setName} maxLength={120} placeholder="Nombre del contacto" />
      </View>
      <View className="gap-1.5">
        <Label nativeID="lead-phone">Teléfono</Label>
        <Input accessibilityLabelledBy="lead-phone" value={phone} editable={false} />
      </View>
      <Button disabled={name.trim() === '' || createLead.isPending} onPress={create}>
        <Text>{createLead.isPending ? 'Creando…' : 'Crear lead'}</Text>
      </Button>
    </View>
  );
}

function StageList({
  conversation,
  leadId,
  onDone,
}: {
  conversation: ConversationDTO;
  leadId: string;
  onDone: () => void;
}): ReactElement {
  const colors = useThemeColors();
  const stages = actionsHooks.useStages();
  const lead = actionsHooks.useLead(leadId);
  const update = actionsHooks.useUpdateLeadStage();
  const current = lead.data?.estado ?? conversation.estadoComercial;

  function choose(key: string): void {
    if (key === current) {
      onDone();
      return;
    }
    update.mutate(
      { conversationId: conversation.id, leadId, estado: key },
      { onSuccess: onDone, onError: (error) => showActionError('No se pudo cambiar la etapa', error) },
    );
  }

  if (stages.isLoading) {
    return <ActivityIndicator className="py-6" color={colors.mutedForeground} accessibilityLabel="Cargando etapas" />;
  }
  return (
    <View accessibilityRole="radiogroup">
      {(stages.data ?? []).map((stage) => {
        const on = stage.key === current;
        return (
          <Pressable
            key={stage.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: update.isPending }}
            accessibilityLabel={stage.label}
            disabled={update.isPending}
            onPress={() => choose(stage.key)}
            className="min-h-12 flex-row items-center gap-3 rounded-xl px-2 active:bg-accent"
          >
            {/* The stage color is the company's data, not a UI token. */}
            <View className="h-3 w-3 rounded-full" style={{ backgroundColor: stage.color }} />
            <Text className="flex-1 text-base">{stage.label}</Text>
            {on ? <Check size={20} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function StageSheet({
  conversation,
  open,
  onClose,
}: {
  conversation: ConversationDTO;
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const [leadId, setLeadId] = useState<string | null>(conversation.leadId);

  return (
    <Sheet open={open} onClose={onClose} title={leadId ? 'Etapa del lead' : 'Crear lead'}>
      {leadId ? (
        <StageList conversation={conversation} leadId={leadId} onDone={onClose} />
      ) : (
        <CreateLeadForm conversation={conversation} onCreated={setLeadId} />
      )}
    </Sheet>
  );
}
