import type { CampaignDTO } from '@sofiapp/shared/campaigns';
import type { ReactElement } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Text } from '@/components/ui/text';

export type CampaignAction = 'pause' | 'resume' | 'cancel';

/** The web's wording; cancelling says what cannot be undone. */
function copyOf(action: CampaignAction, name: string): { title: string; description: string; confirm: string } {
  switch (action) {
    case 'pause':
      return {
        title: `¿Pausar «${name}»?`,
        description: 'Deja de enviar hasta que la reanudes. Lo que ya salió no cambia.',
        confirm: 'Pausar',
      };
    case 'resume':
      return {
        title: `¿Reanudar «${name}»?`,
        description: 'Sigue enviando a quienes faltan, respetando el horario de envío de tu empresa.',
        confirm: 'Reanudar',
      };
    case 'cancel':
      return {
        title: `¿Cancelar «${name}»?`,
        description:
          'Los mensajes que ya salieron no se pueden recuperar. Los que faltan por enviar se descartan y la campaña no se podrá reanudar.',
        confirm: 'Cancelar envío',
      };
  }
}

/** Every control action asks first (MOB-16 D6). Controlled: `action` null means closed. */
export function ConfirmAction({
  campaign,
  action,
  onConfirm,
  onClose,
}: {
  campaign: Pick<CampaignDTO, 'nombre'>;
  action: CampaignAction | null;
  onConfirm(action: CampaignAction): void;
  onClose(): void;
}): ReactElement {
  const copy = action ? copyOf(action, campaign.nombre) : null;
  return (
    <AlertDialog open={action !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      {copy && action ? (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.title}</AlertDialogTitle>
            <AlertDialogDescription>{copy.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              testID="confirm-action"
              variant={action === 'cancel' ? 'destructive' : 'default'}
              onPress={() => onConfirm(action)}
            >
              <Text>{copy.confirm}</Text>
            </AlertDialogAction>
            <AlertDialogCancel>
              <Text>Volver</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      ) : null}
    </AlertDialog>
  );
}
