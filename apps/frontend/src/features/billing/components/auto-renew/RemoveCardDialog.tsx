import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useRemovePaymentMethod } from '../../hooks/useBilling.js';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RemoveCardDialog({ open, onOpenChange }: Props): React.ReactElement {
  const remove = useRemovePaymentMethod();
  return (
    <AlertDialog open={open} onOpenChange={(next) => !remove.isPending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar tu tarjeta?</AlertDialogTitle>
          <AlertDialogDescription>
            Se apagará el cobro automático y tendrás que pagar a mano para renovar tu plan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate(undefined, { onSettled: () => onOpenChange(false) })}
          >
            {remove.isPending ? 'Eliminando…' : 'Eliminar tarjeta'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
