import { Alert } from 'react-native';
import { mobileErrorMessage } from '@/lib/errors';

/** One place for how a conversation action reports a refusal from the API. */
export function showActionError(title: string, error: unknown): void {
  Alert.alert(title, mobileErrorMessage(error, 'Inténtalo de nuevo.'));
}
