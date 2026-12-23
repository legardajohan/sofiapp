import { isApiError } from '@sofiapp/api-client';
import { RECIPIENT_STATUS_LABEL, canSeeSensitiveData, formatRelativeTime } from '@sofiapp/core';
import type { LeadDTO } from '@sofiapp/shared/leads';
import { useRouter } from 'expo-router';
import { ChevronRight, MessageCircle, Trash2 } from 'lucide-react-native';
import { useState, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { NotesCard } from '@/contacts/notes/notes-card';
import { Field, Section } from '@/contacts/section';
import { actionsHooks } from '@/inbox/hooks';
import { mobileErrorMessage } from '@/lib/errors';
import { useSessionStore } from '@/session/session.store';
import { useThemeColors } from '@/theme/use-theme-colors';
import { ChoiceSheet } from './choice-sheet';
import { DeleteLeadSheet } from './delete-lead-sheet';
import { leadsHooks, useCanMutate } from './hooks';
import { OfflineActionHint, StageDot, TrafficLightBadge } from './lead-ui';
import { TrafficLightHistory } from './traffic-light-history';

const NO_LIGHT = '__none__';

const createdFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });

/** A row that opens a picker: label, current value and a chevron, 48 pt high. */
function PickerRow({
  label,
  children,
  onPress,
  disabled,
  testID,
  accessibilityLabel,
}: {
  label: string;
  children: ReactNode;
  onPress(): void;
  disabled: boolean;
  testID: string;
  accessibilityLabel: string;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={disabled ? 'Sin conexión' : 'Toca para cambiarlo'}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-12 flex-row items-center gap-3 rounded-lg px-1 active:bg-accent"
    >
      <Text className="w-24 text-sm text-muted-foreground">{label}</Text>
      <View className="flex-1 flex-row items-center gap-2">{children}</View>
      {disabled ? null : <ChevronRight size={18} color={colors.mutedForeground} />}
    </Pressable>
  );
}

function Tags({ lead }: { lead: LeadDTO }): ReactElement {
  const tags = lead.etiquetas ?? [];
  if (tags.length === 0) return <Text className="text-sm text-muted-foreground">Sin etiquetas.</Text>;
  return (
    <View className="flex-row flex-wrap gap-2">
      {tags.map((tag) => (
        <View key={tag.id} className="flex-row items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
          <StageDot color={tag.color} size={8} />
          <Text className="text-sm">{tag.nombre}</Text>
          {tag.origen === 'campana' ? <Text className="text-xs text-muted-foreground">campaña</Text> : null}
        </View>
      ))}
    </View>
  );
}

function Campaigns({ lead }: { lead: LeadDTO }): ReactElement {
  const campaigns = lead.campanas ?? [];
  if (campaigns.length === 0) return <Text className="text-sm text-muted-foreground">No ha recibido campañas.</Text>;
  return (
    <View className="gap-3">
      {campaigns.map((c) => (
        <View key={c.id} className="flex-row items-start gap-3">
          <View className="flex-1">
            <Text className="text-sm font-medium" numberOfLines={2}>
              {c.nombre}
            </Text>
            <Text className="text-xs text-muted-foreground">
              {RECIPIENT_STATUS_LABEL[c.estado]}
              {c.enviadoAt ? `, ${formatRelativeTime(c.enviadoAt)}` : ''}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The lead (MOB-14 D8): who it is, stage and traffic light (editable), tags, campaigns and the
 * traffic light history; the way to its conversation; and deleting it, with a reason.
 */
export function LeadDetail({ id }: { id: string }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const canMutate = useCanMutate();
  // D15: the contact's notes, under the same gate as the contact card (hide-only; the API decides).
  const canReadNotes = useSessionStore((s) => canSeeSensitiveData(s.user));
  const lead = leadsHooks.useLead(id);
  const stages = actionsHooks.useStages();
  const trafficLights = leadsHooks.useTrafficLights();
  const setStage = leadsHooks.useSetStage();
  const setLight = leadsHooks.useSetTrafficLight();
  const remove = leadsHooks.useDeleteLead();
  const [sheet, setSheet] = useState<'stage' | 'light' | 'delete' | null>(null);

  if (lead.isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando el lead" />
      </View>
    );
  }
  if (!lead.data) {
    const gone = isApiError(lead.error) && lead.error.status === 404;
    return (
      <View className="flex-1 bg-background">
        <StateMessage
          title={gone ? 'Este lead ya no existe' : 'No se pudo cargar el lead'}
          description={gone ? 'Puede que alguien lo haya eliminado.' : 'Revisa tu conexión e inténtalo de nuevo.'}
          action={gone ? { label: 'Volver', onPress: () => router.back() } : { label: 'Reintentar', onPress: () => void lead.refetch() }}
        />
      </View>
    );
  }

  const data = lead.data;
  const stage = stages.data?.find((s) => s.key === data.estado);
  const activeLights = (trafficLights.data ?? []).filter((t) => t.activo);

  function chooseStage(estado: string): void {
    setStage.mutate(
      { id, estado },
      {
        onSuccess: () => setSheet(null),
        onError: (error) => Alert.alert('No se pudo cambiar la etapa', mobileErrorMessage(error, 'Inténtalo de nuevo.')),
      },
    );
  }

  function chooseLight(key: string): void {
    setLight.mutate(
      { id, semaforo: key === NO_LIGHT ? null : key },
      {
        onSuccess: () => setSheet(null),
        onError: (error) => Alert.alert('No se pudo cambiar el semáforo', mobileErrorMessage(error, 'Inténtalo de nuevo.')),
      },
    );
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <OfflineBanner />
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={lead.isRefetching}
            onRefresh={() => void lead.refetch()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View className="gap-1 px-1 pt-2">
          <Text accessibilityRole="header" className="text-2xl font-semibold">
            {data.nombre}
          </Text>
          <Text className="text-base text-muted-foreground" selectable>
            {data.telefono}
          </Text>
        </View>

        <Button testID="open-conversation" onPress={() => router.push(`/conversations/${data.origen.conversacionId}`)}>
          <MessageCircle size={18} color={colors.primaryForeground} />
          <Text>Abrir conversación</Text>
        </Button>

        <Section title="Seguimiento">
          <View className="gap-1">
            <PickerRow
              label="Etapa"
              testID="lead-stage"
              accessibilityLabel={`Etapa: ${stage?.label ?? data.estado}`}
              disabled={!canMutate}
              onPress={() => setSheet('stage')}
            >
              <StageDot color={stage?.color} />
              <Text className="text-base">{stage?.label ?? data.estado}</Text>
            </PickerRow>
            <PickerRow
              label="Semáforo"
              testID="lead-light"
              accessibilityLabel={`Semáforo: ${data.semaforo?.label ?? 'sin clasificar'}`}
              disabled={!canMutate}
              onPress={() => setSheet('light')}
            >
              {data.semaforo ? (
                <TrafficLightBadge trafficLight={data.semaforo} />
              ) : (
                <Text className="text-base text-muted-foreground">Sin clasificar</Text>
              )}
            </PickerRow>
            {canMutate ? null : <OfflineActionHint className="pt-1" />}
          </View>
        </Section>

        {/* D15: a note can be a reminder (day, time, notice); it rings in the bell and by push. */}
        <NotesCard contactId={data.contacto.id} allowed={canReadNotes} disabled={!canMutate} />

        <Section title="Datos">
          <View className="gap-2">
            <Field label="Correo">
              <Text className="text-sm" selectable>
                {data.correo ?? 'Sin correo'}
              </Text>
            </Field>
            <Field label="Responsable">
              <Text className="text-sm">{data.responsable?.nombre ?? 'Sin asignar'}</Text>
            </Field>
            <Field label="Creado">
              <Text className="text-sm">
                {createdFormat.format(new Date(data.createdAt))}
                {data.origen.convertidoPor?.nombre ? `, por ${data.origen.convertidoPor.nombre}` : ''}
              </Text>
            </Field>
          </View>
        </Section>

        <Section title="Etiquetas">
          <Tags lead={data} />
        </Section>

        <Section title="Campañas">
          <Campaigns lead={data} />
        </Section>

        <Section title="Historial de semáforo">
          <TrafficLightHistory leadId={id} trafficLights={trafficLights.data ?? []} />
        </Section>

        <Button
          variant="ghost"
          testID="delete-lead"
          disabled={!canMutate}
          onPress={() => setSheet('delete')}
          className="self-center"
        >
          <Trash2 size={18} color={colors.destructive} />
          <Text className="text-destructive">Eliminar lead</Text>
        </Button>
      </ScrollView>

      <ChoiceSheet
        open={sheet === 'stage'}
        onClose={() => setSheet(null)}
        title="Etapa del lead"
        choices={(stages.data ?? []).map((s) => ({ key: s.key, label: s.label, color: s.color }))}
        current={data.estado}
        onSelect={chooseStage}
        loading={stages.isPending}
        pending={setStage.isPending}
        testIDPrefix="stage-option"
      />
      <ChoiceSheet
        open={sheet === 'light'}
        onClose={() => setSheet(null)}
        title="Semáforo"
        description="Qué tan cerca está de comprar."
        choices={[
          ...activeLights.map((t) => ({ key: t.key, label: t.label, color: t.color })),
          { key: NO_LIGHT, label: 'Sin clasificar' },
        ]}
        current={data.semaforo?.key ?? NO_LIGHT}
        onSelect={chooseLight}
        loading={trafficLights.isPending}
        pending={setLight.isPending}
        testIDPrefix="light-option"
      />
      <DeleteLeadSheet
        open={sheet === 'delete'}
        leadName={data.nombre}
        pending={remove.isPending}
        onClose={() => setSheet(null)}
        onConfirm={(motivo) => {
          setSheet(null);
          remove.mutate(
            { id, motivo },
            {
              onSuccess: () => router.back(),
              onError: (error) => Alert.alert('No se pudo eliminar el lead', mobileErrorMessage(error, 'Inténtalo de nuevo.')),
            },
          );
        }}
      />
    </SafeAreaView>
  );
}
