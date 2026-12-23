import { formatFileSize } from '@sofiapp/core';
import { Clock, FileText, ImageIcon, Mic, Paperclip, SendHorizontal, Video, X } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks } from '../hooks';
import { AttachSheet, type PickedFile } from './attach-sheet';
import { enqueueSend } from './send-runner';
import { TemplatePicker, type TemplateChoice } from './template-picker';
import { ensureMicrophone, VoiceRecorder, type RecordedVoiceNote } from './voice-recorder';

// MOB-07: the composer. Text, an attachment with its caption, or a voice note; with the 24 h window
// closed, only approved templates (the API refuses anything else with a 422 anyway).

const MAX_TEXT = 4096;
/** Until the tenant's limit arrives: the same default as the API. */
const DEFAULT_MAX_VOICE_SECONDS = 120;

function AttachmentChip({ file, onRemove }: { file: PickedFile; onRemove: () => void }): ReactElement {
  const colors = useThemeColors();
  const Icon = file.kind === 'image' ? ImageIcon : file.kind === 'video' ? Video : FileText;
  return (
    <View className="mx-3 mt-2 flex-row items-center gap-2 rounded-xl border border-border bg-muted pl-3">
      <Icon size={18} color={colors.mutedForeground} />
      <View className="flex-1 py-2">
        <Text numberOfLines={1} className="text-sm font-medium">
          {file.name}
        </Text>
        <Text className="text-xs text-muted-foreground">{formatFileSize(file.size)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quitar el archivo adjunto"
        onPress={onRemove}
        className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
      >
        <X size={18} color={colors.mutedForeground} />
      </Pressable>
    </View>
  );
}

function ClosedWindow({ onTemplate }: { onTemplate: () => void }): ReactElement {
  const colors = useThemeColors();
  return (
    <View className="gap-3 px-4 py-3">
      <View className="flex-row gap-2">
        <Clock size={16} color={colors.mutedForeground} style={{ marginTop: 2 }} />
        <Text className="flex-1 text-sm text-muted-foreground">
          Pasaron más de 24 horas desde el último mensaje del contacto. Para retomar la conversación,
          envíale una plantilla aprobada.
        </Text>
      </View>
      <Button onPress={onTemplate}>
        <Text>Enviar plantilla</Text>
      </Button>
    </View>
  );
}

/**
 * Why the composer cannot send right now. `window24h`: only templates (MOB-07). `sendWindow`: the
 * company's sending hours are closed (MOB-11 D8), and the thread shows when they reopen.
 */
export type ComposerBlock = 'window24h' | 'sendWindow' | null;

function OutsideSendingHours(): ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center gap-2 px-4 py-3">
      <Clock size={16} color={colors.mutedForeground} />
      <Text className="flex-1 text-sm text-muted-foreground">Fuera del horario de envío</Text>
    </View>
  );
}

export function Composer({ conversationId, blocked }: { conversationId: string; blocked: ComposerBlock }): ReactElement {
  const colors = useThemeColors();
  const audioConfig = actionsHooks.useAudioConfig();
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<PickedFile | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const trimmed = text.trim();
  const canSend = trimmed !== '' || attachment !== null;

  function sendTemplate(choice: TemplateChoice): void {
    enqueueSend(conversationId, { kind: 'template', ...choice });
  }

  function send(): void {
    if (attachment) {
      const { kind, ...file } = attachment;
      enqueueSend(conversationId, { kind: 'media', file, caption: trimmed, mediaKind: kind });
      setAttachment(null);
    } else if (trimmed) {
      enqueueSend(conversationId, { kind: 'text', text: trimmed });
    }
    setText('');
  }

  async function startRecording(): Promise<void> {
    if (await ensureMicrophone()) setRecording(true);
  }

  function sendVoice(note: RecordedVoiceNote): void {
    setRecording(false);
    enqueueSend(conversationId, {
      kind: 'audio',
      file: { uri: note.uri, name: note.name, type: note.type },
      durationSeconds: note.durationSeconds,
    });
  }

  const picker = <TemplatePicker open={templateOpen} onClose={() => setTemplateOpen(false)} onSend={sendTemplate} />;

  // Templates also count against the company's hours (`plantilla_manual`), so a closed window hides
  // everything; the API would answer 423 anyway.
  if (blocked === 'sendWindow') {
    return (
      <View className="border-t border-border bg-background">
        <OutsideSendingHours />
      </View>
    );
  }

  if (blocked === 'window24h') {
    return (
      <View className="border-t border-border bg-background">
        <ClosedWindow onTemplate={() => setTemplateOpen(true)} />
        {picker}
      </View>
    );
  }

  return (
    <View className="border-t border-border bg-background">
      {attachment ? <AttachmentChip file={attachment} onRemove={() => setAttachment(null)} /> : null}
      <View className="flex-row items-end gap-1 px-2 py-2">
        {recording ? (
          <VoiceRecorder
            maxSeconds={audioConfig.data?.maxDuracionSegundos ?? DEFAULT_MAX_VOICE_SECONDS}
            onSend={sendVoice}
            onCancel={() => setRecording(false)}
          />
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Adjuntar archivo"
              onPress={() => setAttachOpen(true)}
              className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
            >
              <Paperclip size={22} color={colors.mutedForeground} />
            </Pressable>
            <TextInput
              accessibilityLabel={attachment ? 'Pie de foto' : 'Mensaje'}
              value={text}
              onChangeText={setText}
              placeholder={attachment ? 'Añade un pie de foto' : 'Escribe un mensaje'}
              placeholderTextColor={colors.mutedForeground}
              multiline
              maxLength={MAX_TEXT}
              className="max-h-32 min-h-11 flex-1 rounded-3xl border border-input bg-card px-4 py-2.5 text-base text-foreground"
            />
            {canSend ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enviar"
                onPress={send}
                className="h-11 w-11 items-center justify-center rounded-full bg-primary active:opacity-80"
              >
                <SendHorizontal size={20} color={colors.primaryForeground} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Grabar nota de voz"
                onPress={() => void startRecording()}
                className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
              >
                <Mic size={22} color={colors.mutedForeground} />
              </Pressable>
            )}
          </>
        )}
      </View>
      <AttachSheet open={attachOpen} onClose={() => setAttachOpen(false)} onPicked={setAttachment} />
      {picker}
    </View>
  );
}
