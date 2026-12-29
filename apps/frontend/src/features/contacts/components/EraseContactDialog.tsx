import { useId, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useEraseContact } from '../hooks/useEraseContact.js';
import { errorMessage } from '../lib/errors.js';

/** Mirror of `ERASURE_CONFIRMATION` in the backend, which checks it again. */
const CONFIRMATION = 'ELIMINAR';

/**
 * Irreversible erasure of a contact, for a deletion request the company has already verified
 * (META-05). The typed word slows down the one action of the card that has no way back.
 */
export function EraseContactDialog({
  contactId,
  contactName,
  onErased,
}: {
  contactId: string;
  contactName: string;
  onErased: () => void;
}): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const inputId = useId();
  const erase = useEraseContact();

  function handleOpenChange(next: boolean): void {
    if (erase.isPending) return;
    setOpen(next);
    setTyped('');
    erase.reset();
  }

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    if (typed !== CONFIRMATION || erase.isPending) return;
    erase.mutate(contactId, {
      onSuccess: () => {
        setOpen(false);
        onErased();
      },
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground transition-[transform,color,background-color] duration-150 ease-out hover:text-destructive motion-safe:active:scale-[0.98]"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          Eliminar datos del contacto
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar los datos de {contactName}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Se borran la ficha, los mensajes con sus archivos y las notas. No se puede deshacer.
                  Hazlo cuando la persona lo haya pedido y ya comprobaste que es ella.
                </p>
                <p>
                  Tus leads y campañas conservan sus totales, sin datos que la identifiquen. Las copias
                  de seguridad se borran cuando se renuevan.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={inputId}>Escribe {CONFIRMATION} para confirmar</Label>
            <Input
              id={inputId}
              value={typed}
              autoComplete="off"
              disabled={erase.isPending}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          {erase.isError && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(erase.error, 'No se pudieron eliminar los datos.')} Vuelve a intentarlo.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={erase.isPending}>
              Cancelar
            </AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              className="min-w-36"
              disabled={typed !== CONFIRMATION || erase.isPending}
            >
              {erase.isPending && (
                <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
              )}
              {erase.isPending ? 'Eliminando…' : 'Eliminar datos'}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
