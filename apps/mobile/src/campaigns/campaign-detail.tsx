import { isApiError } from '@sofiapp/api-client';
import {
  campaignActions,
  DEFAULT_CONVERSION_DAYS,
  deviceTimeZone,
  formatCount,
  formatOpeningTime,
  hasResults,
  liveResults,
  RECIPIENT_STATUS_LABEL,
} from '@sofiapp/core';
import { RECIPIENT_STATES } from '@sofiapp/shared/campaigns';
import { useRouter } from 'expo-router';
import { Clock, Send } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { formatDateTime } from '@/contacts/format';
import { Field, Section } from '@/contacts/section';
import { mobileErrorMessage } from '@/lib/errors';
import { useThemeColors } from '@/theme/use-theme-colors';
import { AudienceSummary } from './audience-summary';
import { NO_ACCESS } from './campaigns-screen';
import { ConfirmAction, type CampaignAction } from './confirm-action';
import { DailyActivity } from './daily-activity';
import { campaignsHooks, useCanSeeCampaigns } from './hooks';
import { MetricsSection } from './metrics-section';
import { ProgressBar } from './progress-bar';
import { RescheduleSheet } from './reschedule-sheet';
import { StatusBadge } from './status-badge';

const DONE: Record<CampaignAction, string> = {
  pause: 'No se pudo pausar la campaña',
  resume: 'No se pudo reanudar la campaña',
  cancel: 'No se pudo cancelar la campaña',
};

/**
 * One campaign (MOB-16 D5): its state and the actions that apply, who it is for, how far it got, its
 * results and its daily activity. Following and controlling only; nothing about money (D9).
 */
export function CampaignDetail({ id }: { id: string }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const allowed = useCanSeeCampaigns();
  const detail = campaignsHooks.useDetail(id, allowed);
  const campaign = detail.data;
  const withResults = campaign ? hasResults(campaign.estado) : false;
  // The real conversion window comes with the metrics; until then, the web's default.
  const [conversionDays, setConversionDays] = useState(DEFAULT_CONVERSION_DAYS);
  const metrics = campaignsHooks.useMetrics(id, {
    enabled: withResults,
    live: campaign ? liveResults(campaign, conversionDays) : false,
  });
  const serverWindow = metrics.data?.ventanas.conversionDias;
  if (serverWindow !== undefined && serverWindow !== conversionDays) setConversionDays(serverWindow);
  const pause = campaignsHooks.usePause();
  const resume = campaignsHooks.useResume();
  const cancel = campaignsHooks.useCancel();
  const [confirming, setConfirming] = useState<CampaignAction | null>(null);
  const [rescheduling, setRescheduling] = useState(false);

  if (!allowed || (isApiError(detail.error) && detail.error.status === 403)) return <StateMessage {...NO_ACCESS} />;
  if (detail.isPending) return <SkeletonRows label="Cargando campaña" />;
  if (detail.isError || !campaign) {
    return isApiError(detail.error) && detail.error.status === 404 ? (
      <StateMessage
        title="Esta campaña ya no está disponible"
        description="Puede que la hayan eliminado."
        action={{ label: 'Ir a Campañas', onPress: () => router.back() }}
      />
    ) : (
      <StateMessage
        title="No se pudo cargar la campaña"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void detail.refetch() }}
      />
    );
  }

  const actions = campaignActions(campaign.estado);
  const busy = pause.isPending || resume.isPending || cancel.isPending;

  function run(action: CampaignAction): void {
    setConfirming(null);
    const mutation = action === 'pause' ? pause : action === 'resume' ? resume : cancel;
    mutation.mutate(id, {
      onError: (error) => {
        const moved = isApiError(error) && error.status === 409;
        Alert.alert(
          moved ? 'La campaña cambió mientras tanto' : DONE[action],
          moved ? 'Ya la actualizamos: revisa su estado.' : mobileErrorMessage(error, 'Inténtalo de nuevo.'),
        );
      },
    });
  }

  return (
    <>
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-10"
        refreshControl={
          <RefreshControl
            refreshing={detail.isRefetching}
            onRefresh={() => {
              void detail.refetch();
              if (withResults) void metrics.refetch();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View className="gap-2 px-1">
          <StatusBadge state={campaign.estado} heldUntil={campaign.retenidaHasta} />
          <Text accessibilityRole="header" className="text-xl font-semibold" selectable>
            {campaign.nombre}
          </Text>
          {campaign.plantilla ? (
            <Text className="text-sm text-muted-foreground">Plantilla: {campaign.plantilla.name}</Text>
          ) : null}
          {campaign.estado === 'programada' && campaign.programadaPara ? (
            <Text className="text-sm">Sale {formatDateTime(campaign.programadaPara)}</Text>
          ) : null}
          {campaign.motivo && campaign.estado === 'fallida' ? (
            <Text className="text-sm text-destructive">{campaign.motivo}</Text>
          ) : null}
        </View>

        {actions.pause || actions.resume || actions.reschedule || actions.cancel ? (
          <View className="gap-2">
            <View className="flex-row gap-2">
              {actions.pause ? (
                <Button variant="outline" className="flex-1" testID="campaign-pause" disabled={busy} onPress={() => setConfirming('pause')}>
                  <Text>Pausar</Text>
                </Button>
              ) : null}
              {actions.resume ? (
                <Button className="flex-1" testID="campaign-resume" disabled={busy} onPress={() => setConfirming('resume')}>
                  <Text>Reanudar</Text>
                </Button>
              ) : null}
              {actions.reschedule ? (
                <Button variant="outline" className="flex-1" testID="campaign-reschedule" disabled={busy} onPress={() => setRescheduling(true)}>
                  <Text>Reprogramar</Text>
                </Button>
              ) : null}
            </View>
            {actions.cancel ? (
              <Button variant="ghost" testID="campaign-cancel" disabled={busy} onPress={() => setConfirming('cancel')}>
                <Text className="text-destructive">Cancelar envío</Text>
              </Button>
            ) : null}
          </View>
        ) : null}

        <AudienceSummary campaign={campaign} />

        {withResults ? (
          <Section icon={<Send size={18} color={colors.mutedForeground} />} title="Progreso">
            {campaign.estado === 'en_curso' && campaign.retenidaHasta ? (
              // The bar is not moving because of the company's hours, not because it stopped: said so
              // nobody pauses and resumes it by hand.
              <View accessibilityRole="text" className="flex-row gap-2 rounded-lg bg-muted p-3">
                <Clock size={16} color={colors.secondaryForeground} />
                <Text className="flex-1 text-sm text-secondary-foreground">
                  Esperando a que abra el horario de envío. Sigue sola {formatOpeningTime(campaign.retenidaHasta, deviceTimeZone())}.
                </Text>
              </View>
            ) : null}
            <ProgressBar totals={campaign.totales} />
            <View className="gap-1">
              {RECIPIENT_STATES.map((state) => (
                <Field key={state} label={`${RECIPIENT_STATUS_LABEL[state]}s`}>
                  <Text className="text-sm" style={{ fontVariant: ['tabular-nums'] }}>
                    {formatCount(campaign.desglose[state])}
                  </Text>
                </Field>
              ))}
            </View>
          </Section>
        ) : null}

        {withResults ? (
          <MetricsSection campaign={campaign} metrics={metrics.data} loading={metrics.isPending} failed={metrics.isError} />
        ) : null}
        {withResults && metrics.data ? <DailyActivity series={metrics.data.serie} /> : null}
      </ScrollView>

      <ConfirmAction campaign={campaign} action={confirming} onConfirm={run} onClose={() => setConfirming(null)} />
      {rescheduling ? <RescheduleSheet campaign={campaign} onClose={() => setRescheduling(false)} /> : null}
    </>
  );
}
