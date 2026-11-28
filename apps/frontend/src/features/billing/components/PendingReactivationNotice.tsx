import { Info } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

/** D5: a suspended company that paid stays suspended until SofiApp reactivates it. */
export function PendingReactivationNotice(): React.ReactElement {
  return (
    <Alert variant="warning" className="text-left">
      <Info className="size-4" aria-hidden="true" />
      <AlertDescription>
        Tu pago fue recibido. Ponte en contacto con SofiApp para la activación de tu cuenta
      </AlertDescription>
    </Alert>
  );
}
