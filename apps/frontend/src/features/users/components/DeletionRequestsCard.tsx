import { useState } from 'react';
import { UserX } from 'lucide-react';
import { COMPANY_ROLE_LABEL } from '@sofiapp/core';
import type { IDeletionRequestListItem } from '@sofiapp/shared/account';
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

interface Props {
  requests: IDeletionRequestListItem[];
  /** Opens the AUTH-05 deletion dialog; `null` when that user is not in the active list. */
  onDelete: (userId: string) => void;
  canDelete: (userId: string) => boolean;
  onDismiss: (requestId: string) => void;
  dismissing: boolean;
}

function requestedOn(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * MOB-05 D2: people who asked from the mobile app to delete their account. Deleting them uses the
 * AUTH-05 flow (it closes the request); dismissing only closes the request.
 */
export function DeletionRequestsCard({ requests, onDelete, canDelete, onDismiss, dismissing }: Props): React.ReactElement | null {
  const [toDismiss, setToDismiss] = useState<IDeletionRequestListItem | null>(null);

  if (requests.length === 0) return null;

  return (
    <section
      aria-labelledby="deletion-requests-title"
      className="rounded-xl border border-destructive/25 bg-destructive-subtle/40 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <UserX className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="deletion-requests-title" className="text-base font-semibold text-foreground">
            Solicitudes de eliminación ({requests.length})
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Pidieron eliminar su cuenta desde la app móvil. Al eliminarlas se borran su acceso, su nombre y su correo; sus
            conversaciones las reasignas tú.
          </p>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-border rounded-lg border bg-card">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{r.userName}</p>
              <p className="truncate text-sm text-muted-foreground">{r.userEmail}</p>
              <p className="text-xs text-muted-foreground">
                {r.companyRole ? `${COMPANY_ROLE_LABEL[r.companyRole]}, solicitada el ` : 'Solicitada el '}
                {requestedOn(r.requestedAt)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" size="sm" onClick={() => setToDismiss(r)}>
                Descartar
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={!canDelete(r.userId)}
                title={canDelete(r.userId) ? undefined : 'Este usuario ya no está activo.'}
                onClick={() => onDelete(r.userId)}
              >
                Eliminar usuario
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <AlertDialog open={toDismiss !== null} onOpenChange={(open) => !open && setToDismiss(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Descartar la solicitud de {toDismiss?.userName}?</AlertDialogTitle>
            <AlertDialogDescription>
              La cuenta sigue activa y la solicitud sale de esta lista. Si la persona vuelve a pedirlo, aparecerá de nuevo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={dismissing}
              onClick={() => {
                if (toDismiss) onDismiss(toDismiss.id);
                setToDismiss(null);
              }}
            >
              Descartar solicitud
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
