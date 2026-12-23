import { formatReportDate, MESSAGE_REPORT_REASON_LABEL, reportAuthorLine } from '@sofiapp/core';
import type { MessageReportDTO } from '@sofiapp/shared/inbox';
import { Check, MessageSquare, Sparkles } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';

const REASON_STYLE: Readonly<Record<MessageReportDTO['reason'], { box: string; text: string }>> = {
  offensive: { box: 'bg-destructive-subtle', text: 'text-destructive' },
  incorrect: { box: 'bg-warning-subtle', text: 'text-warning-foreground' },
};

interface ReportCardProps {
  report: MessageReportDTO;
  reviewing: boolean;
  onOpenConversation(report: MessageReportDTO): void;
  onReview(report: MessageReportDTO): void;
}

/**
 * One report (MOB-19 D3): why, whose conversation, what Sofi said and who flagged it. Open reports
 * can be marked as reviewed; every report opens its conversation.
 */
export const ReportCard = memo(function ReportCard({ report, reviewing, onOpenConversation, onReview }: ReportCardProps): ReactElement {
  const colors = useThemeColors();
  const style = REASON_STYLE[report.reason];
  const contact = report.contactName ?? 'Contacto sin nombre';

  return (
    <View testID={`report-${report.id}`} className="gap-3 border-b border-border px-4 py-4">
      <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
        <View className={cn('rounded-md px-2 py-0.5', style.box)}>
          <Text className={cn('text-xs font-medium', style.text)}>{MESSAGE_REPORT_REASON_LABEL[report.reason]}</Text>
        </View>
        <Text className="text-base font-medium" numberOfLines={1}>
          {contact}
        </Text>
        <Text className="text-sm text-muted-foreground">{formatReportDate(report.createdAt)}</Text>
      </View>

      <View className="gap-1 rounded-xl bg-muted px-3 py-2.5">
        <View className="flex-row items-center gap-1">
          <Sparkles size={12} color={colors.mutedForeground} />
          <Text className="text-xs font-medium text-muted-foreground">Sofi respondió</Text>
        </View>
        {report.messageText ? (
          <Text selectable numberOfLines={6} className="text-sm">
            {report.messageText}
          </Text>
        ) : (
          <Text className="text-sm italic text-muted-foreground">El mensaje ya no está disponible.</Text>
        )}
      </View>

      {report.comment ? (
        <Text className="text-sm text-muted-foreground">
          <Text className="text-sm text-foreground">{`${report.reportedBy.nombre ?? 'Alguien del equipo'}: `}</Text>
          {report.comment}
        </Text>
      ) : null}
      <Text className="text-xs text-muted-foreground">{reportAuthorLine(report)}</Text>

      <View className="flex-row gap-2">
        <Button
          testID={`report-open-${report.id}`}
          variant="outline"
          className="flex-1"
          accessibilityHint={`Abre la conversación con ${contact}`}
          onPress={() => onOpenConversation(report)}
        >
          <MessageSquare size={16} color={colors.foreground} />
          <Text>Abrir conversación</Text>
        </Button>
        {report.status === 'open' ? (
          <Button
            testID={`report-review-${report.id}`}
            className="flex-1"
            disabled={reviewing}
            accessibilityState={{ busy: reviewing, disabled: reviewing }}
            onPress={() => onReview(report)}
          >
            <Check size={16} color={colors.primaryForeground} />
            <Text>{reviewing ? 'Marcando…' : 'Marcar como revisado'}</Text>
          </Button>
        ) : null}
      </View>
    </View>
  );
});
