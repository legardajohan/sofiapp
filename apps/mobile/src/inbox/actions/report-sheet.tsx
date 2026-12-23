import type { MessageDTO, MessageReportReason } from '@sofiapp/shared/inbox';
import { Sparkles } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Alert, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks } from '../hooks';
import { showActionError } from './use-action-feedback';

// MOB-07 (Google Play): report an answer written by Sofi. The company reviews it on the web.

const REASONS: readonly { value: MessageReportReason; label: string; description: string }[] = [
  { value: 'offensive', label: 'Ofensivo', description: 'Es grosero, discriminatorio o inapropiado.' },
  { value: 'incorrect', label: 'Incorrecto', description: 'Da información falsa o que no corresponde.' },
];

export function ReportSheet({ message, onClose }: { message: MessageDTO | null; onClose: () => void }): ReactElement {
  const colors = useThemeColors();
  const report = actionsHooks.useReportMessage();
  const [reason, setReason] = useState<MessageReportReason | null>(null);
  const [comment, setComment] = useState('');

  function close(): void {
    setReason(null);
    setComment('');
    onClose();
  }

  function submit(): void {
    if (!message || !reason) return;
    report.mutate(
      { messageId: message.id, reason, ...(comment.trim() ? { comment: comment.trim() } : {}) },
      {
        onSuccess: () => {
          close();
          Alert.alert('Reporte enviado', 'Gracias. El administrador de tu empresa lo revisará.');
        },
        onError: (error) => showActionError('No se pudo enviar el reporte', error),
      },
    );
  }

  return (
    <Sheet
      open={message !== null}
      onClose={close}
      title="Reportar respuesta de Sofi"
      description="Cuéntanos qué tiene de malo esta respuesta del asistente."
      footer={
        <Button disabled={!reason || report.isPending} onPress={submit}>
          <Text>{report.isPending ? 'Enviando…' : 'Enviar reporte'}</Text>
        </Button>
      }
    >
      {message?.texto ? (
        <View className="mb-3 gap-1 rounded-xl bg-muted px-3 py-2">
          <View className="flex-row items-center gap-1">
            <Sparkles size={12} color={colors.mutedForeground} />
            <Text className="text-xs font-medium text-muted-foreground">Sofi respondió</Text>
          </View>
          <Text numberOfLines={4} className="text-sm">
            {message.texto}
          </Text>
        </View>
      ) : null}
      <RadioGroup value={reason ?? ''} onValueChange={(v) => setReason(v as MessageReportReason)}>
        {REASONS.map((r) => (
          <RadioGroupOption key={r.value} value={r.value} label={r.label} description={r.description} />
        ))}
      </RadioGroup>
      <View className="mt-4 gap-1.5">
        <Label nativeID="report-comment">Comentario (opcional)</Label>
        <Input
          accessibilityLabelledBy="report-comment"
          value={comment}
          onChangeText={setComment}
          maxLength={500}
          multiline
          placeholder="¿Qué debió responder?"
          className="min-h-20 py-3"
          textAlignVertical="top"
        />
      </View>
    </Sheet>
  );
}
