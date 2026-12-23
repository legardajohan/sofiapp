import { Clock, CircleAlert, FileText, ImageIcon, Mic, Video, WifiOff } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { runSend } from './send-runner';
import { useSendQueue, type PendingSend } from './send-queue.store';

// MOB-07 criterion 1: a send shows at once as "sending" and becomes the confirmed message when the
// API answers (the runner swaps it for the server's message in the thread cache).

function summary(item: PendingSend): { label: string; icon: 'text' | 'image' | 'video' | 'document' | 'audio' } {
  const p = item.payload;
  switch (p.kind) {
    case 'text':
      return { label: p.text, icon: 'text' };
    case 'media':
      return { label: p.caption || p.file.name, icon: p.mediaKind };
    case 'audio':
      return { label: 'Nota de voz', icon: 'audio' };
    case 'template':
      return { label: p.preview || p.templateName, icon: 'text' };
  }
}

function statusText(item: PendingSend): string {
  if (item.status === 'queued') return 'Sin conexión: se enviará al volver la red';
  if (item.status === 'failed') return item.error ?? 'No se pudo enviar';
  return item.progress !== null ? `Enviando… ${item.progress} %` : 'Enviando…';
}

export const PendingBubble = memo(function PendingBubble({ item }: { item: PendingSend }): ReactElement {
  const colors = useThemeColors();
  const remove = useSendQueue((s) => s.remove);
  const { label, icon } = summary(item);
  const failed = item.status === 'failed';
  const KindIcon =
    icon === 'image' ? ImageIcon : icon === 'video' ? Video : icon === 'document' ? FileText : icon === 'audio' ? Mic : null;
  const StatusIcon = failed ? CircleAlert : item.status === 'queued' ? WifiOff : Clock;

  return (
    <View className="items-end px-4 py-1" accessibilityLiveRegion="polite">
      <View
        className={cn(
          'max-w-[82%] gap-1.5 rounded-2xl rounded-br-sm px-3 py-2',
          failed ? 'border border-destructive bg-destructive-subtle' : 'bg-primary/70',
        )}
      >
        <View className="flex-row items-center gap-2">
          {KindIcon ? <KindIcon size={16} color={failed ? colors.foreground : colors.primaryForeground} /> : null}
          <Text className={cn('shrink', failed ? 'text-foreground' : 'text-primary-foreground')}>{label}</Text>
        </View>
        {item.progress !== null && item.status === 'sending' ? (
          <View className="h-1 overflow-hidden rounded-full bg-primary-foreground/25">
            <View className="h-1 rounded-full bg-primary-foreground" style={{ width: `${item.progress}%` }} />
          </View>
        ) : null}
        <View className="flex-row items-center justify-end gap-1">
          <StatusIcon size={13} color={failed ? colors.destructive : colors.primaryForeground} />
          <Text className={cn('shrink text-xs', failed ? 'text-destructive' : 'text-primary-foreground/80')}>
            {statusText(item)}
          </Text>
        </View>
      </View>
      {failed ? (
        <View className="flex-row gap-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reintentar el envío"
            onPress={() => void runSend(item.localId)}
            className="min-h-11 justify-center px-3 active:opacity-70"
          >
            <Text className="text-sm font-semibold text-primary">Reintentar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Descartar el envío"
            onPress={() => remove(item.localId)}
            className="min-h-11 justify-center px-3 active:opacity-70"
          >
            <Text className="text-sm font-semibold text-muted-foreground">Descartar</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});
