import { apiErrorMessage } from '@sofiapp/api-client';
import { Alert } from 'react-native';

/** One place for how a conversation action reports a refusal from the API. */
export function showActionError(title: string, error: unknown): void {
  Alert.alert(title, apiErrorMessage(error, 'Inténtalo de nuevo.'));
}
