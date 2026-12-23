import { validateFile } from '@sofiapp/core';
import { ACCEPTED_MIMES, type AttachmentKind } from '@sofiapp/shared/inbox';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Camera, FileText, Images } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Alert, Linking } from 'react-native';
import { Sheet, SheetRow } from '@/components/sheet';
import { useThemeColors } from '@/theme/use-theme-colors';

// MOB-07: what can be attached, with the same types and caps as the web (`@sofiapp/shared/inbox`),
// checked before uploading. Permissions are asked when the advisor taps, never at startup.

export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size: number;
  kind: AttachmentKind;
}

type Source = 'camera' | 'library' | 'document';

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  mp4: 'video/mp4',
  '3gp': 'video/3gpp',
};

function guessMime(name: string, fallback: string | undefined | null): string {
  if (fallback) return fallback;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[ext] ?? '';
}

function fileName(uri: string, given: string | null | undefined): string {
  return given ?? uri.split('/').pop() ?? 'archivo';
}

function permissionDenied(what: string): void {
  Alert.alert(
    `Sin acceso a ${what}`,
    `Para adjuntar desde aquí, permite el acceso a ${what} en los ajustes del teléfono.`,
    [
      { text: 'Ahora no', style: 'cancel' },
      { text: 'Abrir ajustes', onPress: () => void Linking.openSettings() },
    ],
  );
}

async function pickFromImagePicker(source: 'camera' | 'library'): Promise<Omit<PickedFile, 'kind'> | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    permissionDenied(source === 'camera' ? 'la cámara' : 'tus fotos');
    return null;
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.8 };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const name = fileName(asset.uri, asset.fileName);
  return { uri: asset.uri, name, type: guessMime(name, asset.mimeType), size: asset.fileSize ?? 0 };
}

async function pickDocument(): Promise<Omit<PickedFile, 'kind'> | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: [...ACCEPTED_MIMES.document], copyToCacheDirectory: true });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, name: asset.name, type: guessMime(asset.name, asset.mimeType), size: asset.size ?? 0 };
}

/** Opens a picker and validates the file; `null` when cancelled or refused (already told). */
export async function pickAttachment(source: Source): Promise<PickedFile | null> {
  const file = source === 'document' ? await pickDocument() : await pickFromImagePicker(source);
  if (!file) return null;
  const check = validateFile(file);
  if (!check.ok) {
    Alert.alert('No se puede enviar este archivo', check.reason);
    return null;
  }
  return { ...file, kind: check.kind };
}

export function AttachSheet({
  open,
  onClose,
  onPicked,
}: {
  open: boolean;
  onClose: () => void;
  onPicked: (file: PickedFile) => void;
}): ReactElement {
  const colors = useThemeColors();
  const choose = (source: Source) => async () => {
    onClose();
    const file = await pickAttachment(source);
    if (file) onPicked(file);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Adjuntar">
      <SheetRow icon={<Camera size={22} color={colors.foreground} />} label="Cámara" hint="Toma una foto o un video" onPress={choose('camera')} />
      <SheetRow
        icon={<Images size={22} color={colors.foreground} />}
        label="Fotos y videos"
        hint="Imágenes hasta 5 MB, videos hasta 16 MB"
        onPress={choose('library')}
      />
      <SheetRow
        icon={<FileText size={22} color={colors.foreground} />}
        label="Documento"
        hint="PDF, Word, Excel, PowerPoint o texto, hasta 16 MB"
        onPress={choose('document')}
      />
    </Sheet>
  );
}
