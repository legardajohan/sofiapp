import { formatDuration } from '@sofiapp/core';
import { VOICE_NOTE_MIME } from '@sofiapp/shared/inbox';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { SendHorizontal, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, type ReactElement } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

// MOB-07: a voice note recorded as AAC in `.m4a` (the API transcodes it for WhatsApp). It replaces
// the text field while recording, stops on its own at the tenant's limit and always releases the
// microphone when it unmounts.

export interface RecordedVoiceNote {
  uri: string;
  name: string;
  type: string;
  durationSeconds: number;
}

/** Asks for the microphone in context. `false` when refused (the advisor was already told). */
export async function ensureMicrophone(): Promise<boolean> {
  const permission = await requestRecordingPermissionsAsync();
  if (permission.granted) return true;
  Alert.alert(
    'Sin acceso al micrófono',
    'Para grabar notas de voz, permite el acceso al micrófono en los ajustes del teléfono.',
    [
      { text: 'Ahora no', style: 'cancel' },
      { text: 'Abrir ajustes', onPress: () => void Linking.openSettings() },
    ],
  );
  return false;
}

export function VoiceRecorder({
  maxSeconds,
  onSend,
  onCancel,
}: {
  /** The tenant's limit (`GET /conversations/config/audio`). */
  maxSeconds: number;
  onSend: (note: RecordedVoiceNote) => void;
  onCancel: () => void;
}): ReactElement {
  const colors = useThemeColors();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const stopped = useRef(false);
  const seconds = Math.min(Math.floor(state.durationMillis / 1000), maxSeconds);
  const atLimit = seconds >= maxSeconds;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!cancelled) recorder.record();
    })();
    return () => {
      cancelled = true;
      if (!stopped.current) void recorder.stop().catch(() => undefined);
      void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    };
  }, [recorder]);

  // At the tenant's limit the recording stops on its own; the advisor still sends or discards it.
  useEffect(() => {
    if (atLimit && !stopped.current) {
      stopped.current = true;
      void recorder.stop();
    }
  }, [atLimit, recorder]);

  async function send(): Promise<void> {
    if (!stopped.current) {
      stopped.current = true;
      await recorder.stop();
    }
    const uri = recorder.uri;
    if (!uri) {
      onCancel();
      return;
    }
    onSend({ uri, name: 'nota-de-voz.m4a', type: VOICE_NOTE_MIME, durationSeconds: Math.max(1, seconds) });
  }

  return (
    <View className="min-h-12 flex-1 flex-row items-center gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Descartar nota de voz"
        onPress={onCancel}
        className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
      >
        <Trash2 size={22} color={colors.destructive} />
      </Pressable>
      <View className="flex-1 flex-row items-center gap-2" accessibilityLiveRegion="polite">
        <View className={atLimit ? 'h-2.5 w-2.5 rounded-full bg-muted-foreground' : 'h-2.5 w-2.5 rounded-full bg-destructive'} />
        <Text className="text-base tabular-nums" accessibilityLabel={`Grabando, ${seconds} segundos`}>
          {formatDuration(seconds)}
        </Text>
        <Text numberOfLines={1} className="flex-1 text-sm text-muted-foreground">
          {atLimit ? `Llegaste al máximo de ${formatDuration(maxSeconds)}` : 'Grabando…'}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Enviar nota de voz"
        onPress={() => void send()}
        className="h-11 w-11 items-center justify-center rounded-full bg-primary active:opacity-80"
      >
        <SendHorizontal size={20} color={colors.primaryForeground} />
      </Pressable>
    </View>
  );
}
