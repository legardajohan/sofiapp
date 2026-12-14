import { isAlreadyHandled } from '@sofiapp/api-client';
import { Alert } from 'react-native';
import { mobileErrorMessage } from '@/lib/errors';

export const ALREADY_HANDLED_MESSAGE = 'Este pendiente ya fue gestionado.';

/**
 * How a refused action on a pending task is told (MOB-13 D6). A 409 is not a failure: someone else
 * (or another device) already handled it, and the hooks already refreshed the lists.
 */
export function showPendingError(title: string, error: unknown): void {
  if (isAlreadyHandled(error)) {
    Alert.alert(ALREADY_HANDLED_MESSAGE, 'La lista ya se actualizó.');
    return;
  }
  Alert.alert(title, mobileErrorMessage(error, 'Inténtalo de nuevo.'));
}
