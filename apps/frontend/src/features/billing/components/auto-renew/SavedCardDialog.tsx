import { Loader2, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import type { IPaymentMethodView } from '../../types/index.js';
import type { SavedCardFlow } from './useSavedCardFlow.js';

interface Props {
  flow: SavedCardFlow;
  view: IPaymentMethodView | undefined;
  onRetryTerms: () => void;
}

const LINK = 'font-medium text-primary underline underline-offset-4 hover:text-primary/80';

/**
 * Consent before Wompi's Widget (ADR 0026 §3). No card field lives here: the card is typed only in
 * Wompi's own modal, which opens after this dialog closes.
 */
export function SavedCardDialog({ flow, view, onRetryTerms }: Props): React.ReactElement {
  const { step, mode, accepted, message } = flow;
  const open = step === 'consent' || step === 'saving' || step === 'error';
  const saving = step === 'saving';
  const wompi = view?.legal.wompi ?? null;
  const title = mode === 'change' ? 'Cambiar tarjeta' : 'Agregar tarjeta';

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && flow.close()}>
      <DialogContent
        onEscapeKeyDown={(event) => saving && event.preventDefault()}
        onInteractOutside={(event) => saving && event.preventDefault()}
      >
        {saving ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center" aria-live="polite">
            <Loader2 className="size-6 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
            <DialogTitle>Validando tu tarjeta…</DialogTitle>
            <DialogDescription>Validando tu tarjeta con tu banco. Puede tardar unos segundos</DialogDescription>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {mode === 'change'
                  ? 'La nueva tarjeta reemplaza a la actual. El cobro automático sigue como está'
                  : 'Guardamos tu tarjeta para renovar tu plan sin que tengas que pagar a mano'}
              </DialogDescription>
            </DialogHeader>

            {step === 'error' && message && (
              <Alert variant="destructive">
                <AlertDescription>{message}</AlertDescription>
              </Alert>
            )}

            {view && (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="recurring-authorization"
                    checked={accepted}
                    onCheckedChange={(value) => flow.setAccepted(value === true)}
                    className="mt-0.5"
                  />
                  <Label htmlFor="recurring-authorization" className="text-sm font-normal leading-snug">
                    Autorizo a SofiApp a cobrar en esta tarjeta la renovación de mi plan, según la{' '}
                    <a href={view.legal.recurring.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                      autorización de cobro recurrente
                    </a>{' '}
                    (versión {view.legal.recurring.version})
                  </Label>
                </div>

                {wompi ? (
                  <p className="text-sm text-muted-foreground">
                    Al guardar tu tarjeta aceptas los{' '}
                    <a href={wompi.termsUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
                      términos
                    </a>{' '}
                    y la{' '}
                    <a href={wompi.personalDataUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
                      autorización de datos
                    </a>{' '}
                    de Wompi
                  </p>
                ) : (
                  <Alert variant="warning">
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      No pudimos cargar los términos de Wompi
                      <Button size="sm" variant="outline" onClick={onRetryTerms}>
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                        Reintentar
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                <p className="text-xs text-muted-foreground">
                  Solo Visa y Mastercard. Escribes la tarjeta en Wompi: SofiApp nunca ve el número
                </p>
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="ghost" onClick={flow.close}>
                Cerrar
              </Button>
              {step === 'error' && (
                <Button variant="outline" onClick={flow.retry}>
                  Intentar con otra tarjeta
                </Button>
              )}
              {step !== 'error' && (
                <Button
                  onClick={() => void flow.proceed()}
                  disabled={!accepted || !wompi}
                  className="active:scale-[0.98]"
                >
                  Continuar con Wompi
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
