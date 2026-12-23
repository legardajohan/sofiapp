import { DELETE_REASON_LABEL } from '@sofiapp/core';
import { DELETE_REASONS, type DeleteReason } from '@sofiapp/shared/leads';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/sheet';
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
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Text } from '@/components/ui/text';

/**
 * Deleting a lead (MOB-14 D8): the reason is mandatory (the audit needs it), then a red
 * confirmation that says it cannot be undone. Marking it «Perdido» is the alternative that keeps
 * the history, and the sheet says so.
 */
export function DeleteLeadSheet({
  open,
  leadName,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  leadName: string;
  pending: boolean;
  onClose(): void;
  onConfirm(reason: DeleteReason): void;
}): ReactElement {
  const [reason, setReason] = useState<DeleteReason | null>(null);
  const [confirming, setConfirming] = useState(false);

  function close(): void {
    setReason(null);
    setConfirming(false);
    onClose();
  }

  return (
    <>
      <Sheet
        open={open && !confirming}
        onClose={close}
        title="Eliminar lead"
        description="¿Por qué lo eliminas? Si fue un cliente real, cambiar su etapa a «Perdido» conserva el historial."
        footer={
          <Button
            variant="destructive"
            testID="delete-continue"
            disabled={reason === null}
            onPress={() => setConfirming(true)}
          >
            <Text>Continuar</Text>
          </Button>
        }
      >
        <RadioGroup value={reason ?? ''} onValueChange={(v) => setReason(v as DeleteReason)}>
          {DELETE_REASONS.map((r) => (
            <RadioGroupOption key={r} value={r} label={DELETE_REASON_LABEL[r]} testID={`delete-reason-${r}`} />
          ))}
        </RadioGroup>
        <View className="h-2" />
      </Sheet>
      <AlertDialog open={open && confirming} onOpenChange={(o) => (o ? undefined : setConfirming(false))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`¿Eliminar a «${leadName}»?`}</AlertDialogTitle>
            <AlertDialogDescription>
              Se borra definitivamente del embudo. La conversación y el contacto se conservan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              testID="delete-confirm"
              variant="destructive"
              disabled={pending || reason === null}
              onPress={() => {
                if (reason) onConfirm(reason);
              }}
            >
              <Text>{pending ? 'Eliminando…' : 'Eliminar'}</Text>
            </AlertDialogAction>
            <AlertDialogCancel>
              <Text>Volver</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
