import { formatShortTime } from '@sofiapp/core';
import type { MessageDTO, MessageStatus } from '@sofiapp/shared/inbox';
import { Check, CheckCheck, CircleAlert, Link2, Megaphone, Sparkles } from 'lucide-react-native';
import { memo, type ReactElement } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/theme/use-theme-colors';
import { AudioBubble } from './bubbles/audio';
import { DocumentBubble } from './bubbles/document';
import { ImageBubble } from './bubbles/image';
import { MediaFailed, MediaPending } from './bubbles/media-state';
import { VideoBubble } from './bubbles/video';
import { useThreadMedia } from './media-context';
import { DOWNLOADING_LABEL, visualType } from './message-kind';

const STATUS_LABEL: Readonly<Record<MessageStatus, string>> = {
  sent: 'Enviado',
  delivered: 'Entregado',
  read: 'Leído',
  failed: 'No se pudo enviar',
};

function StatusIcon({ status, color, alert }: { status: MessageStatus; color: string; alert: string }): ReactElement {
  const props = { size: 14, color, accessibilityLabel: STATUS_LABEL[status] };
  if (status === 'failed') return <CircleAlert {...props} color={alert} />;
  if (status === 'sent') return <Check {...props} />;
  return <CheckCheck {...props} />;
}

function mediaLabel(m: MessageDTO, kind: string): string {
  if (m.texto) return `${kind}: ${m.texto}`;
  return `${kind} ${m.direccion === 'inbound' ? 'recibido' : 'enviado'}`;
}

function MediaContent({ message }: { message: MessageDTO }): ReactElement {
  const media = message.media!;
  const outbound = message.direccion === 'outbound';
  const type = visualType(message);
  const thread = useThreadMedia();
  if (media.estado === 'pendiente') {
    return <MediaPending label={DOWNLOADING_LABEL[message.tipo] ?? 'Descargando archivo…'} />;
  }
  if (media.estado === 'fallida') {
    return (
      <MediaFailed media={media} onRetry={() => thread.retry(message.id)} retrying={thread.retryingId === message.id} />
    );
  }
  switch (type) {
    case 'imagen':
    case 'sticker':
      return (
        <ImageBubble
          messageId={message.id}
          media={media}
          label={mediaLabel(message, type === 'sticker' ? 'Sticker' : 'Imagen')}
          sticker={type === 'sticker'}
        />
      );
    case 'video':
      return <VideoBubble media={media} label={mediaLabel(message, 'Video')} />;
    case 'audio':
      return <AudioBubble messageId={message.id} media={media} outbound={outbound} />;
    default:
      // Documents and any file type without its own view: a card beats an empty gap.
      return <DocumentBubble media={media} outbound={outbound} />;
  }
}

/**
 * One message of the thread (MOB-06 criterion 2). The company's messages go right, the client's
 * left. Memoized and with stable media boxes, so scrolling 1,000 messages stays smooth (D10).
 */
export const MessageBubble = memo(function MessageBubble({
  message,
  onReport,
}: {
  message: MessageDTO;
  /** MOB-07: a long press on one of Sofi's answers offers to report it. */
  onReport?: (message: MessageDTO) => void;
}): ReactElement {
  const colors = useThemeColors();
  const outbound = message.direccion === 'outbound';
  const fromCampaign = outbound && message.origen === 'campana';
  const fromSofi = outbound && message.sender === 'bot' && !fromCampaign;
  const media = message.media;
  const caption = media && message.texto && media.estado === 'disponible' ? message.texto : null;
  const metaColor = outbound ? 'text-primary-foreground/80' : 'text-muted-foreground';
  const iconColor = outbound ? colors.primaryForeground : colors.mutedForeground;

  const reportable = fromSofi && onReport !== undefined;

  return (
    <View className={cn('px-4 py-1', outbound ? 'items-end' : 'items-start')}>
      <Pressable
        disabled={!reportable}
        onLongPress={reportable ? () => onReport(message) : undefined}
        accessibilityHint={reportable ? 'Mantén presionado para reportar esta respuesta de Sofi' : undefined}
        accessibilityActions={reportable ? [{ name: 'longpress', label: 'Reportar respuesta' }] : undefined}
        onAccessibilityAction={reportable ? () => onReport(message) : undefined}
        className={cn(
          'max-w-[82%] gap-1.5 rounded-2xl px-3 py-2',
          outbound ? 'rounded-br-sm bg-primary' : 'rounded-bl-sm border border-border bg-card',
        )}
      >
        {media ? (
          <MediaContent message={message} />
        ) : message.texto ? (
          <Text selectable className={outbound ? 'text-primary-foreground' : 'text-card-foreground'}>
            {message.texto}
          </Text>
        ) : (
          // A template without text is a real send whose copy was not kept: "no content" would read
          // as if nothing went out.
          <Text className={cn('italic', metaColor)}>
            {message.tipo === 'plantilla' ? 'Plantilla enviada, contenido no disponible' : 'Mensaje sin contenido'}
          </Text>
        )}

        {caption ? (
          <Text selectable className={outbound ? 'text-primary-foreground' : 'text-card-foreground'}>
            {caption}
          </Text>
        ) : null}

        {!media && message.previewEnlace ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Abrir enlace de ${message.previewEnlace.dominio}`}
            onPress={() => void Linking.openURL(message.previewEnlace!.url)}
            className={cn(
              'min-h-11 flex-row items-center gap-2 rounded-lg px-3 active:opacity-80',
              outbound ? 'bg-primary-foreground/15' : 'bg-muted',
            )}
          >
            <Link2 size={16} color={iconColor} />
            <Text numberOfLines={1} className={cn('flex-1 text-sm font-medium', outbound ? 'text-primary-foreground' : 'text-foreground')}>
              {message.previewEnlace.dominio}
            </Text>
          </Pressable>
        ) : null}

        <View className="flex-row items-center justify-end gap-1">
          {fromSofi ? (
            <View className="mr-auto flex-row items-center gap-1 pr-3">
              <Sparkles size={12} color={iconColor} />
              <Text className={cn('text-xs font-medium', metaColor)}>Sofi</Text>
            </View>
          ) : null}
          {fromCampaign ? (
            <View
              className="mr-auto flex-row items-center gap-1 pr-3"
              accessibilityLabel={
                message.campana?.nombre ? `Enviado por la campaña ${message.campana.nombre}` : 'Enviado por una campaña'
              }
            >
              <Megaphone size={12} color={iconColor} />
              <Text className={cn('text-xs font-medium', metaColor)}>Campaña</Text>
            </View>
          ) : null}
          <Text className={cn('text-xs', metaColor)}>{formatShortTime(message.createdAt)}</Text>
          {outbound ? <StatusIcon status={message.status} color={iconColor} alert={colors.destructive} /> : null}
        </View>
      </Pressable>
    </View>
  );
});
